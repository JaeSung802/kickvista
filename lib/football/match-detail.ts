/**
 * Match-detail canonical types and normalizers (Phase 4-D1).
 *
 * Phase 4-D0/D0.1 investigation confirmed:
 *  - `/fixtures?id=` does NOT embed `events`/`statistics`/`lineups`/`players` —
 *    each is a separate endpoint, confirmed via live API responses.
 *  - `/fixtures/lineups` returns rich per-team data (formation, coach, colors,
 *    startXI, substitutes) with player-level `id`/`number`/`pos`/`grid`.
 *  - `/fixtures/players` returns rich per-player match stats including
 *    `captain`/`substitute`/`rating`, structurally identical across leagues
 *    (EPL and K League 1 samples matched field-for-field).
 *  - Some fixtures (confirmed: K League 2 sample 1510450/1510449) return a
 *    genuinely empty `lineups`/`statistics`/`players` response while
 *    `events` is populated — sections must be tracked independently, never
 *    assumed to succeed or fail together.
 *  - `apiFetch` (real.ts) already collapses every failure mode (network
 *    error, timeout, HTTP error, rate limit, JSON parse failure, API-level
 *    `errors` field) to `{ response: [] }` — indistinguishable from a
 *    genuinely empty response. This module therefore only ever produces
 *    "available" (real content) or "unavailable" (empty for any reason) —
 *    never a separate "empty" state, since that distinction cannot be made
 *    honestly with the current fetch layer. See MatchSectionStatus's own
 *    doc comment.
 */

import type { FixturePlayerStats } from "./types";
import { normaliseEvent, STAT_LABEL_MAP } from "@/lib/match/helpers";
import { LIVE_STATUSES, FINISHED_STATUSES } from "./constants";

// ---------------------------------------------------------------------------
// Fixture-status classification (endpoint-fetch orchestration only — never
// used for display; the app's existing FixtureStatus/LIVE_STATUSES/
// FINISHED_STATUSES stay exactly as they are for that purpose)
// ---------------------------------------------------------------------------

/**
 * Raw API status codes where the match hasn't started (or won't proceed) —
 * only `/fixtures/lineups` is worth checking (a lineup can be announced
 * ahead of kickoff for NS; the others are certainly empty pre-match and
 * fetching them would only waste API calls). Lineups may still legitimately
 * be empty here (not yet announced) — never treated as an error.
 */
export const PRE_MATCH_STATUS_CODES: ReadonlySet<string> = new Set([
  "TBD", "NS", "PST", "CANC", "ABD", "AWD", "WO",
]);

/**
 * Raw API status codes where the match is live or has concluded — all four
 * supplemental endpoints are worth fetching. Built by extending (never
 * duplicating) the existing LIVE_STATUSES/FINISHED_STATUSES constants with
 * the additional raw codes (BT, SUSP, INT, LIVE) that the app's narrower
 * FixtureStatus union doesn't separately track for display, but that the
 * API can still return for an in-progress fixture.
 */
export const SUPPLEMENTAL_FETCH_STATUS_CODES: ReadonlySet<string> = new Set([
  ...LIVE_STATUSES,
  ...FINISHED_STATUSES,
  "BT", "SUSP", "INT", "LIVE",
]);

// ---------------------------------------------------------------------------
// Section status
// ---------------------------------------------------------------------------

/**
 * Per-section data availability. Only "available" and "unavailable" are ever
 * actually produced by normalizeLineups/normalizeEvents/normalizeStatistics/
 * normalizeFixturePlayers below — "empty" is declared for API completeness
 * (a future fetch layer that CAN distinguish "confirmed zero items" from
 * "request failed" could use it) but is never emitted today, because
 * `apiFetch` already collapses both cases to the same `{ response: [] }`
 * shape before this module ever sees the response. Treating that as
 * "unavailable" (rather than guessing "empty") is the safe choice — see the
 * module doc comment.
 */
export type MatchSectionStatus = "available" | "empty" | "unavailable";

// ---------------------------------------------------------------------------
// Lineups
// ---------------------------------------------------------------------------

export interface TeamColorSet {
  primary: string | null;
  number: string | null;
  border: string | null;
}

/** Optional, cosmetic-only. `null` means "not provided by the API for this
 *  fixture" — never inferred from the team's logo or hardcoded per team. */
export interface TeamColors {
  player: TeamColorSet | null;
  goalkeeper: TeamColorSet | null;
}

/** One slot in a starting XI or substitutes list. `grid` is preserved
 *  verbatim (e.g. "2:3") for Phase 4-D2's pitch-coordinate rendering — this
 *  phase does not interpret or render it. `playerId` is `null` only when the
 *  API itself omits it; never synthesized. */
export interface LineupPlayerSlot {
  playerId: number | null;
  name: string;
  number: number | null;
  pos: string | null;
  grid: string | null;
}

export interface LineupTeamSide {
  teamId: number;
  teamName: string;
  teamLogo: string | null;
  formation: string | null;
  coachName: string | null;
  colors: TeamColors | null;
  startXI: LineupPlayerSlot[];
  substitutes: LineupPlayerSlot[];
}

export interface MatchLineups {
  status: MatchSectionStatus;
  home: LineupTeamSide | null;
  away: LineupTeamSide | null;
}

interface RawLineupPlayerEntry {
  player?: {
    id?: number | null;
    name?: string | null;
    number?: number | null;
    pos?: string | null;
    grid?: string | null;
  };
}

interface RawLineupTeamEntry {
  team?: {
    id?: number;
    name?: string;
    logo?: string | null;
    colors?: {
      player?: { primary?: string | null; number?: string | null; border?: string | null };
      goalkeeper?: { primary?: string | null; number?: string | null; border?: string | null };
    } | null;
  };
  coach?: { name?: string | null } | null;
  formation?: string | null;
  startXI?: RawLineupPlayerEntry[];
  substitutes?: RawLineupPlayerEntry[];
}

function normalizeLineupSlot(entry: RawLineupPlayerEntry): LineupPlayerSlot | null {
  const p = entry.player;
  if (!p || typeof p.name !== "string" || p.name.length === 0) return null;
  return {
    playerId: p.id ?? null,
    name: p.name,
    number: p.number ?? null,
    pos: p.pos ?? null,
    grid: p.grid ?? null,
  };
}

function normalizeColors(raw: RawLineupTeamEntry["team"]): TeamColors | null {
  const c = raw?.colors;
  if (!c) return null;
  const toSet = (s?: { primary?: string | null; number?: string | null; border?: string | null }): TeamColorSet | null =>
    s ? { primary: s.primary ?? null, number: s.number ?? null, border: s.border ?? null } : null;
  const player = toSet(c.player ?? undefined);
  const goalkeeper = toSet(c.goalkeeper ?? undefined);
  if (!player && !goalkeeper) return null;
  return { player, goalkeeper };
}

function normalizeLineupTeamSide(entry: RawLineupTeamEntry): LineupTeamSide | null {
  const team = entry.team;
  if (!team || typeof team.id !== "number") return null;
  return {
    teamId: team.id,
    teamName: team.name ?? "",
    teamLogo: team.logo ?? null,
    formation: entry.formation ?? null,
    coachName: entry.coach?.name ?? null,
    colors: normalizeColors(team),
    startXI: (entry.startXI ?? []).map(normalizeLineupSlot).filter((s): s is LineupPlayerSlot => s !== null),
    substitutes: (entry.substitutes ?? []).map(normalizeLineupSlot).filter((s): s is LineupPlayerSlot => s !== null),
  };
}

/**
 * Normalizes a `/fixtures/lineups` response. Requires exactly 2 team entries
 * to be considered "available" (matches the API's own always-both-teams
 * behavior confirmed across 17/18 sampled leagues) — fewer than 2 (0, the
 * confirmed K League 2 case; or a malformed 1) is "unavailable", never
 * partially rendered as if one side were the whole story.
 */
export function normalizeLineups(rawResponse: unknown): MatchLineups {
  const items = Array.isArray(rawResponse) ? (rawResponse as RawLineupTeamEntry[]) : [];
  if (items.length < 2) return { status: "unavailable", home: null, away: null };

  const [a, b] = [normalizeLineupTeamSide(items[0]), normalizeLineupTeamSide(items[1])];
  if (!a || !b) return { status: "unavailable", home: null, away: null };

  return { status: "available", home: a, away: b };
}

/** Re-orders an "unordered pair" lineup result to match home/away using the
 *  already-known home team id — never guesses when the id can't be matched. */
export function orientLineups(lineups: MatchLineups, homeTeamId: number): MatchLineups {
  if (lineups.status !== "available" || !lineups.home || !lineups.away) return lineups;
  if (lineups.home.teamId === homeTeamId) return lineups;
  if (lineups.away.teamId === homeTeamId) return { status: "available", home: lineups.away, away: lineups.home };
  return lineups;
}

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

export interface MatchEventItem {
  minute: number;
  extraMinute: number | null;
  teamId: number;
  teamName: string;
  playerId: number | null;
  playerName: string;
  assistId: number | null;
  assistName: string | null;
  /** Normalized via the existing, already-tested `normaliseEvent` classifier
   *  (e.g. "goal" | "yellow-card" | "red-card" | "substitution" | raw
   *  lowercase fallback) — never re-implemented separately. */
  type: string;
  detail: string | null;
  comments: string | null;
}

export interface MatchEvents {
  status: MatchSectionStatus;
  items: MatchEventItem[];
}

/**
 * Normalizes a `/fixtures/events` response. Reuses `normaliseEvent` (already
 * validated against real API shapes in Phase 4-D0) for the minute/type/
 * player/assist classification, and additionally preserves `detail`,
 * `comments`, `extra` time and both numeric ids — fields `normaliseEvent`'s
 * ticker-focused output doesn't carry, but which the canonical type is
 * required to keep. Never reconstructs lineups/formation from event data.
 */
export function normalizeEvents(rawResponse: unknown, homeTeamId: number): MatchEvents {
  if (!Array.isArray(rawResponse) || rawResponse.length === 0) {
    return { status: "unavailable", items: [] };
  }

  const items: MatchEventItem[] = rawResponse.map((raw) => {
    const ev = (raw ?? {}) as Record<string, unknown>;
    const normalized = normaliseEvent(ev, homeTeamId);
    const timeObj = ev.time as Record<string, unknown> | undefined;
    const teamObj = ev.team as Record<string, unknown> | undefined;
    const playerObj = ev.player as Record<string, unknown> | undefined;
    const assistObj = ev.assist as Record<string, unknown> | undefined;

    return {
      minute: normalized?.minute ?? ((timeObj?.elapsed as number | undefined) ?? 0),
      extraMinute: (timeObj?.extra as number | null | undefined) ?? null,
      teamId: (teamObj?.id as number | undefined) ?? 0,
      teamName: (teamObj?.name as string | undefined) ?? "",
      playerId: (playerObj?.id as number | null | undefined) ?? null,
      playerName: normalized?.player ?? "Unknown",
      assistId: (assistObj?.id as number | null | undefined) ?? null,
      assistName: normalized?.assist ?? null,
      type: normalized?.type ?? String(ev.type ?? "").toLowerCase(),
      detail: (ev.detail as string | null | undefined) ?? null,
      comments: (ev.comments as string | null | undefined) ?? null,
    };
  });

  return { status: "available", items };
}

// ---------------------------------------------------------------------------
// Team statistics
// ---------------------------------------------------------------------------

/** Preserves the API's own label and value exactly — never derives a new
 *  metric (no xG, no recomputed pass accuracy, no possession-based index),
 *  and never coerces a `null` value to `0`. */
export interface TeamStatisticEntry {
  type: string;
  value: number | string | null;
}

export interface MatchTeamStatistics {
  teamId: number;
  teamName: string;
  statistics: TeamStatisticEntry[];
}

export interface MatchStatisticsSection {
  status: MatchSectionStatus;
  home: MatchTeamStatistics | null;
  away: MatchTeamStatistics | null;
}

interface RawStatisticsTeamEntry {
  team?: { id?: number; name?: string };
  statistics?: Array<{ type?: string; value?: number | string | null }>;
}

function normalizeStatsTeamEntry(entry: RawStatisticsTeamEntry): MatchTeamStatistics | null {
  if (!entry.team || typeof entry.team.id !== "number") return null;
  return {
    teamId: entry.team.id,
    teamName: entry.team.name ?? "",
    statistics: (entry.statistics ?? [])
      .filter((s): s is { type: string; value: number | string | null } => typeof s.type === "string")
      .map((s) => ({ type: s.type, value: s.value ?? null })),
  };
}

/** Normalizes a `/fixtures/statistics` response. Requires exactly 2 team
 *  entries to be "available" — same reasoning as normalizeLineups. */
export function normalizeStatistics(rawResponse: unknown): MatchStatisticsSection {
  const items = Array.isArray(rawResponse) ? (rawResponse as RawStatisticsTeamEntry[]) : [];
  if (items.length < 2) return { status: "unavailable", home: null, away: null };

  const [a, b] = [normalizeStatsTeamEntry(items[0]), normalizeStatsTeamEntry(items[1])];
  if (!a || !b) return { status: "unavailable", home: null, away: null };

  return { status: "available", home: a, away: b };
}

export function orientStatistics(stats: MatchStatisticsSection, homeTeamId: number): MatchStatisticsSection {
  if (stats.status !== "available" || !stats.home || !stats.away) return stats;
  if (stats.home.teamId === homeTeamId) return stats;
  if (stats.away.teamId === homeTeamId) return { status: "available", home: stats.away, away: stats.home };
  return stats;
}

/** Converts the canonical section into the flat, paired `{label,labelKo,
 *  home,away}` rows the existing MatchStatistics/generateRecap UI already
 *  consumes — reusing the same STAT_LABEL_MAP lookup (and therefore the
 *  same exclusion behavior for untracked types like "passes %"/xG) that
 *  `flattenApiStats` already used for the legacy mock-fallback path, so a
 *  stat type absent from the map is omitted, never derived. Preserves a raw
 *  `null` value as `null` — never coerced to `0`. */
export function statisticsSectionToRows(
  stats: MatchStatisticsSection
): Array<{ label: string; labelKo: string; home: string | number | null; away: string | number | null }> {
  if (stats.status !== "available" || !stats.home || !stats.away) return [];
  const awayStats = stats.away.statistics;

  return stats.home.statistics
    .map((hs) => {
      const meta = STAT_LABEL_MAP[hs.type.toLowerCase()];
      if (!meta) return null;
      const asEntry = awayStats.find((a) => a.type === hs.type);
      return { label: meta.en, labelKo: meta.ko, home: hs.value, away: asEntry?.value ?? null };
    })
    .filter((s): s is NonNullable<typeof s> => s !== null);
}

// ---------------------------------------------------------------------------
// Fixture players (per-player match statistics)
// ---------------------------------------------------------------------------

export interface MatchFixturePlayers {
  status: MatchSectionStatus;
  items: FixturePlayerStats[];
}

interface RawFixturePlayerEntry {
  player?: { id?: number; name?: string; photo?: string | null };
  statistics?: Array<{
    games?: {
      minutes?: number | null; position?: string | null; rating?: string | null;
      captain?: boolean | null; substitute?: boolean | null;
    };
    offsides?: number | null;
    shots?: { total?: number | null; on?: number | null };
    goals?: { total?: number | null; conceded?: number | null; assists?: number | null; saves?: number | null };
    passes?: { total?: number | null; key?: number | null; accuracy?: string | number | null };
    tackles?: { total?: number | null; blocks?: number | null; interceptions?: number | null };
    duels?: { total?: number | null; won?: number | null };
    dribbles?: { attempts?: number | null; success?: number | null };
    fouls?: { drawn?: number | null; committed?: number | null };
    cards?: { yellow?: number | null; red?: number | null };
    penalty?: { won?: number | null; commited?: number | null; scored?: number | null; missed?: number | null; saved?: number | null };
  }>;
}

interface RawFixturePlayersTeamEntry {
  team?: { id?: number; name?: string };
  players?: RawFixturePlayerEntry[];
}

function parseNumericString(v: string | number | null | undefined): number | null {
  if (v === null || v === undefined) return null;
  const n = typeof v === "number" ? v : parseFloat(v);
  return Number.isFinite(n) ? n : null;
}

function normalizeFixturePlayerEntry(teamId: number, teamName: string, entry: RawFixturePlayerEntry): FixturePlayerStats | null {
  const p = entry.player;
  const stats = entry.statistics?.[0];
  if (!p || typeof p.id !== "number" || !stats) return null;

  const games = stats.games;
  const rating = parseNumericString(games?.rating ?? null);

  return {
    playerId: p.id,
    playerName: p.name ?? "",
    playerPhoto: p.photo ?? null,
    teamId,
    teamName,
    position: games?.position ?? "",
    rating,
    minutesPlayed: games?.minutes ?? 0,
    captain: games?.captain ?? false,
    substitute: games?.substitute ?? false,
    goals: stats.goals?.total ?? null,
    assists: stats.goals?.assists ?? null,
    goalsConceded: stats.goals?.conceded ?? null,
    saves: stats.goals?.saves ?? null,
    shotsTotal: stats.shots?.total ?? null,
    shotsOnTarget: stats.shots?.on ?? null,
    passesTotal: stats.passes?.total ?? null,
    passesKey: stats.passes?.key ?? null,
    passAccuracy: parseNumericString(stats.passes?.accuracy ?? null),
    tacklesTotal: stats.tackles?.total ?? null,
    tacklesBlocks: stats.tackles?.blocks ?? null,
    interceptions: stats.tackles?.interceptions ?? null,
    duelsTotal: stats.duels?.total ?? null,
    duelsWon: stats.duels?.won ?? null,
    dribbleAttempts: stats.dribbles?.attempts ?? null,
    dribbleSuccess: stats.dribbles?.success ?? null,
    foulsDrawn: stats.fouls?.drawn ?? null,
    foulsCommitted: stats.fouls?.committed ?? null,
    yellowCard: (stats.cards?.yellow ?? 0) > 0,
    redCard: (stats.cards?.red ?? 0) > 0,
    penaltyWon: stats.penalty?.won ?? null,
    penaltyCommitted: stats.penalty?.commited ?? null,
    penaltyScored: stats.penalty?.scored ?? null,
    penaltyMissed: stats.penalty?.missed ?? null,
    penaltySaved: stats.penalty?.saved ?? null,
  };
}

/** Normalizes a `/fixtures/players` response into a flat list (both teams
 *  combined) — matches the existing, already-proven-useful shape that MOM
 *  selection sorts/filters across team boundaries. An empty response (the
 *  confirmed K League 2 case) is "unavailable", never backfilled from any
 *  other endpoint or season. */
export function normalizeFixturePlayers(rawResponse: unknown): MatchFixturePlayers {
  const teams = Array.isArray(rawResponse) ? (rawResponse as RawFixturePlayersTeamEntry[]) : [];
  if (teams.length === 0) return { status: "unavailable", items: [] };

  const items: FixturePlayerStats[] = [];
  for (const teamEntry of teams) {
    const teamId = teamEntry.team?.id;
    if (typeof teamId !== "number") continue;
    const teamName = teamEntry.team?.name ?? "";
    for (const playerEntry of teamEntry.players ?? []) {
      const normalized = normalizeFixturePlayerEntry(teamId, teamName, playerEntry);
      if (normalized) items.push(normalized);
    }
  }

  return items.length > 0 ? { status: "available", items } : { status: "unavailable", items: [] };
}

// ---------------------------------------------------------------------------
// Man of the Match selection
// ---------------------------------------------------------------------------

/**
 * Selects the Man of the Match from canonical fixture players, preserving
 * the exact pre-existing rule (Phase 4-A/4-D0 baseline): played at least 45
 * minutes AND has a real, positive rating. Never falls back to an arbitrary
 * player when no one qualifies (e.g. the K League 2 events-only case, where
 * `players.status` is "unavailable" and this receives an empty array).
 */
export function selectManOfTheMatch(players: FixturePlayerStats[]): FixturePlayerStats | null {
  const eligible = players.filter((p) => p.rating !== null && p.rating > 0 && p.minutesPlayed >= 45);
  if (eligible.length === 0) return null;

  return [...eligible].sort((a, b) => {
    const ratingDiff = (b.rating ?? 0) - (a.rating ?? 0);
    if (ratingDiff !== 0) return ratingDiff;
    const goalsDiff = (b.goals ?? 0) - (a.goals ?? 0);
    if (goalsDiff !== 0) return goalsDiff;
    return (b.assists ?? 0) - (a.assists ?? 0);
  })[0];
}
