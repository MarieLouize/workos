-- Publish module: signals, content pieces, and measured outcomes.

create table if not exists public.signals (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  career_profile_id uuid not null references public.career_profiles (id) on delete cascade,
  source text not null,
  url text,
  title text not null,
  body text,
  tags text[] not null default '{}',
  status text not null default 'new' check (status in ('new', 'saved', 'used', 'rejected')),
  captured_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (career_profile_id, org_id)
    references public.career_profiles (id, org_id) on delete cascade
);

create index if not exists signals_org_idx on public.signals (org_id, career_profile_id, status, captured_at desc);

create trigger signals_updated_at
  before update on public.signals
  for each row execute function public.set_updated_at();

create table if not exists public.content_pieces (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  career_profile_id uuid not null references public.career_profiles (id) on delete cascade,
  signal_id uuid references public.signals (id) on delete set null,
  format text not null check (format in ('single', 'thread', 'card', 'reply', 'article')),
  platform text not null check (platform in ('linkedin', 'x', 'instagram', 'threads', 'blog', 'other')),
  body text not null,
  status text not null default 'idea' check (
    status in ('idea', 'draft', 'needs_review', 'approved', 'scheduled', 'posted', 'measured', 'rejected')
  ),
  expected_outcome jsonb not null default '{}'::jsonb check (jsonb_typeof(expected_outcome) = 'object'),
  decision_note text,
  scheduled_for timestamptz,
  posted_url text,
  posted_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  approved_by uuid references auth.users (id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (career_profile_id, org_id)
    references public.career_profiles (id, org_id) on delete cascade
);

create index if not exists content_pieces_org_idx
  on public.content_pieces (org_id, career_profile_id, status, scheduled_for);

create trigger content_pieces_updated_at
  before update on public.content_pieces
  for each row execute function public.set_updated_at();

create table if not exists public.post_metrics (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  content_piece_id uuid not null references public.content_pieces (id) on delete cascade,
  metric text not null,
  value numeric not null,
  captured_at timestamptz not null default now(),
  unique (content_piece_id, metric, captured_at)
);

create index if not exists post_metrics_piece_idx on public.post_metrics (content_piece_id, metric);

alter table public.signals enable row level security;
alter table public.content_pieces enable row level security;
alter table public.post_metrics enable row level security;

drop policy if exists signals_select on public.signals;
create policy signals_select on public.signals
  for select using (public.is_org_member(org_id));

drop policy if exists signals_write on public.signals;
create policy signals_write on public.signals
  for all using (public.has_org_role(org_id, array['owner', 'admin', 'member']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'member']));

drop policy if exists content_pieces_select on public.content_pieces;
create policy content_pieces_select on public.content_pieces
  for select using (public.is_org_member(org_id));

drop policy if exists content_pieces_write on public.content_pieces;
create policy content_pieces_write on public.content_pieces
  for all using (public.has_org_role(org_id, array['owner', 'admin', 'member']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'member']));

drop policy if exists post_metrics_select on public.post_metrics;
create policy post_metrics_select on public.post_metrics
  for select using (public.is_org_member(org_id));

drop policy if exists post_metrics_write on public.post_metrics;
create policy post_metrics_write on public.post_metrics
  for all using (public.has_org_role(org_id, array['owner', 'admin', 'member']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'member']));
