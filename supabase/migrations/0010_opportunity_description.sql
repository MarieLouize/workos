-- Store the normalized listing body so artifact generation does not need to
-- refetch the source or parse raw payloads.

alter table public.opportunities
  add column if not exists description text;
