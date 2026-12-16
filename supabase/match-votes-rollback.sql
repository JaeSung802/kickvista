-- Rollback for match-votes.sql: removes the fan vote table and every vote in it.
drop table if exists public.match_votes;
