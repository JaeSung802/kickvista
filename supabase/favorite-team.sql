-- ═══════════════════════════════════════════════════════════════════
-- KickVista: the one team a member shows next to their nickname
--
-- Apply BEFORE the app version that reads profiles.favorite_team is deployed
-- (community, my page and settings ask for it). The app already running is not
-- affected. Additive; safe to re-run.
--
-- Free and chosen by the member on the settings page: the existing "owner
-- update" policy lets them change only their own row, so there is no RPC. The
-- value is a team slug of lib/football/teamRegistry.ts; the app shows a tag
-- only for teams it knows, and the check keeps anything else (text, links) out.
-- NULL = no tag. Like the nickname it is public.
-- ═══════════════════════════════════════════════════════════════════

begin;

alter table public.profiles add column if not exists favorite_team text;
alter table public.profiles drop constraint if exists profiles_favorite_team_check;
alter table public.profiles add constraint profiles_favorite_team_check
  check (favorite_team ~ '^[a-z0-9][a-z0-9-]{0,59}$');

commit;

-- Check: every column must be true.
select
  exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'favorite_team') as column_ok,
  has_column_privilege('anon', 'public.profiles', 'favorite_team', 'SELECT')
    and has_column_privilege('authenticated', 'public.profiles', 'favorite_team', 'UPDATE') as rights_ok,
  (select relrowsecurity from pg_class where oid = 'public.profiles'::regclass) as rls_ok;

-- ─── Rollback (roll the app back first) ──────────────────────────
--   alter table public.profiles drop column if exists favorite_team;
