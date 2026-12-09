-- ═══════════════════════════════════════════════════════════════════
-- KickVista: AI Match Analyses
-- Run in Supabase SQL editor AFTER schema.sql. Safe to re-run.
--
-- Public: read only. Writes happen only from the server with the
-- service role key (lib/analysis/db.ts saveAnalysis), which bypasses RLS.
-- ═══════════════════════════════════════════════════════════════════

create table if not exists public.match_analyses (
  id           uuid        primary key default gen_random_uuid(),
  fixture_id   integer     not null,
  type         text        not null check (type in ('preview', 'recap')),
  locale       text        not null check (locale in ('en', 'ko')),
  slug         text        not null,
  title        text        not null,
  summary      text        not null,
  insight      text        not null,
  prediction   jsonb,
  key_factors  jsonb       not null default '[]',
  tips         jsonb       not null default '[]',
  league_id    integer,
  league_slug  text,
  home_team    text,
  away_team    text,
  match_date   timestamptz,
  ai_model     text        not null,
  generated_at timestamptz not null default now(),

  unique (fixture_id, type, locale)
);

create index if not exists match_analyses_slug_idx
  on public.match_analyses (slug);
create index if not exists match_analyses_locale_type_idx
  on public.match_analyses (locale, type, generated_at desc);
create index if not exists match_analyses_generated_idx
  on public.match_analyses (generated_at desc);

alter table public.match_analyses enable row level security;

-- An earlier version of this file let anyone insert/update. Remove those.
drop policy if exists "match_analyses: service insert" on public.match_analyses;
drop policy if exists "match_analyses: service upsert" on public.match_analyses;
drop policy if exists "match_analyses: public read"    on public.match_analyses;

create policy "match_analyses: public read"
  on public.match_analyses for select
  to anon, authenticated
  using (true);

-- Supabase grants every API role full table privileges by default; keep read only.
revoke insert, update, delete, truncate on public.match_analyses from anon, authenticated;
grant select on public.match_analyses to anon, authenticated;

-- ─── Verification: every column must be true ───────────────────────
select
  (select relrowsecurity from pg_class where oid = 'public.match_analyses'::regclass) as rls_on,
  not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'match_analyses' and cmd <> 'SELECT'
  ) as no_write_policies,
  has_table_privilege('anon', 'public.match_analyses', 'SELECT') as anon_can_read,
  not has_table_privilege('anon', 'public.match_analyses', 'INSERT, UPDATE, DELETE, TRUNCATE') as anon_cannot_write,
  not has_table_privilege('authenticated', 'public.match_analyses', 'INSERT, UPDATE, DELETE, TRUNCATE') as authenticated_cannot_write;
