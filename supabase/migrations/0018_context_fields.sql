-- Richer career-profile context, publishing defaults, and application defaults.

alter table public.career_profiles
  add column if not exists email text,
  add column if not exists phone text,
  add column if not exists pronouns text,
  add column if not exists links jsonb not null default '{}'::jsonb
    check (jsonb_typeof(links) = 'object'),
  add column if not exists availability text,
  add column if not exists notice_period text,
  add column if not exists salary_min integer
    check (salary_min is null or salary_min >= 0),
  add column if not exists salary_currency text not null default 'USD',
  add column if not exists remote_preference text
    check (remote_preference in ('remote', 'hybrid', 'onsite', 'flexible')),
  add column if not exists summary text,
  add column if not exists base_resume_path text,
  add column if not exists application_defaults jsonb not null default '{}'::jsonb
    check (jsonb_typeof(application_defaults) = 'object'),
  add column if not exists publishing_context jsonb not null default '{}'::jsonb
    check (jsonb_typeof(publishing_context) = 'object');

alter table public.context_facts
  add column if not exists verified_at timestamptz;
