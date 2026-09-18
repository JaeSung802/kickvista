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
import { formatRating } from "./player";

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

// ---------------------------------------------------------------------------
// Pitch layout (Phase 4-D2) — pure grid parsing/validation/coordinate math.
// Never estimates a position: every function here either derives a real
// value from `grid` or returns null/false, letting the caller fall back to
// the list UI. No formation string is ever used to invent coordinates —
// `formationMatchesGrid` only checks formation against grid for a conflict,
// it never substitutes for a missing/invalid grid.
// ---------------------------------------------------------------------------

export interface ParsedGrid {
  row: number;
  col: number;
}

/** Parses the API's `"row:col"` grid string (e.g. "2:3"). Returns `null` for
 *  anything that isn't exactly two positive integers separated by a colon —
 *  never guesses a value from a malformed string. */
export function parseGrid(grid: string | null | undefined): ParsedGrid | null {
  if (!grid) return null;
  const match = /^(\d+):(\d+)$/.exec(grid.trim());
  if (!match) return null;
  const row = parseInt(match[1], 10);
  const col = parseInt(match[2], 10);
  if (!Number.isInteger(row) || !Number.isInteger(col) || row < 1 || col < 1) return null;
  return { row, col };
}

/**
 * Validates that a team's 11 starters have a real, internally consistent
 * grid layout: exactly 11 players, every `grid` parses, no two players
 * share the same coordinate, row 1 (goalkeeper) has exactly one player, and
 * every row's columns form a contiguous 1..N permutation (N = players in
 * that row) — this last check is what guarantees the coordinates
 * `computePitchPositions` derives always land inside the pitch (0–100%),
 * so no separate runtime clamp is needed.
 */
export function validateGridLayout(startXI: LineupPlayerSlot[]): boolean {
  if (startXI.length !== 11) return false;

  const parsed = startXI.map((p) => parseGrid(p.grid));
  if (parsed.some((g) => g === null)) return false;
  const grids = parsed as ParsedGrid[];

  const keys = grids.map((g) => `${g.row}:${g.col}`);
  if (new Set(keys).size !== keys.length) return false;

  const byRow = new Map<number, number[]>();
  for (const g of grids) {
    const cols = byRow.get(g.row) ?? [];
    cols.push(g.col);
    byRow.set(g.row, cols);
  }

  if ((byRow.get(1)?.length ?? 0) !== 1) return false; // exactly one goalkeeper

  for (const cols of byRow.values()) {
    const sorted = [...cols].sort((a, b) => a - b);
    for (let i = 0; i < sorted.length; i++) {
      if (sorted[i] !== i + 1) return false;
    }
  }

  return true;
}

/** Parses a `"4-2-3-1"`-style formation string into `[4,2,3,1]`. Returns
 *  `null` for anything that doesn't parse cleanly — treated as "nothing to
 *  compare", never as a conflict. */
function parseFormationRowCounts(formation: string | null): number[] | null {
  if (!formation) return null;
  const parts = formation.split("-").map((s) => parseInt(s.trim(), 10));
  if (parts.length === 0 || parts.some((n) => !Number.isInteger(n) || n < 1)) return null;
  return parts;
}

/**
 * Checks the `formation` string against the actual grid row distribution —
 * only to detect an outright conflict (e.g. formation says "4-4-2" but the
 * grid's outfield rows don't have 4/4/2 players in order). Returns `true`
 * (no conflict) whenever formation is missing/unparseable — a missing
 * formation is never itself a reason to reject the grid, only a real
 * mismatch is. Never derives coordinates from `formation` — grid is always
 * the sole source of position.
 */
export function formationMatchesGrid(formation: string | null, startXI: LineupPlayerSlot[]): boolean {
  const expected = parseFormationRowCounts(formation);
  if (!expected) return true;

  const grids = startXI.map((p) => parseGrid(p.grid)).filter((g): g is ParsedGrid => g !== null);
  const byRow = new Map<number, number>();
  for (const g of grids) byRow.set(g.row, (byRow.get(g.row) ?? 0) + 1);

  const outfieldRows = [...byRow.keys()].filter((r) => r !== 1).sort((a, b) => a - b);
  if (outfieldRows.length !== expected.length) return false;

  return outfieldRows.every((row, i) => byRow.get(row) === expected[i]);
}

/**
 * Decides whether both sides of a `MatchLineups` result have a real,
 * self-consistent, formation-compatible grid layout worth rendering as a
 * pitch. `false` means the caller must use the list fallback — never a
 * partial/guessed pitch.
 */
export function canRenderPitch(lineups: MatchLineups): boolean {
  if (lineups.status !== "available" || !lineups.home || !lineups.away) return false;
  if (!validateGridLayout(lineups.home.startXI) || !validateGridLayout(lineups.away.startXI)) return false;
  if (!formationMatchesGrid(lineups.home.formation, lineups.home.startXI)) return false;
  if (!formationMatchesGrid(lineups.away.formation, lineups.away.startXI)) return false;
  return true;
}

export interface PitchPosition {
  player: LineupPlayerSlot;
  xPct: number;
  yPct: number;
  /** The player's raw grid row (1 = nearest their own goal). Exposed so
   *  callers can identify "the row nearest this team's own goal line" from
   *  grid data alone — see `isNearOwnGoalRow` — rather than relying only on
   *  the `pos` string (Phase 4-D2.1 §5). */
  row: number;
}

/**
 * Converts a validated `startXI` (see `validateGridLayout` — callers must
 * check that first; this function doesn't re-validate) into percentage
 * coordinates within a single shared pitch (0–100 on both axes). Goalkeeper
 * (row 1) sits nearest its own goal line; higher rows move toward the
 * halfway line. `orientation: "top"` places row 1 near y=10 (near the top
 * edge, expanding toward y=44 at the halfway line) for the away side;
 * `"bottom"` mirrors it (row 1 near y=90, expanding toward y=56) for the
 * home side — this is the "reversed facing" layout, computed purely from
 * row/col numbers, never hardcoded per formation. The 10%/90% margins
 * (widened from an earlier 8%/92% in Phase 4-D2.1) leave clearer safe space
 * near each goal line for the marker + its label without touching the
 * pitch boundary — grid *values* (row/col meaning) are unchanged, only the
 * pixel/percent margin used to render them.
 */
export function computePitchPositions(startXI: LineupPlayerSlot[], orientation: "top" | "bottom"): PitchPosition[] {
  const parsed = startXI.map((p) => ({ player: p, grid: parseGrid(p.grid)! }));
  const rows = parsed.map((p) => p.grid.row);
  const maxRow = Math.max(...rows);
  const minRow = Math.min(...rows);
  const rowSpanDivisor = maxRow - minRow || 1;

  const rowMaxCol = new Map<number, number>();
  for (const p of parsed) rowMaxCol.set(p.grid.row, Math.max(rowMaxCol.get(p.grid.row) ?? 0, p.grid.col));

  const NEAR_GOAL = 10;
  const NEAR_HALFWAY = orientation === "top" ? 44 : 56;

  return parsed.map(({ player, grid }) => {
    const rowSpan = (grid.row - minRow) / rowSpanDivisor;
    const yPct = orientation === "top"
      ? NEAR_GOAL + rowSpan * (NEAR_HALFWAY - NEAR_GOAL)
      : (100 - NEAR_GOAL) - rowSpan * ((100 - NEAR_GOAL) - NEAR_HALFWAY);
    const cols = rowMaxCol.get(grid.row) ?? 1;
    const xPct = ((grid.col - 0.5) / cols) * 100;
    return { player, xPct, yPct, row: grid.row };
  });
}

/** True when `row` is the row nearest this team's own goal line within
 *  `positions` (i.e. the minimum row present) — a grid-based, `pos`-string
 *  independent way to identify "this is the goalkeeper's row" for layout
 *  decisions (Phase 4-D2.1 §5). */
export function isNearOwnGoalRow(positions: PitchPosition[], row: number): boolean {
  if (positions.length === 0) return false;
  return row === Math.min(...positions.map((p) => p.row));
}

/**
 * Decides which side of a marker its name/rating label should render on.
 * Only the side drawn near the pitch's *bottom* edge (orientation
 * "bottom", i.e. the home team) needs its own-goal-row marker (the
 * goalkeeper) flipped to "top" — its default "bottom" placement would
 * otherwise point off the pitch. The away side's default already points
 * toward the center from the top half, so it's never flipped. Field
 * players (not the own-goal row) always keep the "bottom" default,
 * regardless of orientation.
 */
export function pitchLabelPlacement(orientation: "top" | "bottom", isOwnGoalRow: boolean): "top" | "bottom" {
  return orientation === "bottom" && isOwnGoalRow ? "top" : "bottom";
}

// ---------------------------------------------------------------------------
// Pitch player <-> match stats linkage and display helpers (Phase 4-D2)
// ---------------------------------------------------------------------------

/** Finds this player's real match statistics by `teamId + playerId` — never
 *  by name, never falling back to another player/team/competition/season. */
export function findPlayerMatchStats(players: FixturePlayerStats[], teamId: number, playerId: number | null): FixturePlayerStats | null {
  if (playerId === null) return null;
  return players.find((p) => p.teamId === teamId && p.playerId === playerId) ?? null;
}

/** Whether a lineup slot's `playerId` is a real, positive integer worth
 *  linking to `/player/{id}` — never a synthesized/guessed id. */
export function isValidPlayerLinkId(playerId: number | null): playerId is number {
  return typeof playerId === "number" && Number.isInteger(playerId) && playerId > 0;
}

/**
 * Whether a rating badge should be shown at all: a real, finite, positive
 * number. `null`/`undefined`/`NaN`/`Infinity`/`0` are all hidden (this is
 * deliberately stricter than the player-detail page's `formatRating`, which
 * shows a real `0.0` — on the pitch marker a `0` is indistinguishable from
 * "not tracked" and would look like a fabricated grade, so it's hidden
 * here instead). Formatting itself (when shown) reuses `formatRating` from
 * the player-detail feature — same one-decimal policy, not reimplemented.
 */
export function shouldShowRatingBadge(rating: number | null | undefined): rating is number {
  return typeof rating === "number" && Number.isFinite(rating) && rating > 0;
}

export { formatRating };

/**
 * Fixed rating-band background color (Phase 4-D2.2) — purely a function of
 * the numeric value itself, never the player/team/league. Callers must gate
 * on `shouldShowRatingBadge` first (this assumes a valid, displayable,
 * positive rating and doesn't re-check).
 */
export function ratingBadgeColor(rating: number): string {
  if (rating >= 9.0) return "#1D4ED8";
  if (rating >= 8.0) return "#047857";
  if (rating >= 7.0) return "#4D7C0F";
  if (rating >= 6.0) return "#4B5563";
  return "#B91C1C";
}

export interface RatingBadge {
  text: string;
  background: string;
  textColor: "#000000" | "#ffffff";
}

/**
 * Single source of truth for "should a rating badge show, and if so with
 * what text/colors" — used identically by the pitch markers and the
 * substitutes list so the two never diverge (Phase 4-D2.2 §4). Returns
 * `null` for anything `shouldShowRatingBadge` rejects (null/undefined/NaN/
 * Infinity/0/negative) — never fabricates a badge for a missing rating.
 */
export function resolveRatingBadge(rating: number | null | undefined): RatingBadge | null {
  if (!shouldShowRatingBadge(rating)) return null;
  const text = formatRating(rating)!;
  // Bands the *displayed* (rounded to 1dp) value, not the raw one — a badge
  // showing "7.0" always gets the 7.0-8.0 band, even if the raw value was
  // 6.95, so the color a viewer sees never contradicts the number next to
  // it. The raw `rating` itself is never modified — only this local band
  // lookup reads the rounded value.
  const background = ratingBadgeColor(parseFloat(text));
  return { text, background, textColor: contrastTextColor(background) };
}

/** Strips a leading "#" and validates the API's raw color string is a real
 *  3- or 6-digit hex value before use — an invalid/missing value is ignored
 *  (returns `null`), never guessed or defaulted here (the caller applies
 *  the KickVista fallback palette). */
export function normalizeApiColor(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(trimmed) && !/^[0-9a-fA-F]{3}$/.test(trimmed)) return null;
  return `#${trimmed}`;
}

/** Picks black or white text for readable contrast against a given hex
 *  background, using a standard perceptual-luminance approximation — never
 *  a fixed color regardless of background. */
export function contrastTextColor(hexColor: string): "#000000" | "#ffffff" {
  const hex = hexColor.replace("#", "");
  const full = hex.length === 3 ? hex.split("").map((c) => c + c).join("") : hex;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? "#000000" : "#ffffff";
}

export interface JerseyPalette {
  primary: string;
  number: string;
  border: string;
}

/**
 * Resolves the jersey colors for one player/goalkeeper slot (Phase 4-D2.2
 * §5): a validated API `primary` wins first, then `fallbackPrimary` (the
 * existing home-green/away-blue/GK-amber constants — never a per-team/
 * per-league hardcode). `number`/`border` each independently prefer a
 * validated API value, and fall back to `contrastTextColor(primary)` when
 * absent or invalid — the same verified contrast helper already used
 * elsewhere, so a white/very light primary still gets a dark, visible
 * border and number rather than blending into the pitch or another light
 * color. Every color here has already passed `normalizeApiColor` or is one
 * of the two known-safe constants — nothing unvalidated reaches the caller.
 */
export function resolveJerseyPalette(colors: TeamColorSet | null | undefined, fallbackPrimary: string): JerseyPalette {
  const primary = normalizeApiColor(colors?.primary) ?? fallbackPrimary;
  const number = normalizeApiColor(colors?.number) ?? contrastTextColor(primary);
  const border = normalizeApiColor(colors?.border) ?? contrastTextColor(primary);
  return { primary, number, border };
}

// ---------------------------------------------------------------------------
// Jersey color-conflict resolution (Phase 4-D2.3)
//
// Root cause confirmed against the real EPL sample (fixture 1557402, Phase
// 4-D0): Leeds' own `player.primary` ("fdf9f9") and Newcastle's own
// `player.primary` ("ffffff") are genuinely almost identical off-whites at
// the API level — not a bug in this codebase, the API really does report
// two near-white kits for this fixture. Separately, Leeds' own `border`
// ("fdf9f9") is IDENTICAL to its own `primary` — a validly-formatted hex
// that is nonetheless useless as a visual distinguisher, and the previous
// `resolveJerseyPalette` had no way to detect that (it only validates hex
// *format*, correctly, since format is all a "raw palette" resolver should
// judge). This section adds a second, independent pass that judges
// *visual usefulness*, only when needed, without ever touching `primary`.
// ---------------------------------------------------------------------------

/** Euclidean RGB distance between two already-normalized ("#rrggbb" or
 *  "#rgb") hex colors — a decision, not a luminance/contrast-ratio measure,
 *  so two colors of equal luminance but different hue (e.g. a red and a
 *  blue of similar brightness) are correctly NOT judged close, unlike a
 *  luminance-only comparison would. */
function hexColorDistance(hexA: string, hexB: string): number {
  const toRgb = (hex: string): [number, number, number] => {
    const clean = hex.replace("#", "");
    const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
    return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16)];
  };
  const [r1, g1, b1] = toRgb(hexA);
  const [r2, g2, b2] = toRgb(hexB);
  return Math.sqrt((r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2);
}

/**
 * Below this Euclidean RGB distance, two colors are treated as
 * "practically the same" for jersey identification purposes. Chosen from
 * the confirmed real sample: Leeds "#fdf9f9" vs Newcastle "#ffffff" measure
 * ~8.7 (must be caught), while genuinely distinct kit colors measure much
 * higher (blue vs mint ~224, red vs blue ~361 — both confirmed via the same
 * distance function before picking this constant). 40 sits with a wide
 * safety margin above the confirmed-similar case and a wide margin below
 * the confirmed-distinct cases, so it only fires for genuine white/off-white
 * or close-gray clashes, never for two merely-similar-brightness hues.
 */
export const JERSEY_COLOR_SIMILARITY_THRESHOLD = 40;

/**
 * A color must differ from its own jersey's `primary` by at least this much
 * to be considered a *usable* accent candidate (as opposed to merely a
 * validly-formatted hex that happens to equal or nearly equal primary, like
 * Leeds' own border). Set comfortably above the similarity threshold so a
 * "barely different" value never gets accepted as a real accent.
 */
export const JERSEY_ACCENT_CONTRAST_THRESHOLD = 80;

/** Fixed, orientation-based (never team/league-hardcoded) fallback accents
 *  — used only when neither team has a usable real-API accent candidate, or
 *  when both candidates would still be too similar to each other. These are
 *  identification-line colors only, never presented as the jersey's own
 *  primary/body color. */
export const HOME_IDENTIFY_FALLBACK_ACCENT = "#111827";
export const AWAY_IDENTIFY_FALLBACK_ACCENT = "#2563EB";

/** True when two normalized hex colors are close enough to be visually
 *  indistinguishable at jersey-marker scale (see
 *  `JERSEY_COLOR_SIMILARITY_THRESHOLD`'s doc comment for the exact
 *  reasoning behind the threshold). */
export function areColorsVisuallySimilar(hexA: string, hexB: string): boolean {
  return hexColorDistance(hexA, hexB) < JERSEY_COLOR_SIMILARITY_THRESHOLD;
}

/** True when two teams' resolved palettes have a `primary` too close to
 *  reliably tell apart — call this separately for outfield and goalkeeper
 *  palettes (Phase 4-D2.3 §4); a field-player clash and a goalkeeper clash
 *  are independent events. */
export function areJerseyPalettesVisuallySimilar(a: JerseyPalette, b: JerseyPalette): boolean {
  return areColorsVisuallySimilar(a.primary, b.primary);
}

function usableAccentCandidate(palette: JerseyPalette): string | null {
  if (hexColorDistance(palette.border, palette.primary) >= JERSEY_ACCENT_CONTRAST_THRESHOLD) return palette.border;
  if (hexColorDistance(palette.number, palette.primary) >= JERSEY_ACCENT_CONTRAST_THRESHOLD) return palette.number;
  return null;
}

export interface JerseyStroke {
  color: string;
  width: number;
}

/**
 * Decides the jersey outline stroke color/weight for one home/away pair of
 * palettes (Phase 4-D2.3 §5-6). `primary` is never touched by this function
 * or its caller — only the stroke used to outline the jersey shape.
 *
 * When the two primaries aren't visually similar, both sides simply keep
 * their normal, thin, API-`border`-colored outline (unchanged from Phase
 * 4-D2.2). When they ARE similar, each side's own `border` is tried first
 * (only if it contrasts enough against that side's OWN primary — this is
 * exactly the check that catches Leeds' border-equals-primary case), then
 * its own `number`; if both sides land on a usable, mutually-distinguishable
 * real API color this way, both keep their real color (just drawn bolder).
 * Only when a side has no usable candidate, or the two candidates would
 * still be too close to each other, do both sides fall back to the fixed
 * home/away identify accents — always as a matched pair, never one real
 * accent paired with one synthetic one.
 */
export function resolveJerseyStrokes(home: JerseyPalette, away: JerseyPalette): { home: JerseyStroke; away: JerseyStroke } {
  const NORMAL_WIDTH = 1.2;
  const BOLD_WIDTH = 3;

  if (!areJerseyPalettesVisuallySimilar(home, away)) {
    return {
      home: { color: home.border, width: NORMAL_WIDTH },
      away: { color: away.border, width: NORMAL_WIDTH },
    };
  }

  const homeCandidate = usableAccentCandidate(home);
  const awayCandidate = usableAccentCandidate(away);

  if (homeCandidate && awayCandidate && !areColorsVisuallySimilar(homeCandidate, awayCandidate)) {
    return {
      home: { color: homeCandidate, width: BOLD_WIDTH },
      away: { color: awayCandidate, width: BOLD_WIDTH },
    };
  }

  return {
    home: { color: HOME_IDENTIFY_FALLBACK_ACCENT, width: BOLD_WIDTH },
    away: { color: AWAY_IDENTIFY_FALLBACK_ACCENT, width: BOLD_WIDTH },
  };
}

/** A `JerseyPalette` plus the final resolved outline stroke — `border` here
 *  is the STROKE color actually drawn (either the original API border at
 *  normal width, or a conflict-resolved accent at bold width; see
 *  `resolveJerseyStrokes`), never the jersey body fill, which stays
 *  `primary` unchanged throughout. */
export interface JerseyRenderPalette extends JerseyPalette {
  strokeWidth: number;
}

/** Applies one resolved `JerseyStroke` on top of a `JerseyPalette`, without
 *  ever touching `primary` or `number` — only `border` (the stroke color)
 *  and the added `strokeWidth` change. */
export function applyJerseyStroke(palette: JerseyPalette, stroke: JerseyStroke): JerseyRenderPalette {
  return { ...palette, border: stroke.color, strokeWidth: stroke.width };
}
