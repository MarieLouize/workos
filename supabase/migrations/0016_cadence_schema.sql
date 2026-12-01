-- Shared-auth pattern test: a second app uses its own schema while reusing the
-- platform's auth, organizations, and RLS helpers.

create schema if not exists cadence;

grant usage on schema cadence to anon, authenticated, service_role;

create table if not exists cadence.notes (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 200),
  body text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists cadence_notes_org_idx on cadence.notes (org_id, created_at desc);
create index if not exists cadence_notes_user_idx on cadence.notes (user_id);

create trigger cadence_notes_updated_at
  before update on cadence.notes
  for each row execute function public.set_updated_at();

alter table cadence.notes enable row level security;

drop policy if exists cadence_notes_select on cadence.notes;
create policy cadence_notes_select on cadence.notes
  for select using (public.is_org_member(org_id));

drop policy if exists cadence_notes_insert on cadence.notes;
create policy cadence_notes_insert on cadence.notes
  for insert with check (
    public.has_org_role(org_id, array['owner', 'admin', 'member'])
    and user_id = auth.uid()
  );

drop policy if exists cadence_notes_update on cadence.notes;
create policy cadence_notes_update on cadence.notes
  for update using (
    public.has_org_role(org_id, array['owner', 'admin', 'member'])
    and user_id = auth.uid()
  )
  with check (
    public.has_org_role(org_id, array['owner', 'admin', 'member'])
    and user_id = auth.uid()
  );

drop policy if exists cadence_notes_delete on cadence.notes;
create policy cadence_notes_delete on cadence.notes
  for delete using (
    public.has_org_role(org_id, array['owner', 'admin', 'member'])
    and user_id = auth.uid()
  );

grant select, insert, update, delete on cadence.notes to authenticated, service_role;

-- anon has schema usage but no table privileges.
