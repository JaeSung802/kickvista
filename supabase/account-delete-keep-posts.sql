-- ═══════════════════════════════════════════════════════════════════
-- KickVista: account deletion keeps community posts and comments.
--
-- Before: community_posts.author_id / community_comments.author_id were
-- NOT NULL ... ON DELETE CASCADE, so deleting an account deleted every
-- post and comment it wrote (and the replies of other members under them).
-- After: the columns may be NULL and use ON DELETE SET NULL. A deleted
-- member's posts and comments stay, with no author ("Deleted user").
-- Everything else owned by the profile (likes, attendance, points, shop,
-- votes, predictions, reports filed) still goes by its own CASCADE.
--
-- Also adds public.kv_account_delete_ready(): true only while both foreign
-- keys are SET NULL. The app's "delete my account" action refuses to run
-- unless it returns true, so it can never fall back to the old cascade.
--
-- Run in the Supabase SQL Editor (postgres role). Safe to run again.
-- Rollback: account-delete-keep-posts-rollback.sql
-- ═══════════════════════════════════════════════════════════════════

begin;

-- 1. Drop the existing author_id → profiles foreign keys (whatever their names are).
do $$
declare r record;
begin
  for r in
    select c.conname, c.conrelid::regclass as tbl
      from pg_catalog.pg_constraint c
      join pg_catalog.pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
     where c.contype = 'f'
       and a.attname = 'author_id'
       and c.conrelid in ('public.community_posts'::regclass, 'public.community_comments'::regclass)
  loop
    execute format('alter table %s drop constraint %I', r.tbl, r.conname);
  end loop;
end $$;

-- 2. Author may be empty; deleting the profile empties it.
alter table public.community_posts    alter column author_id drop not null;
alter table public.community_comments alter column author_id drop not null;

alter table public.community_posts
  add constraint community_posts_author_id_fkey
  foreign key (author_id) references public.profiles (id) on delete set null;
alter table public.community_comments
  add constraint community_comments_author_id_fkey
  foreign key (author_id) references public.profiles (id) on delete set null;

-- 3. Readiness check for the app (service role only).
create or replace function public.kv_account_delete_ready()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select count(*) = 2 and coalesce(bool_and(c.confdeltype = 'n'), false)
    from pg_catalog.pg_constraint c
    join pg_catalog.pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
   where c.contype = 'f'
     and a.attname = 'author_id'
     and c.conrelid in ('public.community_posts'::regclass, 'public.community_comments'::regclass);
$$;
revoke all on function public.kv_account_delete_ready() from public, anon, authenticated;
grant execute on function public.kv_account_delete_ready() to service_role;

comment on function public.kv_account_delete_ready() is
  'kickvista:account-delete-keep-posts — true when deleting a profile keeps its posts and comments';

-- 4. Assertions: the transaction rolls back if any of these fail.
do $$
begin
  if not public.kv_account_delete_ready() then
    raise exception 'author_id foreign keys are not exactly one ON DELETE SET NULL each';
  end if;
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and column_name = 'author_id'
                and table_name in ('community_posts', 'community_comments') and is_nullable = 'NO') then
    raise exception 'author_id is still NOT NULL';
  end if;
end $$;

commit;

-- ── Check (read-only). Expected: ready = true, nullable_cols = 2. ──
select public.kv_account_delete_ready() as ready,
       (select count(*) from information_schema.columns
         where table_schema = 'public' and column_name = 'author_id'
           and table_name in ('community_posts', 'community_comments') and is_nullable = 'YES') as nullable_cols;
