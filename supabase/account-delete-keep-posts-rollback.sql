-- ═══════════════════════════════════════════════════════════════════
-- Rollback of account-delete-keep-posts.sql: author_id goes back to
-- ON DELETE CASCADE, and the readiness function is removed, so the app's
-- "delete my account" action refuses to run ("unavailable").
--
-- NOT NULL is restored only when no post or comment has an empty author.
-- If members were already deleted, their posts and comments keep a NULL
-- author and the columns stay nullable (the check at the end says so).
-- ═══════════════════════════════════════════════════════════════════

begin;

drop function if exists public.kv_account_delete_ready();

alter table public.community_posts    drop constraint if exists community_posts_author_id_fkey;
alter table public.community_comments drop constraint if exists community_comments_author_id_fkey;

alter table public.community_posts
  add constraint community_posts_author_id_fkey
  foreign key (author_id) references public.profiles (id) on delete cascade;
alter table public.community_comments
  add constraint community_comments_author_id_fkey
  foreign key (author_id) references public.profiles (id) on delete cascade;

do $$
begin
  if not exists (select 1 from public.community_posts where author_id is null) then
    alter table public.community_posts alter column author_id set not null;
  end if;
  if not exists (select 1 from public.community_comments where author_id is null) then
    alter table public.community_comments alter column author_id set not null;
  end if;
end $$;

commit;

select table_name, is_nullable
  from information_schema.columns
 where table_schema = 'public' and column_name = 'author_id'
   and table_name in ('community_posts', 'community_comments');
