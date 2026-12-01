-- Personal notes for an opportunity, separate from application notes.
alter table workos.opportunities
  add column if not exists notes text;

notify pgrst, 'reload schema';
