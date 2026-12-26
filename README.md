# SmartClass

School learning resource portal: teachers publish class-wise lessons once, students open them from one home page.

Stack: NestJS (monolith, EJS views), Tailwind CSS, MongoDB.

## Try it without a database

    npm install
    npm run demo

Uses a temporary in-memory MongoDB and prints an admin login. The first run downloads MongoDB, which takes a while.

## Run against MongoDB Atlas

    copy .env.example .env    # fill in the values
    npm run build
    npm start

## Using it

1. Admin logs in and adds classes, subjects and teachers.
2. A teacher creates a lesson, adds links and ticks **Publish**.
3. On each classroom computer, open the home page and click **Join live classroom** for the class.
4. The teacher clicks **Go live**. Open screens switch to that lesson within a few seconds.

## Tests

    npm test

## Deploying to Vercel

Not yet tried. Set `MONGODB_URI`, `SESSION_SECRET`, `ADMIN_EMAIL` and `ADMIN_PASSWORD` in the project's environment variables,
and allow Vercel to reach the Atlas cluster (Atlas network access list).

## Known limits

- Student pages are public: anyone with the address can read published lessons.
- PDFs are added as links; there is no file upload.
- No login rate limiting and no password change screen.
- Any teacher can publish to any class and subject.
