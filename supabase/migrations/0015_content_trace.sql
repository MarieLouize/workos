-- Citations and generation trace for Publish content.

alter table public.content_pieces
  add column if not exists fact_ids uuid[] not null default '{}',
  add column if not exists model text,
  add column if not exists prompt_version text,
  add column if not exists angle text;
