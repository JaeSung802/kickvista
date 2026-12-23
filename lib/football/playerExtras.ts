/**
 * Player page extras: recent matches, transfers and trophies, built from raw API-Football answers.
 * Pure functions (no fetching) so the page decides what a failed request hides.
 */
import type { FixturePlayerStats } from "./types";
import { NEAR_DUPLICATE_DAYS } from "./transfers";

type Side = { id?: number; name?: string; logo?: string };
type RawFixture = {
  fixture?: { id?: number; date?: string; status?: { short?: string } };
  league?: { id?: number; name?: string; logo?: string };
  teams?: { home?: Side; away?: Side };
  goals?: { home?: number | null; away?: number | null };
};

export const FINISHED_SHORT = new Set(["FT", "AET", "PEN"]);

export interface RecentMatch {
  fixtureId: number;
  date: string;
  leagueId: number;
  leagueName: string;
  leagueLogo?: string;
  isHome: boolean;
  opponent: Side;
  teamScore: number | null;
  opponentScore: number | null;
  result: "W" | "D" | "L" | null;
  /** played = on the pitch; bench = in the squad, unused; out = not in the squad; unknown = no player data */
  state: "played" | "bench" | "out" | "unknown";
  minutes: number;
  rating: number | null;
  goals: number;
  assists: number;
}

/** The team's finished fixtures, newest first, with the player's line from each match's player list. */
export function recentMatches(
  rawFixtures: unknown[],
  teamId: number,
  playerId: number,
  playersByFixture: Map<number, FixturePlayerStats[]>,
): RecentMatch[] {
  const rows: RecentMatch[] = [];
  for (const f of rawFixtures as RawFixture[]) {
    const id = f.fixture?.id;
    if (!id || !FINISHED_SHORT.has(f.fixture?.status?.short ?? "")) continue;
    const isHome = f.teams?.home?.id === teamId;
    const opponent = (isHome ? f.teams?.away : f.teams?.home) ?? {};
    const ts = (isHome ? f.goals?.home : f.goals?.away) ?? null;
    const os = (isHome ? f.goals?.away : f.goals?.home) ?? null;
    const list = playersByFixture.get(id) ?? [];
    const me = list.find((p) => p.playerId === playerId);
    const state: RecentMatch["state"] = list.length === 0 ? "unknown" : !me ? "out" : me.minutesPlayed > 0 ? "played" : "bench";
    rows.push({
      fixtureId: id,
      date: f.fixture?.date ?? "",
      leagueId: f.league?.id ?? 0,
      leagueName: f.league?.name ?? "",
      leagueLogo: f.league?.logo,
      isHome,
      opponent,
      teamScore: ts,
      opponentScore: os,
      result: ts === null || os === null ? null : ts > os ? "W" : ts < os ? "L" : "D",
      state,
      minutes: state === "played" ? me!.minutesPlayed : 0,
      rating: state === "played" ? me!.rating : null,
      goals: state === "played" ? me!.goals : 0,
      assists: state === "played" ? me!.assists : 0,
    });
  }
  return rows.sort((a, b) => b.date.localeCompare(a.date));
}

export interface TransferRow {
  date: string;
  type: string;
  from: Side;
  to: Side;
}

/** Transfers newest first; the same move listed twice (same clubs, dates up to NEAR_DUPLICATE_DAYS apart) is kept once. */
export function transferRows(raw: unknown[]): TransferRow[] {
  const entry = raw[0] as { transfers?: { date?: string; type?: string; teams?: { in?: Side; out?: Side } }[] } | undefined;
  const rows: TransferRow[] = [];
  for (const t of entry?.transfers ?? []) {
    if (!t.date || !t.teams?.in?.name) continue;
    rows.push({ date: t.date, type: t.type ?? "", from: t.teams.out ?? {}, to: t.teams.in });
  }
  rows.sort((a, b) => b.date.localeCompare(a.date));
  const day = (d: string) => Date.parse(d + "T00:00:00Z") / 86_400_000;
  return rows.filter((r, i) => !rows.slice(0, i).some((k) =>
    k.from.id === r.from.id && k.to.id === r.to.id && Math.abs(day(k.date) - day(r.date)) <= NEAR_DUPLICATE_DAYS));
}

export interface TrophyGroup {
  league: string;
  country: string;
  seasons: string[];
}

/**
 * Titles won, one group per competition, most titles first; seasons newest first.
 * The API also lists each competition once more without a season: those copies are dropped,
 * otherwise every count doubles.
 */
export function trophyGroups(raw: unknown[]): TrophyGroup[] {
  const groups = new Map<string, TrophyGroup>();
  for (const t of raw as { league?: string; country?: string; season?: string | null; place?: string }[]) {
    if (t.place !== "Winner" || !t.season || !t.league) continue;
    const key = `${t.league}|${t.country ?? ""}`;
    const g = groups.get(key) ?? { league: t.league, country: t.country ?? "", seasons: [] };
    if (!g.seasons.includes(t.season)) g.seasons.push(t.season);
    groups.set(key, g);
  }
  return [...groups.values()]
    .map((g) => ({ ...g, seasons: g.seasons.sort((a, b) => b.localeCompare(a)) }))
    .sort((a, b) => b.seasons.length - a.seasons.length || b.seasons[0].localeCompare(a.seasons[0]));
}
