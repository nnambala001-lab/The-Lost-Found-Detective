# Tracework — The Lost & Found Detective

Tracework is a single-origin lost-property case desk built with React, Vite, Express, Neon Postgres, and Drizzle. The frontend and API are deployed together on Vercel; the database remains durable in Neon. Six synthetic sample reports seed the board, and the Matches tab includes a private, no-AI sample investigation.

## Develop and test

- Requires Node.js 24 or newer.
- Install dependencies with `npm ci`.
- The Neon integration supplies `DATABASE_URL`; local Express startup loads `.env.development.local` and `.env`.
- Run `npm test` for the isolated workflow suite.
- Run `npm run dev` for the app and API on port 3000.
- Run `npm run build` to build the static client in `dist/`.

The production API uses Vercel Functions and Neon Postgres. Do not use SQLite or a local filesystem database in Vercel Functions: function instances are ephemeral. `GET /api/health` provides a health check. The Vercel project needs the Neon-provided `DATABASE_URL` in Development, Preview, and Production.

## Sample workflow

Open Matches → Load sample → Review match → Begin verification. For the fictional headphone case, answer **AJ** and **blue star sticker**, review the sample handoff, then mark it recovered. This sample is isolated to the browser's capability cookie and does not authorize a claim on a real report. The public report board and the private sample records are excluded from live matching.

## AI matching

Live report analysis uses the Vercel AI Gateway through the AI SDK and the current Google Gemini Flash model. The Gateway handles provider credentials; no provider API key is stored in source code. A missing or failing model returns an error rather than inventing a match. The model compares visual, description, time, and location signals; only matches with a mean score of at least 65 are suggested. AI assessment is not proof of legal ownership—use a staffed lost-property desk for valuable or ambiguous items.

## Privacy and operational scope

The reporting browser receives a random HttpOnly capability cookie; only its SHA-256 digest is stored. Losing that cookie loses access. This is not an email-verified account system. Mutations require a custom request header and are rate-limited. Public reports omit reporter contacts, private identifiers, and raw uploaded evidence. Uploaded image files are memory-limited and checked against their content signatures before storage. Avoid submitting sensitive documents, faces, or passwords.

The application is intended as a small lost-property case desk. It evaluates candidate reports synchronously and stores uploaded images in Neon; configure appropriate AI usage limits, retention, moderation, and human escalation before accepting high-volume or sensitive real-world claims.
