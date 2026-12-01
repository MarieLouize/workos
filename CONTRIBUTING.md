# Contributing

The project can run locally or deploy on the free stack. Read [Local development](./docs/LOCAL_DEVELOPMENT.md) first; hosted setup is in [Free deployment](./docs/DEPLOYMENT.md).

## Workflow

1. Create a branch from `main`.
2. Make a focused change.
3. Run the verification commands below.
4. Open a pull request with a short summary and test notes.

Keep commits focused. Use a short imperative message, for example:

```text
fix: handle expired sync runs
feat: add opportunity notes
docs: clarify local Supabase setup
```

## Before opening a pull request

Run from the repository root:

```bash
npm run typecheck
npm test
npm run build
```

If you changed migrations, RLS, or organization-scoped data access, also run against local Supabase:

```bash
npm run test:rls
```

If your change affects auth or cadence boundaries:

```bash
npm run test:cadence-auth
```

## Code conventions

- TypeScript across the monorepo.
- Shared schemas and rules belong in `packages/core`.
- Database access belongs in the app that owns the operation.
- Follow the existing React and API patterns before introducing a new abstraction.
- Prefer small focused modules over broad utility files.
- Do not add comments that restate the code.
- Keep user-facing copy plain and direct.

## Database changes

Migrations are the source of truth:

```bash
supabase migration new describe_your_change
```

Then edit the migration and reset locally:

```bash
supabase db reset
npm run db:types
```

Rules:

- Never edit the hosted database directly.
- Never edit `packages/db/src/database.generated.ts` by hand.
- Put schema comments in the migration, not in generated output.
- Add or update seed data when a new global reference table needs defaults.
- Preserve the tenant boundary: every organization-owned table carries `org_id`.
- Add RLS policies for new tenant-owned tables.

## Secrets

- Never commit `.env`.
- Never expose `SUPABASE_SERVICE_ROLE_KEY` through a `VITE_*` variable.
- Keep local Supabase keys local.
- Use a password manager or secret-sharing tool for shared credentials.

## Pull request checklist

- [ ] Change is scoped to one problem
- [ ] Typecheck passes
- [ ] Tests pass
- [ ] Build passes
- [ ] Migration reset works locally, if applicable
- [ ] No secrets or `.env` files included
- [ ] Docs updated when setup or behavior changed
- [ ] Screenshots included for visible UI changes

## Handing work to another developer

The next developer should be able to:

1. Clone the repository.
2. Run `npm install`.
3. Run `supabase start` and `supabase db reset`.
4. Create their own `.env` from `supabase status -o env`.
5. Run `npm run dev`.

If any of those steps fail, fix the documentation or the setup path before adding more features.
