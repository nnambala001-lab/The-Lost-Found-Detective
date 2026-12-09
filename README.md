# Tracework · The Lost & Found Detective

A single-origin lost-property case desk. React/Vite/Tailwind, Express, Node 24's built-in SQLite driver and Google's `@google/genai` SDK. No external database provisioning. The ten compressed sample photographs are synthetic.

## Run and evaluate

Use Node 24. `npm ci`, then `npm test`. Copy `.env.example` to `.env`, insert a Gemini API key for live reports, and run `npm run dev`. The default development port is 3000 without an explicit PORT. For production: `npm run build`, then `npm start` (default 8080). `GET /api/health` returns `{"status":"ok"}`. The server seeds ten fictional records on first start; `npm run seed` is idempotent and adds any missing sample. On Vercel, `vercel.json` builds the UI to `dist/` and `api/[...all].js` serves the API, storing SQLite at `/tmp/tracework.db` (override with `DB_PATH`). Set `GEMINI_API_KEY` in the Vercel project environment.

**No-key walkthrough:** Open Matches → Load sample → Review match → Begin verification. Answer **AJ** and **blue star sticker**, review the fictional finder's contact, and mark the case recovered. Try incorrect answers in a separate browser profile to see rejection. This deterministic fixture is isolated per browser and never authorizes access to a live report. The board seeds and private sample are excluded from real matching. A missing or failing live model returns an error rather than a fabricated match.

**Live walkthrough:** In two different browser profiles, report a lost and a found item with similar titles, photos, times and locations. Use different private details than those in the sample. On creation, Gemini 3.5 Flash-Lite (`gemini-3.5-flash-lite`) extracts attributes and evaluates opposite-type open reports. The arithmetic mean of visual, text, time and location signals must reach 65. Gemini generates 2–3 questions about the found item. Only the lost reporter's browser may answer. Reporter contacts and raw uploaded evidence are not in the public feed. Private case history and notifications persist in SQLite.

## Layout and schema

- `client/src/` — dashboard, report dialog, evidence board, verification and handoff views.
- `client/public/evidence/` — ten small sample assets.
- `server/app.js`, `server/routes/` — request validation, capability checks and REST endpoints.
- `server/services/agent.js` — structured multimodal extraction, four-signal matching and ownership assessment.
- `server/db/` — schema, transactions and seed fixtures. `items` holds reporter, evidence cache and status; `matches` joins one lost and one found item; `events` records transitions; `notices` scopes messages to a reporter; `demo_sessions` prevents duplicate sample imports.
- `tests/` — Vitest/Supertest with injected Gemini responses and a fresh in-memory SQLite database per test.

## Security and operational scope

A random 256-bit HttpOnly cookie is the reporting browser's access capability. Only its digest is stored. Losing the cookie loses access; this is not an email-verified account system. HTTPS is required in production. Mutations require a custom header with no cross-origin API permission. Queries bind parameters. Uploads are memory-limited and checked for allowed MIME type and file signatures. Helmet, mutation rate limits, strict field schemas, one-shot decisions and state checks protect the workflow. AI assessment is not proof of legal ownership: for valuable or ambiguous property, use a staffed lost-property desk. Avoid submitting sensitive documents, faces or passwords.

## Google Cloud Run

Deploy the **folder containing the Dockerfile**, not `dist/`. The two-stage build bundles the UI, installs only production dependencies in the runtime image, runs as a non-root user and serves the UI and API on one port. Configure `GEMINI_API_KEY` as a Secret Manager reference; grant the runtime service account access only to that secret. For a short-lived judging deployment, from an authenticated Google Cloud environment with billing, build services and secret access configured:

```sh
gcloud run deploy lost-found-detective --source . --region YOUR_REGION --project YOUR_PROJECT --allow-unauthenticated --port 8080 --max-instances 1 --concurrency 1 --set-secrets GEMINI_API_KEY=gemini-api-key:latest
```

**Storage caveat:** Cloud Run's writable filesystem is ephemeral. Instance replacement or rollout can erase SQLite data; limiting instances does not make it durable. This configuration is for evaluation, not custody of real user data. For durable production service, migrate the relational schema to a managed database and uploads to private object storage. Do not place SQLite WAL files on a bucket filesystem. Configure AI quotas, retention, moderation and human escalation before accepting real-world claims. The API currently compares every eligible report synchronously, appropriate for a small challenge dataset, not a large public catalog.
