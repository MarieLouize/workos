# Local development

This guide starts from a fresh clone and ends with the full app running locally.

## 1. Install prerequisites

You need:

- Node.js 20+
- npm 10+
- Docker Desktop or another Docker-compatible runtime
- Supabase CLI

Check versions:

```bash
node --version
npm --version
docker --version
supabase --version
```

If the Supabase CLI is missing:

```bash
npm install --global supabase
```

On a machine where global installs are not allowed, use `npx supabase` instead of `supabase` in the commands below.

## 2. Install dependencies

```bash
git clone https://github.com/MarieLouize/workos.git
cd workos
npm install
```

The repository uses npm workspaces. Always install from the repository root.

## 3. Start local Supabase

Make sure Docker is running, then:

```bash
supabase start
```

This starts the local database, Auth, Storage, Realtime, Studio, and Mailpit email catcher.

Apply all migrations and seed data:

```bash
supabase db reset
```

`db reset` is safe during development, but it deletes all local data.

## 4. Create your environment file

```bash
cp .env.example .env
```

Read the local Supabase values:

```bash
supabase status -o env
```

Map them into `.env`:

| `supabase status` key | `.env` variable |
| --- | --- |
| `API_URL` | `SUPABASE_URL` and `VITE_SUPABASE_URL` |
| `ANON_KEY` | `SUPABASE_ANON_KEY` and `VITE_SUPABASE_ANON_KEY` |
| `SERVICE_ROLE_KEY` | `SUPABASE_SERVICE_ROLE_KEY` |
| `DB_URL` | `SUPABASE_DB_URL` (optional, for psql) |

Example local values look like:

```bash
SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_URL=http://127.0.0.1:54321
SUPABASE_ANON_KEY=<local anon key>
VITE_SUPABASE_ANON_KEY=<local anon key>
SUPABASE_SERVICE_ROLE_KEY=<local service role key>
```

Keep the service role key out of the browser and never commit `.env`.

## 5. Run the app

```bash
npm run dev
```

This starts:

- Web at http://localhost:5173
- API at http://localhost:8787
- Worker in the same terminal group

Open http://localhost:5173.

You can also run each process separately:

```bash
npm run dev:web
npm run dev:api
npm run dev:worker
```

If the worker is not running, scraping jobs stay queued.

## 6. Create a user or seed the demo

The login screen does not expose public signup. Choose one of these:

### Option A: demo workspace

Ensure `.env` has:

```bash
DEMO_EMAIL=demo@workos.local
DEMO_PASSWORD=demo-workos-2026
DEMO_ORG_SLUG=demo-career-os
DEMO_ORG_NAME=WorkOS Demo
```

Then:

```bash
npm run db:demo
```

Sign in with the demo email and password. If the demo organization already exists, the script exits without duplicating it.

### Option B: create your own user

Open Supabase Studio at http://localhost:54323:

1. Go to **Authentication → Users**
2. Add a user with an email and password
3. Sign in through the app
4. Complete onboarding to create an organization and career profile

## 7. Useful local URLs

| Service | URL |
| --- | --- |
| Web app | http://localhost:5173 |
| API health | http://localhost:8787/health |
| Supabase API | http://127.0.0.1:54321 |
| Supabase Studio | http://localhost:54323 |
| Mailpit inbox | http://localhost:54324 |
| Local Postgres | `postgresql://postgres:postgres@127.0.0.1:54322/postgres` |

## Environment variables

Required for local development:

| Variable | Used by | Notes |
| --- | --- | --- |
| `SUPABASE_URL` | API, worker, scripts | Local Supabase API URL |
| `SUPABASE_ANON_KEY` | API, scripts | Local anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | API, worker, scripts | Server-only |
| `VITE_SUPABASE_URL` | Web | Must match `SUPABASE_URL` |
| `VITE_SUPABASE_ANON_KEY` | Web | Must match `SUPABASE_ANON_KEY` |

Optional:

| Variable | Purpose |
| --- | --- |
| `VITE_API_URL` | Custom API origin; leave blank locally to use the Vite `/api` proxy |
| `SUPABASE_DB_URL` | Direct Postgres URL for psql or migration tooling |
| `LLM_PROVIDER` | `deterministic`, `anthropic`, `openai`, or `deepseek` |
| `ANTHROPIC_API_KEY` / `OPENAI_API_KEY` / `DEEPSEEK_API_KEY` | Required only for the matching LLM provider |
| `DEMO_*` | Demo seed values |

Use `LLM_PROVIDER=deterministic` unless you are intentionally testing a hosted model.

## Database and migrations

Migrations live in `supabase/migrations`.

The local schemas are split by responsibility:

- `public` — identity and tenancy
- `workos` — WorkOS application tables
- `cadence` — isolated auth-boundary check
- `learning` — shared learning reference data

To change the schema:

```bash
supabase migration new describe_your_change
```

Edit the generated SQL file, then:

```bash
supabase db reset
npm run db:types
```

`npm run db:types` writes `packages/db/src/database.generated.ts`. Do not hand-edit generated output. `packages/db/src/database.types.ts` is the stable wrapper that narrows text columns into app unions.

Never edit the hosted database directly. Change a migration and apply it locally first.

## Seeds

- `supabase/seed.sql` — global taxonomy and reference presets
- `supabase/seeds/learning.sql` — shared learning reference data
- `npm run db:demo` — disposable demo organization and user

Seeds are re-applied by `supabase db reset`.

## Sync and worker behavior

The API enqueues jobs in `workos.jobs`. The worker claims jobs and runs scraping or generation work.

For local development:

1. Keep `npm run dev` running so the worker is alive.
2. Open **Sync** in the app and run a sync.
3. Inspect `workos.jobs`, `workos.sync_runs`, and `workos.scrape_runs` in Studio.
4. Check the API and worker terminal output for errors.

The scheduler is enabled by default and uses the saved schedule. Leave `SCHEDULER_ENABLED=true` unless you want to avoid automatic local runs.

## Verification before handing work over

Run these from the repository root:

```bash
npm run typecheck
npm test
npm run build
```

If you changed migrations or RLS, also run this against local Supabase:

```bash
npm run test:rls
```

The RLS script needs `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` in the environment.

## Troubleshooting

### `workos` schema is missing or PostgREST cannot find tables

The app uses the `workos` schema, not `public`.

```bash
supabase db reset
supabase stop
supabase start
```

Confirm `supabase/config.toml` exposes `workos`:

```toml
schemas = ["public", "workos", "cadence", "learning", "graphql_public"]
```

### Docker is not running

`supabase start` fails if Docker is unavailable. Start Docker and retry.

### Port already in use

Check for an older Supabase stack or dev server:

```bash
supabase stop
```

Then stop any process using ports `5173`, `8787`, `54321`, or `54323`.

### Login redirects fail

The local auth URLs are configured in `supabase/config.toml`. They should include:

```toml
site_url = "http://localhost:5173"
additional_redirect_urls = ["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:5173/auth/callback"]
```

Restart Supabase after changing this file.

### Worker is not processing jobs

Check that `npm run dev` includes the worker, or run:

```bash
npm run dev:worker
```

Then confirm the job status in Studio under the `workos` schema.

### Frontend shows stale auth or workspace state

Clear site data for `localhost:5173` and sign in again. The app stores selected organization and theme preferences in `localStorage`.

## Sharing this repository with another developer

Do not send your `.env` file.

The next developer should:

1. Clone the repository.
2. Install dependencies.
3. Run their own local Supabase stack.
4. Generate their own `.env` from `supabase status -o env`.
5. Run `supabase db reset` and `npm run dev`.

Local Supabase keys are local-only. If you later connect to a shared hosted project, share credentials through a password manager or secret-sharing tool, never through Git or chat.
