import { BadRequestException } from '@nestjs/common';

export function text(value: unknown, field: string, max = 200): string {
  const s = typeof value === 'string' ? value.trim() : '';
  if (!s) throw new BadRequestException(`${field} is required.`);
  if (s.length > max) throw new BadRequestException(`${field} is too long (max ${max} characters).`);
  return s;
}

export function optionalText(value: unknown, field: string, max = 200): string {
  return typeof value === 'string' && value.trim() ? text(value, field, max) : '';
}

export function optionalDate(value: unknown, field: string): string {
  const s = optionalText(value, field, 10);
  if (!s) return '';
  const date = new Date(`${s}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== s) {
    throw new BadRequestException(`${field} is not a valid date.`);
  }
  return s;
}

/** Only http(s) links are stored, so a lesson can never carry a javascript: URL. */
export function webUrl(value: unknown): string {
  const raw = text(value, 'Link URL', 2000);
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`);
  } catch {
    throw new BadRequestException(`Not a valid web address: ${raw}`);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new BadRequestException('Links must start with http:// or https://');
  }
  return url.href;
}

export function parseLinks(titles: unknown, urls: unknown) {
  const t = ([] as unknown[]).concat(titles ?? []);
  const u = ([] as unknown[]).concat(urls ?? []);
  return u
    .map((url, i) => ({ url: String(url ?? '').trim(), title: String(t[i] ?? '').trim() }))
    .filter((l) => l.url)
    .map((l) => {
      const url = webUrl(l.url);
      return { url, title: l.title.slice(0, 200) || new URL(url).hostname };
    });
}

export function youtubeEmbed(link: string): string | null {
  const url = new URL(link);
  const host = url.hostname.replace(/^(www|m)\./, '');
  let id: string | null = null;
  if (host === 'youtu.be') id = url.pathname.slice(1);
  if (host === 'youtube.com') {
    id = url.searchParams.get('v') ?? url.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/)?.[1] ?? null;
  }
  return id && /^[\w-]{11}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : null;
}
