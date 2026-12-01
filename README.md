# WorkOS

A career workspace for running a job search and publishing evidence-backed content from one shared context graph.

You can run the full stack locally or deploy it on a free stack: Vercel Hobby for the web app and API functions, GitHub Actions for the worker, and Supabase for data.

## Start here

- [Local development](./docs/LOCAL_DEVELOPMENT.md) — complete setup from a fresh clone
- [Free deployment](./docs/DEPLOYMENT.md) — Vercel + GitHub Actions + Supabase
- [Architecture](./docs/ARCHITECTURE.md) — how the apps and data fit together
- [Contributing](./CONTRIBUTING.md) — workflow and verification checklist
- [Docs index](./docs/README.md) — all project notes

## Prerequisites

- Node.js 20+
- npm 10+
- Docker Desktop or another Docker runtime
- Supabase CLI

Install the Supabase CLI if you do not have it:

```bash
npm install --global supabase
```

## Quick start

```bash
git clone https://github.com/MarieLouize/workos.git
cd workos

npm install

supabase start          # starts local Postgres, Auth, Storage, Studio, and Mailpit
supabase db reset       # applies migrations and seed data

cp .env.example .env
# Fill in SUPABASE_* and VITE_SUPABASE_* from `supabase status -o env`

npm run dev
```

Open:

- Web: http://localhost:5173
- API health: http://localhost:8787/health
- Supabase Studio: http://localhost:54323
- Local email inbox: http://localhost:54324

Optional demo workspace:

```bash
npm run db:demo
```

Then sign in with `demo@workos.local` and the `DEMO_PASSWORD` from `.env`.

## What is included

- `Hunt` — search profiles, source scraping, opportunities, applications, and artifacts
- Always-on default profile for entry-to-mid tech, support, and EMEA roles
- EMEA-friendly filtering for every scraped job
- Opportunities can aggregate across every workspace you belong to; the all-workspaces toggle defaults on
- `Publish` — content planning and evidence-backed drafts
- `Context` — career profiles and verified evidence used by both loops
- Multi-tenant organizations, members, roles, RLS, audit log, and usage limits
- Local Supabase stack with migrations, seeds, and a background worker

## Repository layout

```text
apps/web        React + Vite SPA
apps/api        Express API for privileged operations
apps/worker     background job consumer for scraping and generation
packages/core   shared schemas, classification, scoring, and dedupe
packages/db     Supabase clients and generated database types
packages/llm    LLM provider interface and prompts
supabase        local config, migrations, seed data, and RLS tests
scripts         local demo seed, RLS checks, and auth checks
docs            setup, architecture, and historical design notes
```

## Common commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Run web, API, and worker together |
| `npm run dev:web` | Run only the web app |
| `npm run dev:api` | Run only the API |
| `npm run dev:worker` | Run only the worker |
| `npm run typecheck` | Typecheck all workspaces |
| `npm test` | Run all workspace tests |
| `npm run build` | Build all workspaces |
| `supabase start` | Start local Supabase |
| `supabase stop` | Stop local Supabase |
| `supabase db reset` | Reapply migrations and seed data |
| `npm run db:types` | Regenerate database types from local Supabase |
| `npm run db:demo` | Seed a disposable demo organization |
| `npm run test:rls` | Run cross-tenant RLS checks against local Supabase |

## Environment

Copy `.env.example` to `.env` and fill in the local Supabase values. Never commit `.env`.

The service role key is server-only. Do not expose it through `VITE_*` variables or the browser.

## Database schemas

- `public` — identity, organizations, memberships, invitations
- `workos` — WorkOS application tables
- `cadence` and `learning` — isolated platform boundary checks and shared reference data

Migrations are the source of truth. Use `supabase db reset` for a clean local database.

## Historical notes

The phase documents, original SaaS plan, case study, and demo script are kept in `docs/` for context. They describe how the project evolved and are not required reading for local setup.
