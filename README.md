# BizRepAi — Receptionist Portal

White-label client portal for an AI receptionist agency running voice agents on
[Retell AI](https://www.retellai.com). Two roles:

- **ADMIN** (agency owner) — sees every client, maps Retell agents to clients,
  edits revenue, manages branding and the Retell connection.
- **CLIENT** (each business) — sees only their own calls and stats, in their own
  timezone. Sidebar: Overview, Calls, Account.

Stack: Next.js 16 (App Router) · TypeScript · Tailwind v4 · PostgreSQL + Prisma 7 ·
bcrypt · zod · Recharts · `retell-sdk`. Deploys to Vercel.

---

## Features

| Area | What you get |
|---|---|
| Overview | Today / 7d / 30d / Lifetime, client filter, KPI cards (calls, transfers + %, avg duration, minutes), daily call-volume chart labelled with its timezone, outcomes breakdown, recent calls |
| Calls | Search (summary, transcript, phone), filters, KPIs, sortable + paginated table, CSV export, detail page with analysis, summary, recording player, chat-style transcript, admin-editable revenue |
| Clients | Create client + login + agent mapping in one form; cards with call/agent counts, username, timezone; edit agents, reset password, pause/resume, delete (with confirm). Clicking a card opens the Overview filtered to that client |
| Settings | Branding (name, colour picker + hex, logo upload/URL, use default) applied to the whole portal and login page; default timezone; Retell connection (validate key, connected-as, disconnect, webhook status, Sync now) |
| Notifications | Bell with new / unsuccessful / transferred / voicemail calls from the last 7 days, scoped per role |
| Auth | Username + password (bcrypt, cost 12), HTTP-only session cookies, Remember me, login rate limiting, invite-code protected first-admin sign-up |

---

## Local development

Requirements: Node.js 20.9+ and a PostgreSQL 14+ database.

```bash
npm install
cp .env.example .env          # then fill in DATABASE_URL, ENCRYPTION_KEY, SIGNUP_ACCESS_CODE
npx prisma migrate dev --name init
npm run db:seed               # optional demo data
npm run dev
```

Open http://localhost:3000.

**Demo logins** (created by `npm run db:seed` — local use only):

| Role | Username | Password |
|---|---|---|
| Admin | `admin` | `BizRepDemo!2026` |
| Client (BrightSmile Dental) | `brightsmile` | `ClientDemo!2026` |
| Client (Summit Plumbing Co.) | `summitplumbing` | `ClientDemo!2026` |

Without seeding, go to `/signup`, enter your `SIGNUP_ACCESS_CODE`, and create the admin.

> Retell can't deliver webhooks to `localhost`. Locally, use **Settings → Sync now**
> to import calls, or expose the app with a tunnel (e.g. `cloudflared`, `ngrok`) and set
> `APP_URL` to the tunnel's https URL.

---

## Deploying to Vercel

1. **Database.** Create a Postgres database (Neon via the Vercel Marketplace works well) and
   copy its connection string. Use the pooled URL if your provider offers one.
2. **Migrations.** Commit `prisma/migrations` (created by `prisma migrate dev` above), then apply
   them to production once:
   ```bash
   DATABASE_URL="<production url>" npx prisma migrate deploy
   ```
   (Or set the Vercel Build Command to `npx prisma migrate deploy && npm run build`.)
3. **Environment variables** (Project → Settings → Environment Variables):
   `DATABASE_URL`, `ENCRYPTION_KEY`, `SIGNUP_ACCESS_CODE`, `CRON_SECRET`,
   `APP_URL=https://your-domain.com`, optionally `BLOB_READ_WRITE_TOKEN`.
4. **Deploy** (`vercel --prod` or push to the connected Git repo).
5. Visit `https://your-domain.com/signup`, enter the access code, create the admin account.
6. **Settings → Retell connection**: paste your API key → *Validate & connect*.
7. **Clients → New client**: tick the Retell agents that belong to that business → *Create client*.
   The portal points those agents' webhook at `https://your-domain.com/api/webhooks/retell`
   (events `call_started`, `call_ended`, `call_analyzed`), publishes them, and backfills recent calls.
8. Optionally press **Sync now** to import the full history for all mapped agents.

`vercel.json` schedules `/api/cron/sync` every 15 minutes as a safety net for missed webhooks
(sub-daily crons need a Vercel Pro plan; on Hobby change the schedule to daily). Don't seed production.

---

## Deploying to Netlify

Netlify runs Next.js apps with server routes. Use a Git-connected site or the Netlify CLI rather than
drag-and-drop, because the app needs environment variables before it can serve pages:

1. Create the site (Add new site → Import from Git, or `netlify init`). `netlify.toml` sets the build.
2. Site configuration → Environment variables: add `DATABASE_URL`, `ENCRYPTION_KEY`, `SIGNUP_ACCESS_CODE`,
   `CRON_SECRET` and `APP_URL=https://<your-site>.netlify.app` (or your domain).
3. Apply migrations to the production database once:
   `DATABASE_URL="<production url>" npx prisma migrate deploy`.
4. Deploy, then follow steps 5–8 of the Vercel section.

`vercel.json`'s cron doesn't run on Netlify. Either call the sync endpoint from any scheduler
(e.g. a Netlify scheduled function or cron-job.org) every 15 minutes with
`Authorization: Bearer <CRON_SECRET>` on `GET /api/cron/sync`, or rely on webhooks plus **Sync now**.

---

## Retell integration notes

Checked against Retell's docs (Nov 2026):

- **Webhooks**: `POST {event, call}`; we handle `call_started`, `call_ended`, `call_analyzed`
  and ignore other events with `204`. Retell retries non-2xx responses up to 3 times.
- **Signature**: `X-Retell-Signature` is verified over the raw body with `Retell.verify(body, apiKey, signature)`.
  Use the API key that has the **webhook badge** in Retell's dashboard — only that key can verify webhooks.
- **Idempotency**: calls are upserted on `retellCallId`; later or duplicate events are merged so a thinner
  payload never wipes richer data (e.g. `call_ended` after `call_analyzed`).
- **Webhook registration**: set per agent (`webhook_url`, `webhook_events`) when an agent is mapped, then
  published. Agent-level webhooks override the account-level one. Unmapping or disconnecting clears it.
- **Backfill**: list calls per agent (`filter_criteria.agent`), then fetch each new/unanalysed call in full,
  because the list endpoint omits transcripts and recordings.
- **Outcome**: `Voicemail` if `call_analysis.in_voicemail` or `voicemail_reached`; `Transferred` if
  `disconnection_reason` is `call_transfer`/`transfer_bridged` or a `transfer_destination` exists;
  otherwise `Successful`/`Unsuccessful` from `call_analysis.call_successful` (failed dials count as unsuccessful).
- If an agent's data storage setting is "everything except PII" or "basic attributes only", Retell may
  delete recordings/transcripts shortly after the call, so those fields can be empty.

---

## Security notes

- **Tenant isolation is enforced on the server.** Every call query goes through `callScope()`
  (`src/lib/auth/guard.ts`): client users are pinned to their own `clientId` from the session, whatever the
  URL says. Call detail pages, CSV export and notifications all use it. Admin-only pages and server actions
  check the role on the server (`requireAdmin` / `assertAdmin`).
- **Passwords** are hashed with bcrypt (cost 12). Unknown usernames still run a bcrypt compare, so timing
  doesn't reveal which usernames exist.
- **Sessions**: a random 256-bit token in an `HttpOnly`, `SameSite=Lax`, `Secure` (in production) cookie.
  Only its SHA-256 hash is stored. "Remember me" keeps it for 30 days; otherwise it's a browser-session
  cookie with a 12-hour server-side expiry. Password changes/resets and pausing a client revoke sessions.
- **Rate limiting**: 5 failed logins per IP+username and 25 per IP per 15 minutes (stored in Postgres, so it
  works across serverless instances). Sign-up attempts are throttled too.
- **Sign-up** requires `SIGNUP_ACCESS_CODE` (constant-time compare) and closes once an admin exists.
- **Retell API key** is encrypted with AES-256-GCM using `ENCRYPTION_KEY`, only decrypted server-side, and
  never sent to the browser (the UI shows the last 4 characters).
- **Webhooks** are rejected unless the Retell signature verifies. The cron endpoint requires `CRON_SECRET`.
- **CSRF**: server actions get Next.js's built-in origin check; the cookie-authenticated POST routes
  (`/api/retell/sync`, `/api/notifications`) check `Origin` against `Host`.
- **Input validation** with zod on every action; CSV export neutralises spreadsheet formula injection;
  logo uploads are limited to PNG/JPG/WebP/GIF ≤ 512 KB (no SVG); security headers set in `next.config.ts`.
- Put the app behind HTTPS only, rotate `SIGNUP_ACCESS_CODE` after creating the admin (or unset it), and
  keep `ENCRYPTION_KEY` in your secret manager.

---

## Project layout

```
prisma/schema.prisma          data model (Agency, User, Session, Client, AgentMapping, Call, LoginAttempt)
scripts/seed.ts               demo data
src/app/(portal)/             overview, calls, calls/[id], clients, settings, account
src/app/login, signup         auth pages (branded)
src/app/actions/              server actions (auth, clients, settings, calls)
src/app/api/webhooks/retell   Retell webhook receiver
src/app/api/retell/sync       "Sync now" backfill (admin)
src/app/api/cron/sync         scheduled reconcile (CRON_SECRET)
src/app/api/calls/export      CSV export (scoped)
src/app/api/notifications     notification bell feed
src/lib/auth/                 sessions, passwords, guards (tenant scope)
src/lib/retell/               Retell client, normalisation, sync, webhook binding
```

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` | `prisma generate` + production build |
| `npm run db:migrate` | Create/apply a migration in development |
| `npm run db:deploy` | Apply migrations (production) |
| `npm run db:seed` | Load demo data |
| `npm run typecheck` / `npm run lint` | Checks |
