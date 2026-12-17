/**
 * Football Data Query Layer
 *
 * High-level query functions intended for use in Next.js Server Components
 * and Route Handlers. Each function delegates to the active provider
 * (mock in dev, real API in production) via the provider singleton.
 *
 * Caching strategy:
 *  - Mock mode: data is already in-memory; no caching needed.
 *  - Real mode: each underlying `fetch` call in RealFootballProvider carries
 *    Next.js ISR directives (`next: { revalidate, tags }`), so responses are
 *    cached at the fetch level automatically by the App Router.
 *
 * Usage in a Server Component:
 *   import { queryTodayFixtures, queryStandings } from "@/lib/football/query";
 *   const fixtures  = await queryTodayFixtures();
 *   const standings = await queryStandings("premier-league");
 */

import type { Fixture, Standings, MatchDetail, LeagueSlug, TopPlayerEntry } from "./types";
import { LEAGUE_BY_SLUG, SUPPORTED_LEAGUES, LIVE_STATUSES } from "./constants";
import { getFootballProvider } from "./provider";
import { FootballApiError } from "./provider/errors";
import { fixtureDateKey } from "./date-helpers";

const LIVE_SET = new Set(LIVE_STATUSES);
const FINISHED_SET = new Set(["FT", "AET", "PEN"]);

// ---------------------------------------------------------------------------
// KST date utility
// ---------------------------------------------------------------------------

/**
 * Returns a YYYY-MM-DD date string in KST (Asia/Seoul, UTC+9).
 *
 * WHY: `new Date().toISOString()` always returns UTC. When the server runs in
 * UTC, calling it at 09:30 KST on March 25 returns "2026-03-24T00:30:00Z" —
 * the API receives yesterday's date and returns yesterday's fixtures.
 *
 * Uses `Intl.DateTimeFormat` with timeZone "Asia/Seoul" instead of manual
 * UTC+9 arithmetic — explicit, readable, and immune to off-by-one errors.
 *
 * @param offsetDays Positive = future days, negative = past days.
 */
function kstDateString(offsetDays = 0): string {
  const d = new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000);
  // formatToParts guarantees YYYY-MM-DD regardless of Node.js locale data.
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const y = parts.find((p) => p.type === "year")!.value;
  const m = parts.find((p) => p.type === "month")!.value;
  const day = parts.find((p) => p.type === "day")!.value;
  return `${y}-${m}-${day}`;
}

// ---------------------------------------------------------------------------
// Fixture queries
// ---------------------------------------------------------------------------

/**
 * Result of the home match query. "Nothing scheduled", "the request failed" and
 * "no data source configured" are different states and must render differently;
 * none of them may be filled in with mock fixtures.
 *
 *   ok          — fixtures from the API (failedLeagues lists leagues that failed,
 *                 so the page can say the list is partial)
 *   empty       — every league answered and none has a fixture in range
 *   error       — every league that had no fixtures failed to load
 *   unavailable — no real data source (API key missing, or mock mode outside tests)
 *
 * retryAfterSec: how long the failed requests stay in their backoff (a retry
 * before that is answered without calling the API again).
 */
export type HomeMatchesResult =
  | { status: "ok"; fixtures: Fixture[]; failedLeagues: LeagueSlug[]; retryAfterSec: number }
  | { status: "empty" }
  | { status: "error"; failedLeagues: LeagueSlug[]; retryAfterSec: number }
  | { status: "unavailable" };

/**
 * Mock fixtures are only allowed when FOOTBALL_MOCK_MODE=true is set on purpose
 * for local tests / QA — never on a Vercel deployment (Preview or Production).
 * A missing API key alone makes getFootballProvider() fall back to mock; the
 * home page treats that as "unavailable" instead of showing invented matches.
 */
function homeMockAllowed(): boolean {
  return process.env.FOOTBALL_MOCK_MODE === "true" && !process.env.VERCEL_ENV;
}

/**
 * Fetch home-page matches for the 4 main leagues (PL, La Liga, Bundesliga, Serie A).
 *
 * Fallback chain per league:
 *   1. Range query: 오늘 + 다음 7일 (timezone Asia/Seoul) — finished/live/upcoming 모두 포함
 *   2. Next 10 upcoming fixtures      — 오늘~7일 범위에 경기가 없을 때 (국제 A매치 기간 등)
 *
 * 과거 종료 경기(fetchFixturesLast)는 홈 일정에 사용하지 않는다.
 * 오늘 날짜의 finished/live/upcoming 경기는 모두 유지된다.
 *
 * Both calls run in strict mode, so a league whose request failed is reported in
 * failedLeagues instead of being counted as "no matches".
 *
 * Returns deduplicated, kickoff-sorted fixtures for the first 3 match days found.
 */
/** False when the home page has no real football data source (see homeMockAllowed). */
export function isHomeFootballDataAvailable(): boolean {
  return !getFootballProvider().isMockMode || homeMockAllowed();
}

/** Where the home's football data comes from — rendered as a page marker for QA. */
export function homeFootballSource(): "api" | "mock" | "none" {
  if (!isHomeFootballDataAvailable()) return "none";
  return getFootballProvider().isMockMode ? "mock" : "api";
}

export async function queryHomeMatches(): Promise<HomeMatchesResult> {
  const provider = getFootballProvider();
  if (!isHomeFootballDataAvailable()) {
    console.error("[queryHomeMatches] no real football data source (API key missing or mock mode not allowed)");
    return { status: "unavailable" };
  }

  const HOME_SLUGS: LeagueSlug[] = ["premier-league", "la-liga", "bundesliga", "serie-a"];

  // Filter out any slug that isn't registered in LEAGUE_BY_SLUG — prevents
  // "Cannot read properties of undefined (reading 'id')" crashes at runtime.
  const leagues = HOME_SLUGS
    .map((s) => LEAGUE_BY_SLUG[s])
    .filter((l): l is (typeof LEAGUE_BY_SLUG)[LeagueSlug] => {
      if (!l) console.error(`[queryHomeMatches] LEAGUE_BY_SLUG lookup failed for a HOME_SLUG`);
      return Boolean(l);
    });

  // KST dates: using toISOString() would return UTC and show yesterday's date
  // in Korean morning hours (UTC+9 is 9 h ahead of UTC).
  const from = kstDateString(0);
  const to   = kstDateString(7);

  // calendar year vs football season: 2026 calendar year → season param 2025 (2025-26)
  console.log(`[queryHomeMatches] KST: ${from}→${to} | calYear=${new Date().getFullYear()} season=${leagues[0]?.season}`);

  let retryAfterMs = 0;
  const noteRetry = (err: unknown) => {
    if (err instanceof FootballApiError && err.retryAfterMs) retryAfterMs = Math.max(retryAfterMs, err.retryAfterMs);
  };

  const perLeague = await Promise.all(
    leagues.map(async (league): Promise<{ slug: LeagueSlug; fixtures: Fixture[]; failed: boolean }> => {
      // 1st: date range (today → +7 days, KST)
      try {
        const primary = await provider.fetchFixturesRange(league.id, from, to, league.season, { strict: true });
        if (primary.length > 0) return { slug: league.slug, fixtures: primary, failed: false };
      } catch (err) {
        console.error(`[matches] league=${league.id} primary failed:`, err);
        noteRetry(err);
      }

      // 2nd: next 10 upcoming
      try {
        const next = await provider.fetchFixturesNext(league.id, league.season, 10, { strict: true });
        return { slug: league.slug, fixtures: next, failed: false };
      } catch (err) {
        console.error(`[matches] league=${league.id} fallback next failed:`, err);
        noteRetry(err);
        return { slug: league.slug, fixtures: [], failed: true };
      }
    })
  );

  const failedLeagues = perLeague.filter((r) => r.failed).map((r) => r.slug);
  const retryAfterSec = failedLeagues.length > 0 ? Math.ceil(retryAfterMs / 1000) : 0;

  // Dedupe by fixture.id, sort by kickoff time
  const seen = new Set<number>();
  const merged: Fixture[] = [];
  for (const { fixtures } of perLeague) {
    for (const f of fixtures) {
      if (!seen.has(f.id)) {
        seen.add(f.id);
        merged.push(f);
      }
    }
  }
  merged.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  if (merged.length === 0) {
    return failedLeagues.length > 0 ? { status: "error", failedLeagues, retryAfterSec } : { status: "empty" };
  }

  // 가장 이른 고유 날짜 3개를 선택해 그 날짜의 경기를 모두 반환한다.
  // fixtureDateKey: RealProvider(+09:00 offset)와 MockProvider(UTC Z) 모두 KST 날짜 보장.
  const firstThreeDates = [
    ...new Set(merged.map((fixture) => fixtureDateKey(fixture.date))),
  ].slice(0, 3);

  const allowedDates = new Set(firstThreeDates);

  return {
    status: "ok",
    fixtures: merged.filter((fixture) => allowedDates.has(fixtureDateKey(fixture.date))),
    failedLeagues,
    retryAfterSec,
  };
}

/**
 * Fetch today's fixtures for one league or all supported leagues.
 * Deduplicates and sorts by kick-off time.
 */
export async function queryTodayFixtures(
  leagueSlug?: LeagueSlug
): Promise<Fixture[]> {
  // No real data source (API key missing, mock not allowed) → nothing, never mock fixtures/tables.
  if (!isHomeFootballDataAvailable()) return [] as Fixture[];
  const provider = getFootballProvider();
  const today = kstDateString(0); // KST date — avoids UTC midnight off-by-one
  console.log(`[queryTodayFixtures] KST: ${today} | calYear=${new Date().getFullYear()}`);

  if (leagueSlug) {
    const league = LEAGUE_BY_SLUG[leagueSlug];
    if (!league) {
      console.error(`[queryTodayFixtures] unknown leagueSlug: ${leagueSlug}`);
      return [];
    }
    return provider.fetchFixtures(league.id, today, league.season);
  }

  const all = await Promise.all(
    SUPPORTED_LEAGUES.map(async (l) => {
      try {
        return await provider.fetchFixtures(l.id, today, l.season);
      } catch (err) {
        console.error(`[query] fetchFixtures failed for ${l.slug}:`, err);
        return [] as Fixture[];
      }
    })
  );

  return all.flat().sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
}

/**
 * Fetch all fixtures for a league (all statuses).
 * Combines last 10 finished results + next 10 upcoming fixtures so the page
 * always has data regardless of whether there are games today.
 */
export async function queryLeagueFixtures(
  leagueSlug: LeagueSlug
): Promise<Fixture[]> {
  // No real data source (API key missing, mock not allowed) → nothing, never mock fixtures/tables.
  if (!isHomeFootballDataAvailable()) return [] as Fixture[];
  const provider = getFootballProvider();
  const league = LEAGUE_BY_SLUG[leagueSlug];
  if (!league) {
    console.error(`[queryLeagueFixtures] unknown leagueSlug: ${leagueSlug}`);
    return [];
  }

  // Try a wide date range first (today -30 days to +60 days, KST)
  const from = kstDateString(-30);
  const to   = kstDateString(60);

  // Strict: a failed request throws (the page says data is unavailable) instead of looking like an empty schedule.
  const rangeFixtures = await provider.fetchFixturesRange(league.id, from, to, league.season, { strict: true });
  if (rangeFixtures.length > 0) {
    return rangeFixtures.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  }

  // Fallback (nothing in the window, e.g. a winter break): merge last 10 finished + next 10 upcoming
  const [last, next] = await Promise.all([
    provider.fetchFixturesLast(league.id, league.season, 10).catch(() => [] as Fixture[]),
    provider.fetchFixturesNext(league.id, league.season, 10).catch(() => [] as Fixture[]),
  ]);

  const seen = new Set<number>();
  const merged: Fixture[] = [];
  for (const f of [...last, ...next]) {
    if (!seen.has(f.id)) { seen.add(f.id); merged.push(f); }
  }
  return merged.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
}

/**
 * Fetch upcoming (not-started) fixtures for a league.
 *
 * NOTE: PST(postponed) fixtures are not included — fetchFixturesNext uses
 * status=NS only. This is an intentional behavior change from the previous
 * implementation which filtered fetchFixtures(today) for NS|PST.
 */
export async function queryUpcomingFixtures(
  leagueSlug: LeagueSlug,
  limit = 10
): Promise<Fixture[]> {
  // No real data source (API key missing, mock not allowed) → nothing, never mock fixtures/tables.
  if (!isHomeFootballDataAvailable()) return [] as Fixture[];
  const provider = getFootballProvider();
  const league = LEAGUE_BY_SLUG[leagueSlug];
  if (!league) {
    console.error(`[queryUpcomingFixtures] unknown leagueSlug: ${leagueSlug}`);
    return [];
  }
  const fixtures = await provider.fetchFixturesNext(league.id, league.season, limit, { strict: true }); // failure throws

  return [...fixtures]
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
    .slice(0, limit);
}

/**
 * Fetch the most recent finished results for a league.
 */
export async function queryRecentResults(
  leagueSlug: LeagueSlug,
  limit = 5
): Promise<Fixture[]> {
  // No real data source (API key missing, mock not allowed) → nothing, never mock fixtures/tables.
  if (!isHomeFootballDataAvailable()) return [] as Fixture[];
  const provider = getFootballProvider();
  const league = LEAGUE_BY_SLUG[leagueSlug];
  if (!league) {
    console.error(`[queryRecentResults] unknown leagueSlug: ${leagueSlug}`);
    return [];
  }
  return provider.fetchResults(league.id, league.season, limit, { strict: true }); // failure throws, not []
}

// ---------------------------------------------------------------------------
// Standings queries
// ---------------------------------------------------------------------------

/**
 * Fetch the standings table for a single league.
 */
export async function queryStandings(
  leagueSlug: LeagueSlug,
  opts?: { strict?: boolean }
): Promise<Standings | null> {
  // No real data source (API key missing, mock not allowed) → nothing, never mock fixtures/tables.
  if (!isHomeFootballDataAvailable()) return null;
  const provider = getFootballProvider();
  const league = LEAGUE_BY_SLUG[leagueSlug];
  if (!league) {
    console.error(`[queryStandings] unknown leagueSlug: ${leagueSlug}`);
    return null;
  }
  try {
    // strict (home): a failed request is not cached, so the next view can recover
    const result = await provider.fetchStandings(league.id, league.season, opts);
    return result;
  } catch (err) {
    console.error(`[query] fetchStandings failed for ${leagueSlug}:`, err);
    return null;
  }
}

/**
 * Fetch standings for all supported leagues in parallel.
 * Returns a map of slug → Standings (omits leagues that returned null).
 */
export async function queryAllStandings(): Promise<
  Partial<Record<LeagueSlug, Standings>>
> {
  const results = await Promise.all(
    SUPPORTED_LEAGUES.map(async (league) => ({
      slug: league.slug,
      data: await queryStandings(league.slug),
    }))
  );

  return Object.fromEntries(
    results
      .filter((r) => r.data !== null)
      .map((r) => [r.slug, r.data])
  ) as Partial<Record<LeagueSlug, Standings>>;
}

// ---------------------------------------------------------------------------
// Match detail query
// ---------------------------------------------------------------------------

/**
 * Fetch full match detail including events and statistics.
 */
export async function queryMatchDetail(
  fixtureId: number
): Promise<MatchDetail | null> {
  return getFootballProvider().fetchMatchDetail(fixtureId);
}

/**
 * Match page result. "not_found" means the API answered and has no such
 * fixture; "error" means the request failed (never shown as not found or as
 * mock data); "unavailable" means there is no real data source (same rule as
 * the home page: mock only with FOOTBALL_MOCK_MODE=true outside Vercel).
 */
export type MatchDetailResult =
  | { status: "ok"; match: MatchDetail }
  | { status: "not_found" }
  | { status: "error"; retryAfterSec: number }
  | { status: "unavailable" };

export async function queryMatchDetailResult(fixtureId: number): Promise<MatchDetailResult> {
  if (!isHomeFootballDataAvailable()) return { status: "unavailable" };
  try {
    const match = await getFootballProvider().fetchMatchDetail(fixtureId, { strict: true });
    return match ? { status: "ok", match } : { status: "not_found" };
  } catch (err) {
    console.error(`[queryMatchDetailResult] fixture=${fixtureId} failed:`, err);
    const retryAfterMs = err instanceof FootballApiError && err.retryAfterMs ? err.retryAfterMs : 0;
    return { status: "error", retryAfterSec: Math.ceil(retryAfterMs / 1000) };
  }
}

/**
 * Fetch per-player statistics for a finished fixture (ratings, goals, assists).
 * Used for Man of the Match selection. Returns [] on error.
 */
export async function queryFixturePlayers(fixtureId: number) {
  try {
    return await getFootballProvider().fetchFixturePlayers(fixtureId);
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------
// Utility helpers (pure — no async)
// ---------------------------------------------------------------------------

/** Filter an array of fixtures to only live matches. */
export function getLiveFixtures(fixtures: Fixture[]): Fixture[] {
  return fixtures.filter((f) => LIVE_SET.has(f.status));
}

/** Filter an array of fixtures to only finished matches. */
export function getFinishedFixtures(fixtures: Fixture[]): Fixture[] {
  return fixtures.filter((f) => FINISHED_SET.has(f.status));
}

/** Filter an array of fixtures to only upcoming (NS / PST) matches. */
export function getUpcomingFixtures(fixtures: Fixture[]): Fixture[] {
  return fixtures.filter((f) => f.status === "NS" || f.status === "PST");
}

/**
 * Count live fixtures per league slug.
 * Useful for showing the "N LIVE" badge on league cards.
 */
export function countLiveByLeague(
  fixtures: Fixture[]
): Partial<Record<LeagueSlug, number>> {
  const counts: Partial<Record<LeagueSlug, number>> = {};
  for (const f of fixtures) {
    if (LIVE_SET.has(f.status)) {
      counts[f.leagueSlug] = (counts[f.leagueSlug] ?? 0) + 1;
    }
  }
  return counts;
}

/**
 * Count all fixtures (regardless of status) per league slug.
 */
export function countByLeague(
  fixtures: Fixture[]
): Partial<Record<LeagueSlug, number>> {
  const counts: Partial<Record<LeagueSlug, number>> = {};
  for (const f of fixtures) {
    counts[f.leagueSlug] = (counts[f.leagueSlug] ?? 0) + 1;
  }
  return counts;
}

// ---------------------------------------------------------------------------
// League player stats (top scorers / assists)
// ---------------------------------------------------------------------------

/** Normalise a single raw entry from /players/topscorers or /players/topassists */
function normaliseTopPlayer(raw: unknown): TopPlayerEntry | null {
  const r = raw as Record<string, unknown>;
  const player = r?.player as Record<string, unknown> | undefined;
  const stats = (r?.statistics as Record<string, unknown>[])?.[0];
  if (!player || !stats) return null;

  const goals = stats.goals as Record<string, unknown> | undefined;
  const games = stats.games as Record<string, unknown> | undefined;
  const team = stats.team as Record<string, unknown> | undefined;

  return {
    playerId: (player.id as number) ?? 0,
    playerName: (player.name as string) ?? "",
    playerPhoto: (player.photo as string) ?? "",
    teamId: (team?.id as number) ?? 0,
    teamName: (team?.name as string) ?? "",
    teamLogo: (team?.logo as string) ?? "",
    nationality: (player.nationality as string) ?? "",
    position: (games?.position as string) ?? "",
    goals: (goals?.total as number) ?? 0,
    assists: (goals?.assists as number) ?? 0,
    appearances: (games?.appearences as number) ?? 0,
    rating: games?.rating ? parseFloat(games.rating as string) : null,
  };
}

/**
 * Fetch top scorers for a league. Returns up to 20 entries.
 */
export async function queryTopScorers(leagueSlug: LeagueSlug): Promise<TopPlayerEntry[]> {
  if (!isHomeFootballDataAvailable()) return [];
  const league = LEAGUE_BY_SLUG[leagueSlug];
  if (!league) return [];
  try {
    const raw = await getFootballProvider().fetchTopScorers(league.id, league.season);
    return raw.map(normaliseTopPlayer).filter((x): x is TopPlayerEntry => x !== null);
  } catch (err) {
    console.error(`[queryTopScorers] ${leagueSlug} failed:`, err);
    return [];
  }
}

/**
 * Fetch top assist providers for a league. Returns up to 20 entries.
 */
export async function queryTopAssists(leagueSlug: LeagueSlug): Promise<TopPlayerEntry[]> {
  if (!isHomeFootballDataAvailable()) return [];
  const league = LEAGUE_BY_SLUG[leagueSlug];
  if (!league) return [];
  try {
    const raw = await getFootballProvider().fetchTopAssists(league.id, league.season);
    return raw.map(normaliseTopPlayer).filter((x): x is TopPlayerEntry => x !== null);
  } catch (err) {
    console.error(`[queryTopAssists] ${leagueSlug} failed:`, err);
    return [];
  }
}
