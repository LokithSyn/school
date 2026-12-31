const test = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const { MongoMemoryServer } = require('mongodb-memory-server-core');

const PORT = 3917;
const base = `http://localhost:${PORT}`;

const request = (path, { cookie, form, headers = {} } = {}) =>
  fetch(base + path, {
    redirect: 'manual',
    method: form ? 'POST' : 'GET',
    body: form ? new URLSearchParams(form) : undefined,
    headers: { ...headers, ...(cookie ? { cookie } : {}) },
  });

async function login(email, password) {
  const res = await request('/login', { form: { login: email, password } });
  assert.strictEqual(res.status, 302, 'login should redirect');
  return res.headers.get('set-cookie').split(';')[0];
}

const firstId = (html, pattern) => {
  const match = html.match(pattern);
  assert.ok(match, `expected ${pattern} in page`);
  return match[1];
};

test('admin sets up, teacher publishes, student sees it', { timeout: 300000 }, async (t) => {
  const mongo = await MongoMemoryServer.create({ instance: { launchTimeout: 90000 } });
  const app = spawn(process.execPath, ['dist/main.js'], {
    env: {
      ...process.env, PORT: String(PORT), MONGODB_URI: mongo.getUri('test'),
      SESSION_SECRET: 'test-secret', ADMIN_EMAIL: 'admin@test.local', ADMIN_PASSWORD: 'admin-pass-123',
    },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  t.after(async () => { app.kill(); await mongo.stop(); });

  for (let i = 0; ; i++) {
    try { await fetch(base); break; } catch (e) {
      if (i > 100) throw e;
      await new Promise((r) => setTimeout(r, 200));
    }
  }

  assert.strictEqual((await request('/admin')).headers.get('location'), '/login');
  assert.strictEqual((await request('/login', { form: { login: 'admin@test.local', password: 'no' } })).status, 401);

  const admin = await login('admin@test.local', 'admin-pass-123');
  await request('/admin/teachers', { cookie: admin, form: { name: 'Asha', email: 'asha@test.local', password: 'teacher-pass-1', phone: '9876543210', employeeId: 'T-01', joiningDate: '2025-06-01' } });
  assert.match(await (await request('/admin', { cookie: admin })).text(), /ID T-01 · 9876543210 · Joined 2025-06-01/);
  await request('/admin/classes', { cookie: admin, form: { name: 'Class 6A' } });
  let page = await (await request('/admin', { cookie: admin })).text();
  const classId = firstId(page, /\/admin\/classes\/([a-f0-9]{24})\/delete/);
  await request('/admin/subjects', { cookie: admin, form: { classId, name: 'Science' } });
  page = await (await request('/admin', { cookie: admin })).text();
  const subjectId = firstId(page, /\/admin\/subjects\/([a-f0-9]{24})\/delete/);

  const teacher = await login('asha@test.local', 'teacher-pass-1');
  assert.strictEqual((await request('/admin', { cookie: teacher })).status, 403);
  await login('t-01', 'teacher-pass-1');
  assert.strictEqual((await request('/login', { form: { login: '', password: 'teacher-pass-1' } })).status, 401);
  const duplicate = { name: 'Ravi', email: 'ravi@test.local', password: 'teacher-pass-2', employeeId: 't-01' };
  assert.strictEqual((await request('/admin/teachers', { cookie: admin, form: duplicate })).status, 409);

  assert.match(await (await request(`/classes/${classId}`, { cookie: teacher })).text(), /\+ Add link/);
  assert.doesNotMatch(await (await request(`/classes/${classId}`)).text(), /\+ Add link/);
  const form = await (await request(`/teacher/lessons/new?subjectId=${subjectId}`, { cookie: teacher })).text();
  assert.match(form, new RegExp(`value="${subjectId}" selected`));

  const lesson = { subjectId, title: 'Photosynthesis', linkTitle: 'Video', linkUrl: 'https://youtu.be/dQw4w9WgXcQ' };
  const bad = await request('/teacher/lessons', { cookie: teacher, form: { ...lesson, linkUrl: 'javascript:alert(1)' } });
  assert.strictEqual(bad.status, 400);

  await request('/teacher/lessons', { cookie: teacher, form: lesson });
  page = await (await request('/teacher', { cookie: teacher })).text();
  const lessonId = firstId(page, /\/teacher\/lessons\/([a-f0-9]{24})\/edit/);
  assert.strictEqual((await request(`/lessons/${lessonId}`)).status, 404, 'drafts stay hidden');

  await request(`/teacher/lessons/${lessonId}`, { cookie: teacher, form: { ...lesson, published: 'on' } });
  assert.match(await (await request(`/classes/${classId}`)).text(), /Photosynthesis/);
  assert.match(await (await request(`/classes/${classId}`)).text(), /href="https:\/\/youtu\.be\/dQw4w9WgXcQ"/);
  assert.match(await (await request(`/lessons/${lessonId}`)).text(), /youtube-nocookie\.com\/embed\/dQw4w9WgXcQ/);

  await request(`/teacher/library/${lessonId}/copy`, { cookie: teacher, form: { subjectId } });
  page = await (await request('/teacher', { cookie: teacher })).text();
  assert.match(page, /Draft/);

  const forged = await request('/admin/classes', {
    cookie: admin, form: { name: 'Evil' }, headers: { origin: 'https://evil.example' },
  });
  assert.strictEqual(forged.status, 403);
  assert.strictEqual((await request('/lessons/not-an-id')).status, 404);
});
