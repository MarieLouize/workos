# Free deployment

This guide deploys WorkOS on a free stack:

| Piece | Host | Cost |
| --- | --- | --- |
| Web app | Vercel Hobby | Free |
| API | Render free web service | Free, sleeps when idle |
| Worker | GitHub Actions scheduled job | Free for public repositories |
| Database / Auth / Storage / Realtime | Supabase | Existing project |

There is no paid Render background worker.

## 1. Prepare Supabase

Use the existing Supabase project if it already has the `workos` schema and migrations applied.

Do not run `supabase db reset` against a hosted project.

If you are creating a fresh Supabase project for WorkOS only, link it and push the migrations from this repository:

```bash
supabase link --project-ref <project-ref>
supabase db push
```

For an existing portfolio project, keep using the canonical platform migration history instead of pushing this repository's local migration history over it.

In Supabase Dashboard → Authentication → URL Configuration:

```text
Site URL:
https://<your-vercel-app>.vercel.app

Redirect URLs:
https://<your-vercel-app>.vercel.app/auth/callback
http://localhost:5173/auth/callback
```

Confirm the `workos` schema is exposed through PostgREST. This is handled by the deployed schema migrations and the hosted project configuration.

## 2. Deploy the API to Render

The repository includes `render.yaml` with one free web service:

- `workos-api`
- health check: `/health`
- no separate worker service

In Render:

1. Choose **New → Blueprint**
2. Connect `MarieLouize/workos`
3. Apply the blueprint
4. Enter the secrets when prompted

API environment:

```bash
NODE_ENV=production
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_ANON_KEY=<supabase-anon-key>
SUPABASE_SERVICE_ROLE_KEY=<supabase-service-role-key>
CORS_ORIGIN=https://<your-vercel-app>.vercel.app
WEB_APP_URL=https://<your-vercel-app>.vercel.app
LLM_PROVIDER=deterministic
```

After deployment, copy the public API URL, for example:

```text
https://workos-api.onrender.com
```

Render free services sleep after inactivity. The first request after sleep will be slow.

## 3. Add the GitHub Actions worker

The worker runs on a schedule instead of an always-on Render worker.

Open GitHub → repository → **Settings → Secrets and variables → Actions** and add:

```bash
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<supabase-service-role-key>
```

The workflow is `.github/workflows/worker.yml`.

It:

- runs every 5 minutes
- can be started manually with **Run workflow**
- runs the worker in one-shot mode
- drains queued jobs, then exits after 30 seconds of idle time

Because the repository is public, GitHub Actions minutes are free. If the repository becomes private, reduce the cron interval to every 30 minutes or run the worker only manually.

`Run all` in the app may take up to 5 minutes to be picked up by the scheduled workflow. For immediate processing, open the **WorkOS worker** workflow in GitHub and run it manually.

## 4. Deploy the web app to Vercel

Import the repository into Vercel.

Use the repository root, not `apps/web`.

Settings:

```text
Framework Preset: Other
Root Directory: .
Install Command: npm ci
Build Command: npm run build --workspace @workos/web
Output Directory: apps/web/dist
Node.js Version: 20+
```

Vercel environment variables:

```bash
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<supabase-anon-key>
VITE_API_URL=https://workos-api.onrender.com
```

Notes:

- `VITE_API_URL` is the Render API origin only. Do not add `/api` or a trailing slash.
- All `VITE_*` values are public and included in the browser bundle.
- Never put `SUPABASE_SERVICE_ROLE_KEY` in Vercel.
- Redeploy after changing a Vite environment variable.

`vercel.json` supplies the build command, output directory, and SPA fallback.

## 5. Connect the services

After Vercel assigns the production domain:

1. Set Render `CORS_ORIGIN` to the Vercel production origin.
2. Set Render `WEB_APP_URL` to the same origin.
3. Set Supabase `Site URL` and redirect URLs to the Vercel domain.
4. Confirm `VITE_API_URL` on Vercel points to the Render API.
5. Redeploy Vercel if any `VITE_*` value changed.

CORS origins must match exactly, including `https://` and no trailing slash.

## 6. Smoke test

1. Open the Vercel URL.
2. Sign in.
3. Confirm the app opens the expected personal workspace.
4. Open Opportunities and verify data loads through the API.
5. Open Sync and click **Run all**.
6. Run the **WorkOS worker** workflow manually if you do not want to wait for the schedule.
7. Confirm new scrape runs and opportunities appear.
8. Check Render logs for API errors and GitHub Actions logs for worker errors.

## Updating the deployment

- Push to `main` to trigger Vercel and Render auto-deploys.
- The GitHub Actions worker uses the same `main` branch.
- Apply database changes before deploying code that depends on them.
- Keep the hosted Supabase migration history separate from local resets.

## Cost and reliability notes

- Render free web services sleep; cold starts are expected.
- GitHub Actions scheduled runs can be delayed during busy periods.
- Public repositories get free standard GitHub Actions minutes.
- Supabase free-tier project limits still apply.
- If usage grows, upgrade Render or move the worker to an always-on host.
