-- ═══════════════════════════════════════════════════════════════════
-- KickVista: community report tables + atomic post view counter
--
-- Forward migration. Run in the Supabase SQL editor AFTER schema.sql,
-- community.sql and admin.sql. Safe to re-run: it never drops tables or
-- data — only (re)creates constraints, policies, grants and the function.
-- supabase/reports.sql was never applied in production; this file
-- supersedes it without modifying it.
-- ═══════════════════════════════════════════════════════════════════

begin;

-- ─── 0. Preconditions ────────────────────────────────────────────

do $$
begin
  if to_regprocedure('public.get_my_role()') is null then
    raise exception 'public.get_my_role() is missing — apply supabase/admin.sql first';
  end if;
end
$$;

-- ─── 1. community_post_reports ───────────────────────────────────

create table if not exists public.community_post_reports (
  id           uuid        primary key default gen_random_uuid(),
  reporter_id  uuid        not null
    references public.profiles (id) on delete cascade,
  post_id      uuid        not null
    references public.community_posts (id) on delete cascade,
  reason       text        not null,
  details      text,
  status       text        not null default 'open',
  created_at   timestamptz not null default now(),
  reviewed_at  timestamptz,
  reviewed_by  uuid
    references public.profiles (id) on delete set null,
  constraint community_post_reports_unique unique (reporter_id, post_id)
);

-- ─── 2. community_comment_reports ────────────────────────────────

create table if not exists public.community_comment_reports (
  id           uuid        primary key default gen_random_uuid(),
  reporter_id  uuid        not null
    references public.profiles (id) on delete cascade,
  comment_id   uuid        not null
    references public.community_comments (id) on delete cascade,
  reason       text        not null,
  details      text,
  status       text        not null default 'open',
  created_at   timestamptz not null default now(),
  reviewed_at  timestamptz,
  reviewed_by  uuid
    references public.profiles (id) on delete set null,
  constraint community_comment_reports_unique unique (reporter_id, comment_id)
);

-- ─── 3. CHECK constraints (re-created by name; NOT VALID so a re-run
--        never fails on — or rewrites — rows that already exist) ───

alter table public.community_post_reports
  drop constraint if exists community_post_reports_reason_check,
  drop constraint if exists community_post_reports_status_check,
  drop constraint if exists community_post_reports_details_check;
alter table public.community_post_reports
  add constraint community_post_reports_reason_check
    check (reason in ('spam','harassment','misinformation','hate_speech','illegal','other')) not valid,
  add constraint community_post_reports_status_check
    check (status in ('open','reviewed','dismissed','actioned')) not valid,
  add constraint community_post_reports_details_check
    check (details is null or char_length(details) <= 500) not valid;

alter table public.community_comment_reports
  drop constraint if exists community_comment_reports_reason_check,
  drop constraint if exists community_comment_reports_status_check,
  drop constraint if exists community_comment_reports_details_check;
alter table public.community_comment_reports
  add constraint community_comment_reports_reason_check
    check (reason in ('spam','harassment','misinformation','hate_speech','illegal','other')) not valid,
  add constraint community_comment_reports_status_check
    check (status in ('open','reviewed','dismissed','actioned')) not valid,
  add constraint community_comment_reports_details_check
    check (details is null or char_length(details) <= 500) not valid;

-- ─── 4. Indexes ──────────────────────────────────────────────────

create index if not exists community_post_reports_post_idx
  on public.community_post_reports (post_id);
create index if not exists community_post_reports_status_idx
  on public.community_post_reports (status)
  where status = 'open';
create index if not exists community_post_reports_created_idx
  on public.community_post_reports (created_at desc);

create index if not exists community_comment_reports_comment_idx
  on public.community_comment_reports (comment_id);
create index if not exists community_comment_reports_status_idx
  on public.community_comment_reports (status)
  where status = 'open';
create index if not exists community_comment_reports_created_idx
  on public.community_comment_reports (created_at desc);

-- ─── 5. Table privileges: anon gets nothing ──────────────────────

revoke all on table public.community_post_reports    from public, anon, authenticated;
revoke all on table public.community_comment_reports from public, anon, authenticated;
grant select, insert, update, delete on table public.community_post_reports    to authenticated;
grant select, insert, update, delete on table public.community_comment_reports to authenticated;

-- ─── 6. Row Level Security ───────────────────────────────────────

alter table public.community_post_reports    enable row level security;
alter table public.community_comment_reports enable row level security;

-- Policy names from supabase/reports.sql are dropped too, in case it
-- was ever applied somewhere.
drop policy if exists "community_post_reports: auth insert" on public.community_post_reports;
drop policy if exists "community_post_reports: read"        on public.community_post_reports;
drop policy if exists "community_post_reports: mod update"  on public.community_post_reports;
drop policy if exists "community_post_reports: insert"      on public.community_post_reports;
drop policy if exists "community_post_reports: select"      on public.community_post_reports;
drop policy if exists "community_post_reports: update"      on public.community_post_reports;
drop policy if exists "community_post_reports: delete"      on public.community_post_reports;

-- Insert: own reporter_id only; the post must exist, be visible and not
-- be the reporter's own post. (The subquery also runs under the posts'
-- RLS, so hidden/deleted posts are invisible to regular users anyway.)
create policy "community_post_reports: insert"
  on public.community_post_reports for insert
  to authenticated
  with check (
    reporter_id = auth.uid()
    and status = 'open'
    and reviewed_at is null
    and reviewed_by is null
    and exists (
      select 1 from public.community_posts p
      where p.id = community_post_reports.post_id
        and p.author_id <> auth.uid()
        and p.is_hidden = false
        and p.deleted_at is null
    )
  );

create policy "community_post_reports: select"
  on public.community_post_reports for select
  to authenticated
  using (
    reporter_id = auth.uid()
    or public.get_my_role() in ('admin', 'moderator')
  );

create policy "community_post_reports: update"
  on public.community_post_reports for update
  to authenticated
  using (public.get_my_role() in ('admin', 'moderator'))
  with check (public.get_my_role() in ('admin', 'moderator'));

create policy "community_post_reports: delete"
  on public.community_post_reports for delete
  to authenticated
  using (public.get_my_role() in ('admin', 'moderator'));

drop policy if exists "community_comment_reports: auth insert" on public.community_comment_reports;
drop policy if exists "community_comment_reports: read"        on public.community_comment_reports;
drop policy if exists "community_comment_reports: mod update"  on public.community_comment_reports;
drop policy if exists "community_comment_reports: insert"      on public.community_comment_reports;
drop policy if exists "community_comment_reports: select"      on public.community_comment_reports;
drop policy if exists "community_comment_reports: update"      on public.community_comment_reports;
drop policy if exists "community_comment_reports: delete"      on public.community_comment_reports;

-- Insert: own reporter_id only; the comment must exist, be visible
-- (is_deleted / is_hidden / deleted_at) and not be the reporter's own.
create policy "community_comment_reports: insert"
  on public.community_comment_reports for insert
  to authenticated
  with check (
    reporter_id = auth.uid()
    and status = 'open'
    and reviewed_at is null
    and reviewed_by is null
    and exists (
      select 1 from public.community_comments c
      where c.id = community_comment_reports.comment_id
        and c.author_id <> auth.uid()
        and c.is_deleted = false
        and c.is_hidden = false
        and c.deleted_at is null
    )
  );

create policy "community_comment_reports: select"
  on public.community_comment_reports for select
  to authenticated
  using (
    reporter_id = auth.uid()
    or public.get_my_role() in ('admin', 'moderator')
  );

create policy "community_comment_reports: update"
  on public.community_comment_reports for update
  to authenticated
  using (public.get_my_role() in ('admin', 'moderator'))
  with check (public.get_my_role() in ('admin', 'moderator'));

create policy "community_comment_reports: delete"
  on public.community_comment_reports for delete
  to authenticated
  using (public.get_my_role() in ('admin', 'moderator'));

-- ─── 7. Atomic post view counter ─────────────────────────────────
-- Single-statement increment, so concurrent views are never lost.
-- SECURITY DEFINER lets anon/authenticated bump view_count without any
-- UPDATE privilege on community_posts; callers can only pass a post id,
-- so no other column can be changed. Hidden/deleted/missing posts are a
-- silent no-op.
-- Known limitation: the existing community_posts_set_updated_at trigger
-- also bumps updated_at on every counted view.

create or replace function public.increment_post_view(p_post_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.community_posts
     set view_count = coalesce(view_count, 0) + 1
   where id = p_post_id
     and is_hidden = false
     and deleted_at is null;
$$;

revoke all on function public.increment_post_view(uuid) from public;
grant execute on function public.increment_post_view(uuid) to anon, authenticated;

commit;
