/**
 * Football Data Normalizer
 *
 * Transforms raw API responses (api-football.com v3 format) into
 * KickVista domain types defined in ./types.ts
 *
 * Usage: call these functions inside RealFootballProvider after fetching
 */

import type { Fixture, Team, StandingEntry, StandingGroup, FixtureStatus } from "./types";
import type { LeagueSlug } from "./types";
import { TEAM_REGISTRY, getTeamNameKo } from "./teamRegistry";
import { SUPPORTED_LEAGUES } from "./constants";

// Build a lookup map from numeric API team ID → registry entry (built once at module load)
const TEAM_BY_ID = Object.fromEntries(
  Object.values(TEAM_REGISTRY).map((entry) => [entry.id, entry])
) as Record<number, (typeof TEAM_REGISTRY)[string]>;

// Raw API types (api-football.com v3)
interface RawTeam {
  id: number;
  name: string;
  code?: string;
  logo?: string;
  country?: string;
}

interface RawFixture {
  fixture: {
    id: number;
    date: string;
    status: { short: string; elapsed?: number };
    venue?: { name?: string };
    referee?: string | null;
  };
  league: { id: number; name: string; round: string; season?: number };
  teams: { home: RawTeam; away: RawTeam };
  goals: { home: number | null; away: number | null };
  score?: { halftime?: { home: number | null; away: number | null } };
}

interface RawStandingEntry {
  rank: number;
  team: RawTeam;
  points: number;
  goalsDiff: number;
  description?: string;
  all: { played: number; win: number; draw: number; lose: number; goals: { for: number; against: number } };
  form?: string;
  group?: string | null;
}

// Status mapping from API codes to domain FixtureStatus
const STATUS_MAP: Record<string, FixtureStatus> = {
  "NS": "NS", "1H": "1H", "HT": "HT", "2H": "2H",
  "ET": "ET", "P": "P", "FT": "FT", "AET": "AET",
  "PEN": "PEN", "PST": "PST", "CANC": "CANC", "SUSP": "SUSP",
};

// Map API league IDs to domain slugs — derived from SUPPORTED_LEAGUES (single source of truth)
const LEAGUE_ID_TO_SLUG: Record<number, LeagueSlug> = Object.fromEntries(
  SUPPORTED_LEAGUES.map((l) => [l.id, l.slug])
) as Record<number, LeagueSlug>;

export function normalizeTeam(raw: RawTeam): Team {
  const registered = TEAM_BY_ID[raw.id];
  // ID lookup first, name-based lookup as fallback (covers teams not in TEAM_REGISTRY by ID)
  const nameKo = registered?.nameKo ?? getTeamNameKo(raw.name);
  return {
    id: raw.id,
    name: registered?.nameEn ?? raw.name,
    nameKo,
    shortName: raw.code ?? raw.name.slice(0, 3).toUpperCase(),
    flag: registered?.flag ?? "⚽",
    // registry logoOverride takes priority over the API's own CDN URL — used when
    // API-Football's asset for this teamId is a confirmed placeholder (see Yongin FC).
    logo: registered?.logoOverride ?? raw.logo ?? undefined,
    country: raw.country,
  };
}

export function normalizeFixture(raw: RawFixture, fallbackSeason: number): Fixture | null {
  const leagueSlug: LeagueSlug | null = LEAGUE_ID_TO_SLUG[raw.league.id] ?? null;

  const status = STATUS_MAP[raw.fixture.status.short] ?? "NS";

  return {
    id: raw.fixture.id,
    leagueId: raw.league.id,
    leagueName: raw.league.name,
    leagueSlug,
    season: raw.league.season ?? fallbackSeason,
    round: raw.league.round,
    date: raw.fixture.date,
    venue: raw.fixture.venue?.name,
    referee: raw.fixture.referee ?? undefined,
    status,
    minute: raw.fixture.status.elapsed ?? undefined,
    homeTeam: normalizeTeam(raw.teams.home),
    awayTeam: normalizeTeam(raw.teams.away),
    homeScore: raw.goals.home ?? undefined,
    awayScore: raw.goals.away ?? undefined,
    homeScoreHT: raw.score?.halftime?.home ?? undefined,
    awayScoreHT: raw.score?.halftime?.away ?? undefined,
  };
}

export function normalizeStandingEntry(raw: RawStandingEntry): StandingEntry {
  return {
    rank: raw.rank,
    team: normalizeTeam(raw.team),
    points: raw.points,
    played: raw.all.played,
    won: raw.all.win,
    drawn: raw.all.draw,
    lost: raw.all.lose,
    goalsFor: raw.all.goals.for,
    goalsAgainst: raw.all.goals.against,
    goalDifference: raw.goalsDiff,
    form: raw.form ?? undefined,
    description: raw.description ?? undefined,
    group: typeof raw.group === "string" && raw.group.trim() !== "" ? raw.group : null,
  };
}

export function normalizeFixtures(rawList: unknown[], fallbackSeason: number): Fixture[] {
  return (rawList as RawFixture[])
    .map((raw) => normalizeFixture(raw, fallbackSeason))
    .filter((f): f is Fixture => f !== null);
}

export function normalizeStandings(rawList: unknown[]): StandingEntry[] {
  return (rawList as RawStandingEntry[]).map(normalizeStandingEntry);
}

/**
 * Normalizes the API's `league.standings` array-of-arrays into one
 * `StandingGroup` per inner array — outer and inner order preserved, no
 * group dropped, merged or renamed. A non-array input or non-array inner
 * item yields no group for it (never a fabricated empty "Group").
 */
export function normalizeStandingGroups(rawGroups: unknown): StandingGroup[] {
  if (!Array.isArray(rawGroups)) return [];
  return rawGroups
    .filter((rawGroup): rawGroup is unknown[] => Array.isArray(rawGroup))
    .map((rawGroup) => {
      const entries = normalizeStandings(rawGroup);
      const name = entries.find((e) => typeof e.group === "string")?.group ?? null;
      return { name, entries };
    });
}
