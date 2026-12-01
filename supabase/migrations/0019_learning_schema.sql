-- Shared learning platform: concept encyclopedia, paths, assessments, and mastery.
--
-- This is a platform-owned schema, not an app-owned schema. Mindframe and Lucent
-- both read from it and publish their own artifacts into it. It is exposed as
-- "learning" so both clients can use the same concept identity.
--
-- Visibility:
--   * concepts, aliases, edges, sources, book expositions, explanations, and
--     canonical skills are global reference data (readable by authenticated).
--   * Lucent repo expositions and app-specific assessments may carry org_id and
--     are readable only by members of that organization.
--   * paths, mentions, attempts, progress, and evidence are always org-scoped.

create schema if not exists learning;

grant usage on schema learning to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Global reference: concept identity
-- ---------------------------------------------------------------------------

create table if not exists learning.concepts (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique
    check (slug ~ '^[a-z0-9]+(?:[.-][a-z0-9]+)+$'),
  name text not null check (char_length(trim(name)) between 1 and 160),
  kind text not null check (
    kind in (
      'principle', 'pattern', 'algorithm', 'data_structure',
      'framework', 'technique', 'tool', 'model'
    )
  ),
  definition text not null check (char_length(trim(definition)) >= 10),
  difficulty smallint not null default 0 check (difficulty between 0 and 5),
  audience_min smallint not null default 0 check (audience_min between 0 and 4),
  status text not null default 'draft' check (status in ('draft', 'reviewed', 'canonical')),
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists concepts_kind_idx on learning.concepts (kind, difficulty);
create index if not exists concepts_status_idx on learning.concepts (status);

drop trigger if exists concepts_updated_at on learning.concepts;
create trigger concepts_updated_at
  before update on learning.concepts
  for each row execute function public.set_updated_at();

create table if not exists learning.concept_aliases (
  id uuid primary key default gen_random_uuid(),
  concept_id uuid not null references learning.concepts (id) on delete cascade,
  alias text not null check (char_length(trim(alias)) between 1 and 160),
  source text,
  created_at timestamptz not null default now(),
  unique (concept_id, alias)
);

create index if not exists concept_aliases_lookup_idx
  on learning.concept_aliases (lower(alias));

create table if not exists learning.concept_edges (
  id uuid primary key default gen_random_uuid(),
  from_concept_id uuid not null references learning.concepts (id) on delete cascade,
  to_concept_id uuid not null references learning.concepts (id) on delete cascade,
  relation text not null check (relation in ('prerequisite', 'part_of', 'contrasts', 'related')),
  origin text not null default 'curated' check (origin in ('declared', 'inferred', 'curated', 'imported')),
  confidence numeric(3, 2) not null default 1 check (confidence between 0 and 1),
  note text,
  created_at timestamptz not null default now(),
  check (from_concept_id <> to_concept_id),
  unique (from_concept_id, to_concept_id, relation)
);

create index if not exists concept_edges_from_idx on learning.concept_edges (from_concept_id, relation);
create index if not exists concept_edges_to_idx on learning.concept_edges (to_concept_id, relation);

create table if not exists learning.concept_sources (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique
    check (slug ~ '^[a-z0-9]+(?:[.:-][a-z0-9]+)+$'),
  kind text not null check (kind in ('book', 'repo', 'docs', 'article', 'video', 'course')),
  title text not null check (char_length(trim(title)) between 1 and 300),
  author text,
  locator text,
  license text,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Global reference: expositions and explanations
-- ---------------------------------------------------------------------------

-- Book excerpts and other global source material live here with org_id = null.
-- Lucent repo excerpts set org_id; they are private to that organization.
create table if not exists learning.concept_expositions (
  id uuid primary key default gen_random_uuid(),
  concept_id uuid not null references learning.concepts (id) on delete cascade,
  source_id uuid not null references learning.concept_sources (id) on delete cascade,
  org_id uuid references public.organizations (id) on delete cascade,
  locator text,
  raw_excerpt text not null check (char_length(trim(raw_excerpt)) >= 1),
  framing text,
  divergence_group text,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (concept_id, source_id, locator)
);

create index if not exists concept_expositions_concept_idx
  on learning.concept_expositions (concept_id, org_id);
create index if not exists concept_expositions_source_idx
  on learning.concept_expositions (source_id);

drop trigger if exists concept_expositions_updated_at on learning.concept_expositions;
create trigger concept_expositions_updated_at
  before update on learning.concept_expositions
  for each row execute function public.set_updated_at();

create table if not exists learning.concept_explanations (
  id uuid primary key default gen_random_uuid(),
  concept_id uuid not null references learning.concepts (id) on delete cascade,
  audience_level smallint not null check (audience_level between 0 and 4),
  title text,
  body text not null check (char_length(trim(body)) >= 10),
  examples jsonb not null default '[]'::jsonb check (jsonb_typeof(examples) = 'array'),
  misconceptions jsonb not null default '[]'::jsonb check (jsonb_typeof(misconceptions) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (concept_id, audience_level)
);

drop trigger if exists concept_explanations_updated_at on learning.concept_explanations;
create trigger concept_explanations_updated_at
  before update on learning.concept_explanations
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Global reference: skills and assessments
-- ---------------------------------------------------------------------------

create table if not exists learning.concept_skills (
  id uuid primary key default gen_random_uuid(),
  concept_id uuid not null references learning.concepts (id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9]+(?:[.-][a-z0-9]+)+$'),
  statement text not null check (char_length(trim(statement)) between 1 and 300),
  max_level smallint not null default 5 check (max_level between 1 and 10),
  level_thresholds jsonb not null default '{}'::jsonb
    check (jsonb_typeof(level_thresholds) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (concept_id, slug)
);

create index if not exists concept_skills_concept_idx on learning.concept_skills (concept_id);

drop trigger if exists concept_skills_updated_at on learning.concept_skills;
create trigger concept_skills_updated_at
  before update on learning.concept_skills
  for each row execute function public.set_updated_at();

create table if not exists learning.assessments (
  id uuid primary key default gen_random_uuid(),
  concept_id uuid not null references learning.concepts (id) on delete cascade,
  skill_id uuid references learning.concept_skills (id) on delete set null,
  org_id uuid references public.organizations (id) on delete cascade,
  source_app text not null check (source_app in ('mindframe', 'lucent', 'lifeos')),
  kind text not null check (
    kind in ('self_check', 'probe', 'rebuild', 'explain_back', 'transfer')
  ),
  title text not null check (char_length(trim(title)) between 1 and 200),
  payload jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object'),
  verification jsonb not null default '{}'::jsonb
    check (jsonb_typeof(verification) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists assessments_concept_idx on learning.assessments (concept_id, org_id);
create index if not exists assessments_skill_idx on learning.assessments (skill_id);

drop trigger if exists assessments_updated_at on learning.assessments;
create trigger assessments_updated_at
  before update on learning.assessments
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Org-scoped curriculum
-- ---------------------------------------------------------------------------

create table if not exists learning.learning_paths (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9]+(?:[.-][a-z0-9]+)+$'),
  title text not null check (char_length(trim(title)) between 1 and 200),
  outcome text not null check (char_length(trim(outcome)) >= 10),
  audience_min smallint not null default 0 check (audience_min between 0 and 4),
  source_app text not null check (source_app in ('mindframe', 'lucent', 'lifeos')),
  status text not null default 'draft' check (status in ('draft', 'active', 'archived')),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, slug),
  unique (id, org_id)
);

create index if not exists learning_paths_org_idx on learning.learning_paths (org_id, status);

drop trigger if exists learning_paths_updated_at on learning.learning_paths;
create trigger learning_paths_updated_at
  before update on learning.learning_paths
  for each row execute function public.set_updated_at();

create table if not exists learning.learning_sessions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  path_id uuid not null,
  title text not null check (char_length(trim(title)) between 1 and 200),
  outcome text,
  minutes smallint check (minutes between 1 and 240),
  position integer not null check (position >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, org_id),
  unique (path_id, position),
  foreign key (path_id, org_id)
    references learning.learning_paths (id, org_id) on delete cascade
);

create index if not exists learning_sessions_path_idx on learning.learning_sessions (path_id, position);

drop trigger if exists learning_sessions_updated_at on learning.learning_sessions;
create trigger learning_sessions_updated_at
  before update on learning.learning_sessions
  for each row execute function public.set_updated_at();

create table if not exists learning.learning_path_items (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  path_id uuid not null,
  session_id uuid,
  concept_id uuid not null references learning.concepts (id) on delete cascade,
  skill_id uuid references learning.concept_skills (id) on delete set null,
  position integer not null check (position >= 0),
  treatment text not null check (treatment in ('teach', 'assume', 'deep_dive', 'mention')),
  note text,
  created_at timestamptz not null default now(),
  foreign key (path_id, org_id)
    references learning.learning_paths (id, org_id) on delete cascade,
  foreign key (session_id, org_id)
    references learning.learning_sessions (id, org_id) on delete cascade
);

create index if not exists learning_path_items_path_idx
  on learning.learning_path_items (path_id, position);
create index if not exists learning_path_items_concept_idx
  on learning.learning_path_items (concept_id);

-- Links from arbitrary lesson/article content to a concept. This is how a course
-- can say "assume X" or "deep dive into X" without re-teaching it.
create table if not exists learning.concept_mentions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  concept_id uuid not null references learning.concepts (id) on delete cascade,
  path_id uuid,
  source_kind text not null check (
    source_kind in ('lesson_block', 'article_paragraph', 'code_line', 'workbook_item', 'session', 'other')
  ),
  source_ref text not null,
  anchor text,
  treatment text not null check (treatment in ('teach', 'assume', 'deep_dive', 'mention')),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (path_id, org_id)
    references learning.learning_paths (id, org_id) on delete cascade
);

create index if not exists concept_mentions_concept_idx
  on learning.concept_mentions (concept_id);
create index if not exists concept_mentions_path_idx
  on learning.concept_mentions (path_id);

-- ---------------------------------------------------------------------------
-- Org-scoped learner state
-- ---------------------------------------------------------------------------

create table if not exists learning.assessment_attempts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  assessment_id uuid not null references learning.assessments (id) on delete cascade,
  result text not null check (result in ('passed', 'failed', 'partial')),
  score numeric(5, 2) check (score between 0 and 100),
  evidence jsonb not null default '{}'::jsonb check (jsonb_typeof(evidence) = 'object'),
  created_at timestamptz not null default now(),
  unique (id, org_id)
);

create index if not exists assessment_attempts_user_idx
  on learning.assessment_attempts (org_id, user_id, created_at desc);
create index if not exists assessment_attempts_assessment_idx
  on learning.assessment_attempts (assessment_id);

create table if not exists learning.skill_progress (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  skill_id uuid not null references learning.concept_skills (id) on delete cascade,
  level smallint not null default 0 check (level between 0 and 10),
  confidence text not null default 'low' check (confidence in ('low', 'medium', 'high')),
  updated_at timestamptz not null default now(),
  unique (org_id, user_id, skill_id)
);

create index if not exists skill_progress_user_idx
  on learning.skill_progress (org_id, user_id);

drop trigger if exists skill_progress_updated_at on learning.skill_progress;
create trigger skill_progress_updated_at
  before update on learning.skill_progress
  for each row execute function public.set_updated_at();

create table if not exists learning.learning_evidence (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  concept_id uuid references learning.concepts (id) on delete set null,
  skill_id uuid references learning.concept_skills (id) on delete set null,
  attempt_id uuid,
  type text not null check (
    type in ('probe', 'rebuild', 'explain_back', 'self_check', 'transfer', 'project', 'reflection')
  ),
  description text not null check (char_length(trim(description)) >= 1),
  artifact_url text,
  created_at timestamptz not null default now(),
  foreign key (attempt_id, org_id)
    references learning.assessment_attempts (id, org_id) on delete set null (attempt_id)
);

create index if not exists learning_evidence_user_idx
  on learning.learning_evidence (org_id, user_id, created_at desc);

-- Prevent an attempt in one organization from pointing at another
-- organization's private assessment. RLS hides the foreign assessment, so the
-- lookup returns no row and the insert is rejected.
create or replace function learning.validate_attempt_scope()
returns trigger
language plpgsql
set search_path = learning, public
as $$
declare
  assessment_org uuid;
begin
  select org_id into assessment_org
  from learning.assessments
  where id = new.assessment_id;

  if not found then
    raise exception 'assessment not found or not visible';
  end if;

  if assessment_org is not null and assessment_org <> new.org_id then
    raise exception 'assessment belongs to another organization';
  end if;

  return new;
end;
$$;

revoke execute on function learning.validate_attempt_scope() from public, anon;
grant execute on function learning.validate_attempt_scope() to authenticated, service_role;

drop trigger if exists assessment_attempts_scope on learning.assessment_attempts;
create trigger assessment_attempts_scope
  before insert or update of assessment_id, org_id on learning.assessment_attempts
  for each row execute function learning.validate_attempt_scope();

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

grant all on all tables in schema learning to service_role;

grant select on
  learning.concepts,
  learning.concept_aliases,
  learning.concept_edges,
  learning.concept_sources,
  learning.concept_expositions,
  learning.concept_explanations,
  learning.concept_skills,
  learning.assessments
to authenticated;

grant select, insert, update, delete on
  learning.concept_expositions,
  learning.assessments,
  learning.learning_paths,
  learning.learning_sessions,
  learning.learning_path_items,
  learning.concept_mentions,
  learning.assessment_attempts,
  learning.skill_progress,
  learning.learning_evidence
to authenticated;

-- Org-scoped rows use the same table privileges as the lists above. Global rows
-- (org_id is null) can only be written by service_role, which bypasses RLS.

-- ---------------------------------------------------------------------------
-- RLS: global reference
-- ---------------------------------------------------------------------------

alter table learning.concepts enable row level security;
alter table learning.concept_aliases enable row level security;
alter table learning.concept_edges enable row level security;
alter table learning.concept_sources enable row level security;
alter table learning.concept_expositions enable row level security;
alter table learning.concept_explanations enable row level security;
alter table learning.concept_skills enable row level security;
alter table learning.assessments enable row level security;

drop policy if exists concepts_read on learning.concepts;
create policy concepts_read on learning.concepts
  for select to authenticated using (true);

drop policy if exists concept_aliases_read on learning.concept_aliases;
create policy concept_aliases_read on learning.concept_aliases
  for select to authenticated using (true);

drop policy if exists concept_edges_read on learning.concept_edges;
create policy concept_edges_read on learning.concept_edges
  for select to authenticated using (true);

drop policy if exists concept_sources_read on learning.concept_sources;
create policy concept_sources_read on learning.concept_sources
  for select to authenticated using (true);

drop policy if exists concept_expositions_read on learning.concept_expositions;
create policy concept_expositions_read on learning.concept_expositions
  for select to authenticated
  using (org_id is null or public.is_org_member(org_id));

drop policy if exists concept_expositions_write on learning.concept_expositions;
create policy concept_expositions_write on learning.concept_expositions
  for all to authenticated
  using (
    org_id is not null
    and public.has_org_role(org_id, array['owner', 'admin', 'member'])
  )
  with check (
    org_id is not null
    and public.has_org_role(org_id, array['owner', 'admin', 'member'])
  );

drop policy if exists concept_explanations_read on learning.concept_explanations;
create policy concept_explanations_read on learning.concept_explanations
  for select to authenticated using (true);

drop policy if exists concept_skills_read on learning.concept_skills;
create policy concept_skills_read on learning.concept_skills
  for select to authenticated using (true);

drop policy if exists assessments_read on learning.assessments;
create policy assessments_read on learning.assessments
  for select to authenticated
  using (org_id is null or public.is_org_member(org_id));

drop policy if exists assessments_write on learning.assessments;
create policy assessments_write on learning.assessments
  for all to authenticated
  using (
    org_id is not null
    and public.has_org_role(org_id, array['owner', 'admin', 'member'])
  )
  with check (
    org_id is not null
    and public.has_org_role(org_id, array['owner', 'admin', 'member'])
  );

-- ---------------------------------------------------------------------------
-- RLS: org-scoped curriculum
-- ---------------------------------------------------------------------------

alter table learning.learning_paths enable row level security;
alter table learning.learning_sessions enable row level security;
alter table learning.learning_path_items enable row level security;
alter table learning.concept_mentions enable row level security;

drop policy if exists learning_paths_read on learning.learning_paths;
create policy learning_paths_read on learning.learning_paths
  for select to authenticated using (public.is_org_member(org_id));

drop policy if exists learning_paths_write on learning.learning_paths;
create policy learning_paths_write on learning.learning_paths
  for all to authenticated
  using (public.has_org_role(org_id, array['owner', 'admin', 'member']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'member']));

drop policy if exists learning_sessions_read on learning.learning_sessions;
create policy learning_sessions_read on learning.learning_sessions
  for select to authenticated using (public.is_org_member(org_id));

drop policy if exists learning_sessions_write on learning.learning_sessions;
create policy learning_sessions_write on learning.learning_sessions
  for all to authenticated
  using (public.has_org_role(org_id, array['owner', 'admin', 'member']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'member']));

drop policy if exists learning_path_items_read on learning.learning_path_items;
create policy learning_path_items_read on learning.learning_path_items
  for select to authenticated using (public.is_org_member(org_id));

drop policy if exists learning_path_items_write on learning.learning_path_items;
create policy learning_path_items_write on learning.learning_path_items
  for all to authenticated
  using (public.has_org_role(org_id, array['owner', 'admin', 'member']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'member']));

drop policy if exists concept_mentions_read on learning.concept_mentions;
create policy concept_mentions_read on learning.concept_mentions
  for select to authenticated using (public.is_org_member(org_id));

drop policy if exists concept_mentions_write on learning.concept_mentions;
create policy concept_mentions_write on learning.concept_mentions
  for all to authenticated
  using (public.has_org_role(org_id, array['owner', 'admin', 'member']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'member']));

-- ---------------------------------------------------------------------------
-- RLS: learner state
-- ---------------------------------------------------------------------------

alter table learning.assessment_attempts enable row level security;
alter table learning.skill_progress enable row level security;
alter table learning.learning_evidence enable row level security;

drop policy if exists assessment_attempts_read on learning.assessment_attempts;
create policy assessment_attempts_read on learning.assessment_attempts
  for select to authenticated
  using (
    public.is_org_member(org_id)
    and (
      user_id = auth.uid()
      or public.has_org_role(org_id, array['owner', 'admin'])
    )
  );

drop policy if exists assessment_attempts_write on learning.assessment_attempts;
create policy assessment_attempts_write on learning.assessment_attempts
  for all to authenticated
  using (
    public.has_org_role(org_id, array['owner', 'admin', 'member'])
    and user_id = auth.uid()
  )
  with check (
    public.has_org_role(org_id, array['owner', 'admin', 'member'])
    and user_id = auth.uid()
  );

drop policy if exists skill_progress_read on learning.skill_progress;
create policy skill_progress_read on learning.skill_progress
  for select to authenticated
  using (
    public.is_org_member(org_id)
    and (
      user_id = auth.uid()
      or public.has_org_role(org_id, array['owner', 'admin'])
    )
  );

drop policy if exists skill_progress_write on learning.skill_progress;
create policy skill_progress_write on learning.skill_progress
  for all to authenticated
  using (
    public.has_org_role(org_id, array['owner', 'admin', 'member'])
    and user_id = auth.uid()
  )
  with check (
    public.has_org_role(org_id, array['owner', 'admin', 'member'])
    and user_id = auth.uid()
  );

drop policy if exists learning_evidence_read on learning.learning_evidence;
create policy learning_evidence_read on learning.learning_evidence
  for select to authenticated
  using (
    public.is_org_member(org_id)
    and (
      user_id = auth.uid()
      or public.has_org_role(org_id, array['owner', 'admin'])
    )
  );

drop policy if exists learning_evidence_write on learning.learning_evidence;
create policy learning_evidence_write on learning.learning_evidence
  for all to authenticated
  using (
    public.has_org_role(org_id, array['owner', 'admin', 'member'])
    and user_id = auth.uid()
  )
  with check (
    public.has_org_role(org_id, array['owner', 'admin', 'member'])
    and user_id = auth.uid()
  );

-- Reminder for hosted projects: add "learning" to Project Settings → API →
-- Exposed schemas. Locally it is already added in supabase/config.toml.
