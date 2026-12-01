# Free deployment

This guide deploys WorkOS without a paid worker host and without a Render account.

| Piece | Host | Cost |
| --- | --- | --- |
| Web app | Vercel Hobby | Free |
| API | Vercel Functions | Free within Hobby limits |
| Worker | GitHub Actions scheduled job | Free for public repositories |
| Database / Auth / Storage / Realtime | Supabase | Existing project |

Vercel Hobby serves both the SPA and the Express API. The API function is `api/handler.ts`; `/api/*` is rewritten to it, so the web app and API share one origin.

## Limits

- Vercel Hobby functions have execution and usage limits.
- The API function is configured for a maximum 60-second duration.
- Cold starts are expected.
- The worker runs in 5-minute scheduled batches, not continuously.
- The repository is public, so standard GitHub Actions minutes are free.

Long PDF jobs should be tested against the 60-second function limit. Scraping and generation run in the worker, not inside the request.

## 1. Prepare Supabase

Use the existing Supabase project if it already has the `workos` schema and platform migrations applied.

Do not run `supabase db reset` against a hosted project.

If you are creating a fresh Supabase project for WorkOS only, link it and push this repository's migrations:

```bash
supabase link --project-ref <project-ref>
supabase db push
```

For an existing portfolio project, keep using its canonical platform migration history instead of pushing this repository's local migration history over it.

In Supabase Dashboard → Authentication → URL Configuration:

```text
Site URL:
https://<your-vercel-app>.vercel.app

Redirect URLs:
https://<your-vercel-app>.vercel.app/auth/callback
http://localhost:5173/auth/callback
```

Confirm the `workos` schema is exposed through PostgREST.

## 2. Deploy web and API to Vercel

Import the repository into Vercel.

Settings:

```text
Framework Preset: Other
Root Directory: .
Install Command: npm ci
Build Command: npm run build --workspace @workos/web
Output Directory: apps/web/dist
Node.js Version: 20+
```

`vercel.json` configures:

- the web build and output directory
- the `api/handler.ts` serverless function
- PDFKit data files for PDF generation
- an SPA fallback rewrite that excludes `/api/*`, so API requests reach the function

Vercel environment variables:

```bash
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<supabase-anon-key>

SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_ANON_KEY=<supabase-anon-key>
SUPABASE_SERVICE_ROLE_KEY=<supabase-service-role-key>

CORS_ORIGIN=https://<your-vercel-app>.vercel.app
WEB_APP_URL=https://<your-vercel-app>.vercel.app
LLM_PROVIDER=deterministic

GITHUB_DISPATCH_TOKEN=<fine-grained GitHub token>
GITHUB_REPO=MarieLouize/workos
```

Notes:

- Do not set `VITE_API_URL`. The frontend defaults to `/api`, which hits the Vercel function on the same origin.
- `VITE_*` variables are public and included in the browser bundle.
- `SUPABASE_SERVICE_ROLE_KEY` is server-only; never rename it with a `VITE_` prefix.
- Redeploy after changing a `VITE_*` value.
- Set `CORS_ORIGIN` to the production Vercel origin, including `https://` and no trailing slash. The API also allows `WEB_APP_URL` and Vercel deployment URLs automatically, which keeps preview deployments usable.

## 3. Add the GitHub Actions worker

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

Because the repository is public, GitHub Actions minutes are free. If the repository becomes private, reduce the cron interval to every 30 minutes or run the worker manually.

`Run all` in the app can trigger the worker immediately through `repository_dispatch`.

Create a fine-grained GitHub token:

1. GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens
2. Repository access: only `MarieLouize/workos`
3. Repository permissions → **Contents: Read and write**
4. Add it to Vercel as `GITHUB_DISPATCH_TOKEN`

Without the token, queued runs wait for the 5-minute schedule. You can also run the **WorkOS worker** workflow manually in GitHub.

## 4. Finish Supabase auth setup

After Vercel assigns the final production domain:

1. Set Supabase `Site URL` to the Vercel domain.
2. Add `https://<your-vercel-app>.vercel.app/auth/callback` as a redirect URL.
3. Keep `http://localhost:5173/auth/callback` for local development.
4. Redeploy Vercel if you changed `CORS_ORIGIN` or `WEB_APP_URL`.

## 5. Smoke test

1. Open the Vercel URL.
2. Sign in.
3. Confirm the app opens the expected personal workspace.
4. Open Opportunities and verify data loads through `/api`.
5. Open Sync and click **Run all**.
6. Run the **WorkOS worker** workflow manually if you do not want to wait for the schedule.
7. Confirm new scrape runs and opportunities appear.
8. Check Vercel function logs for API errors and GitHub Actions logs for worker errors.

## Updating the deployment

- Push to `main` to trigger a Vercel auto-deploy.
- The GitHub Actions worker uses the same `main` branch.
- Apply database changes before deploying code that depends on them.
- Keep the hosted Supabase migration history separate from local resets.

## Cost and reliability notes

- Vercel Hobby has monthly function invocation and bandwidth limits.
- Vercel functions cold-start after inactivity.
- GitHub Actions scheduled runs can be delayed during busy periods.
- Public repositories get free standard GitHub Actions minutes.
- Supabase free-tier project limits still apply.
- If the API needs long-running requests or always-on workers, move the API and worker to an always-on host.
