-- ═══════════════════════════════════════════════════════════════════
-- KickVista — Fan vote (match_votes)
-- Run once in the Supabase SQL editor (after schema.sql). Safe to re-run.
--
-- One pick per (match, user), changeable until kick-off. No points involved.
-- Clients get NO direct access: the table has RLS on and no policies, and
-- anon/authenticated privileges are revoked. Only /api/match-votes (service
-- role, after it checks the session and that the match has not started)
-- reads or writes it.
-- ═══════════════════════════════════════════════════════════════════

create table if not exists public.match_votes (
  match_id   integer     not null,
  user_id    uuid        not null references public.profiles (id) on delete cascade,
  pick       text        not null check (pick in ('HOME', 'DRAW', 'AWAY')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (match_id, user_id)
);

create index if not exists match_votes_match_pick_idx on public.match_votes (match_id, pick);

alter table public.match_votes enable row level security;
revoke all on table public.match_votes from anon, authenticated;
-- Explicit: the project may not auto-grant new tables to the API roles.
grant select, insert, update on table public.match_votes to service_role;

-- ─── Verification (every column should be true) ──────────────────────────────
select
  (select relrowsecurity from pg_class where oid = 'public.match_votes'::regclass)            as rls_on,
  (select count(*) = 0 from pg_policies where schemaname = 'public' and tablename = 'match_votes') as no_policies,
  not has_table_privilege('anon', 'public.match_votes', 'select,insert,update,delete')        as anon_blocked,
  not has_table_privilege('authenticated', 'public.match_votes', 'select,insert,update,delete') as auth_blocked,
  (has_table_privilege('service_role', 'public.match_votes', 'select')
   and has_table_privilege('service_role', 'public.match_votes', 'insert')
   and has_table_privilege('service_role', 'public.match_votes', 'update'))                   as server_ok;
