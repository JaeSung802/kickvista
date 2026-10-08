// Core domain types for football data
// These mirror the structure of football-data.org / api-football.com APIs

import type { MatchLineups, MatchEvents, MatchStatisticsSection, MatchFixturePlayers } from "./match-detail";

export type LeagueSlug =
  | "premier-league"
  | "la-liga"
  | "bundesliga"
  | "serie-a"
  | "ligue-1"
  | "champions-league"
  | "europa-league"
  | "eredivisie"
  | "primeira-liga"
  | "saudi-pro-league"
  | "mls"
  | "k-league-1"
  | "k-league-2"
  | "j1-league"
  | "liga-mx"
  | "super-lig"
  | "brasileirao"
  | "scottish-premiership";

export interface League {
  id: number;
  slug: LeagueSlug;
  name: string;
  nameKo: string;
  country: string;
  countryKo: string;
  flag: string;       // emoji flag
  logo: string;       // URL or emoji fallback
  season: number;
  color: string;      // brand accent color hex
  currentRound?: number;
  totalRounds?: number;
}

export interface Team {
  id: number;
  name: string;
  nameKo?: string;
  shortName: string;
  flag: string;       // emoji or badge URL
  logo?: string;      // API logo URL (e.g. https://media.api-sports.io/...)
  venue?: string;
  country?: string;
}

export type FixtureStatus =
  | "NS"    // Not Started
  | "1H"    // First Half
  | "HT"    // Half Time
  | "2H"    // Second Half
  | "ET"    // Extra Time
  | "P"     // Penalty
  | "FT"    // Full Time
  | "AET"   // After Extra Time
  | "PEN"   // After Penalties
  | "PST"   // Postponed
  | "CANC"  // Cancelled
  | "SUSP"; // Suspended

export interface Fixture {
  id: number;
  leagueId: number;
  leagueName?: string;
  leagueSlug: LeagueSlug | null;
  season: number;
  round: string;
  date: string;       // ISO date string
  venue?: string;
  referee?: string;
  status: FixtureStatus;
  minute?: number;
  homeTeam: Team;
  awayTeam: Team;
  homeScore?: number;
  awayScore?: number;
  homeScoreHT?: number;
  awayScoreHT?: number;
  lineupHome?: LineupPlayer[];
  lineupAway?: LineupPlayer[];
}

export interface StandingEntry {
  rank: number;
  team: Team;
  points: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  form?: string;      // e.g. "WWDLW"
  description?: string; // "Champions League", "Relegation"
  /** API `group` string for this entry ("Premier League", "Group A", …);
   *  null when the API sent none. Never synthesized. Optional only because
   *  static mock tables predate it. */
  group?: string | null;
}

/** One table from the API's `league.standings` array-of-arrays. */
export interface StandingGroup {
  /** The group's API name (its first entry's non-empty `group`), or null —
   *  never a made-up "Group A". */
  name: string | null;
  /** Entries in the API's original order. */
  entries: StandingEntry[];
}

export interface Standings {
  leagueId: number;
  /** The supported league's slug for `leagueId`, or null when `leagueId`
   *  isn't a supported league — never a stand-in slug. */
  leagueSlug: LeagueSlug | null;
  season: number;
  /** EVERY group the API returned, in API order (single-table leagues have
   *  exactly one). Flat, first-group-only consumers must go through
   *  `firstGroupStandingsTable()` in `adapters.ts`, never index `[0]` here. */
  groups: StandingGroup[];
  updatedAt: string;  // ISO date string
}

/** A single player in a starting XI or substitute list */
export interface LineupPlayer {
  name: string;
  number?: number;  // jersey number (absent in mock data, present from real API)
  pos?: string;     // "G" | "D" | "M" | "F"  (from API)
}

/**
 * Phase 4-D1: `events`/`statistics`/`lineups`/`players` are now the
 * canonical, per-section types from `./match-detail` (each independently
 * "available" or "unavailable" — see `MatchSectionStatus`). Previously this
 * interface declared `events: MatchEvent[]` / `statistics: MatchStatistic[]`,
 * but nothing in the real provider path ever populated those shapes
 * correctly (Phase 4-D0 confirmed `/fixtures?id=` does not embed events or
 * statistics at all) — those aspirational types are removed rather than
 * kept alongside working ones.
 */
export interface MatchDetail extends Fixture {
  lineups: MatchLineups;
  events: MatchEvents;
  statistics: MatchStatisticsSection;
  players: MatchFixturePlayers;
}

export type SyncResult =
  | { success: true; count: number; updatedAt: string }
  | { success: false; error: string };

// ─── Analysis-enrichment types ────────────────────────────────────────────────

/** Head-to-head record between two teams */
export interface H2HRecord {
  fixtureId:       number;
  status:          string;         // raw API code ("FT" | "NS" | "1H" etc.)
  date:            string;         // ISO datetime
  leagueId:        number;
  leagueName:      string;
  homeTeamId:      number;
  homeTeam:        string;         // kept for ai-analysis.ts buildH2HSummary compat
  homeTeamLogoUrl: string | null;
  awayTeamId:      number;
  awayTeam:        string;         // kept for compat
  awayTeamLogoUrl: string | null;
  homeScore:       number | null;  // null for NS/live — never coerced to 0
  awayScore:       number | null;
  result?:         "home" | "away" | "draw"; // set only when the outcome is decided — see resolveH2HOutcome
  /** API `teams.{home|away}.winner === true` → that team's ID; null when not explicit. */
  winnerTeamId?:   number | null;
  /** Shoot-out score (`score.penalty`); null unless the API sent a number. */
  penaltyHome?:    number | null;
  penaltyAway?:    number | null;
  season?:         number | null;
  round?:          string | null;
}

const H2H_FINISHED = new Set(["FT", "AET", "PEN"]);
const isScore = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/**
 * Single source of truth for an H2H record's outcome (used for both each
 * record's `result` and the H2H summary). Only FT/AET/PEN are decided:
 *   1. explicit API winner (`winnerTeamId`, must be one of the two sides)
 *   2. PEN with both shoot-out scores valid and different
 *   3. full-time score (`goals`, which already includes extra time)
 *   4. level score with no winner → draw
 * Returns null when the outcome can't be determined (never guessed).
 */
export function resolveH2HOutcome(m: H2HRecord): { result: "home" | "away" | "draw"; winnerTeamId: number | null } | null {
  if (!H2H_FINISHED.has(m.status)) return null;
  const w = m.winnerTeamId;
  if (typeof w === "number" && w > 0 && (w === m.homeTeamId || w === m.awayTeamId) && m.homeTeamId !== m.awayTeamId) {
    return { result: w === m.homeTeamId ? "home" : "away", winnerTeamId: w };
  }
  if (m.status === "PEN" && isScore(m.penaltyHome) && isScore(m.penaltyAway) && m.penaltyHome !== m.penaltyAway) {
    return m.penaltyHome > m.penaltyAway
      ? { result: "home", winnerTeamId: m.homeTeamId }
      : { result: "away", winnerTeamId: m.awayTeamId };
  }
  if (isScore(m.homeScore) && isScore(m.awayScore)) {
    if (m.homeScore > m.awayScore) return { result: "home", winnerTeamId: m.homeTeamId };
    if (m.awayScore > m.homeScore) return { result: "away", winnerTeamId: m.awayTeamId };
    return { result: "draw", winnerTeamId: null };
  }
  return null;
}

export interface H2HData {
  team1Id: number;
  team2Id: number;
  matches: H2HRecord[];
  /** Summary over the fetched matches (exact team pair only, FT/AET/PEN only) */
  summary: {
    team1Wins: number;
    team2Wins: number;
    draws: number;
  };
}

/** Aggregated stats for one team in a season (from /teams/statistics) */
export interface TeamStatistics {
  teamId: number;
  leagueId: number;
  season: number;
  /** Last-N form string, e.g. "WWDLW" */
  form: string;
  played: { home: number; away: number; total: number };
  wins: { home: number; away: number; total: number };
  draws: { home: number; away: number; total: number };
  losses: { home: number; away: number; total: number };
  goalsFor: { home: number; away: number; total: number };
  goalsAgainst: { home: number; away: number; total: number };
  cleanSheets: { home: number; away: number; total: number };
  avgGoalsFor: number;
  avgGoalsAgainst: number;
}

/**
 * Per-player stats for a single fixture (from /fixtures/players).
 *
 * Phase 4-D1: extended in place (never renamed — `lib/ai-analysis.ts`,
 * `components/match/MatchRecap.tsx`, and the admin/cron analysis routes all
 * depend on the existing field names) with the fuller field set the real
 * endpoint actually returns (Phase 4-D0 confirmed EPL/K League 1 samples are
 * structurally identical). `goals`/`assists`/`shotsTotal`/`shotsOnTarget`/
 * `duelsWon` widen from `number` to `number | null` to stop silently
 * treating "not provided" the same as "confirmed zero" — existing `> 0`
 * comparisons in MatchRecap.tsx remain safe against `null`.
 */
export interface FixturePlayerStats {
  playerId: number;
  playerName: string;
  playerPhoto: string | null;
  teamId: number;
  teamName: string;
  position: string;
  rating: number | null;
  minutesPlayed: number;
  captain: boolean;
  substitute: boolean;
  goals: number | null;
  assists: number | null;
  goalsConceded: number | null;
  saves: number | null;
  shotsTotal: number | null;
  shotsOnTarget: number | null;
  passesTotal: number | null;
  passesKey: number | null;
  passAccuracy: number | null;
  tacklesTotal: number | null;
  tacklesBlocks: number | null;
  interceptions: number | null;
  duelsTotal: number | null;
  duelsWon: number | null;
  dribbleAttempts: number | null;
  dribbleSuccess: number | null;
  foulsDrawn: number | null;
  foulsCommitted: number | null;
  yellowCard: boolean;
  redCard: boolean;
  penaltyWon: number | null;
  penaltyCommitted: number | null;
  penaltyScored: number | null;
  penaltyMissed: number | null;
  penaltySaved: number | null;
}

export interface Player {
  id: number;
  name: string;
  nameKo?: string;
  position: "GK" | "DEF" | "MID" | "FWD";
  number: number;
  nationality: string;
  height?: string;   // e.g. "185 cm"
  weight?: string;   // e.g. "80 kg"
  age?: number;
  goals?: number;
  assists?: number;
  appearances?: number;
  marketValue?: string; // e.g. "€85M"
}
