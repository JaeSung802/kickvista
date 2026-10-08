import type { Fixture, Standings, MatchDetail, Team, H2HData, H2HRecord, TeamStatistics, FixturePlayerStats } from "../types";
import { resolveH2HOutcome } from "../types";
import type { IFootballProvider } from "./types";
import type { PlayerDetail, RawPlayerResponseItem } from "../player";
import { normalizePlayerDetail } from "../player";
import { SUPPORTED_LEAGUES, currentFootballSeason, FINISHED_STATUSES } from "../constants";
import {
  normalizeFixtures,
  normalizeStandingGroups,
  normalizeFixture,
  normalizeTeam,
} from "../normalizer";
import { CACHE_TTL, cacheTags } from "../cache";
import {
  PRE_MATCH_STATUS_CODES,
  normalizeLineups,
  orientLineups,
  normalizeEvents,
  normalizeStatistics,
  orientStatistics,
  normalizeFixturePlayers,
} from "../match-detail";

// ---------------------------------------------------------------------------
// KST date helper (UTC+9)
// ---------------------------------------------------------------------------
// Duplicated from query.ts so this module stays self-contained.
// The fallback in fetchFixtures uses this instead of the plain UTC toISOString().

function kstTodayString(): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const y   = parts.find((p) => p.type === "year")!.value;
  const m   = parts.find((p) => p.type === "month")!.value;
  const day = parts.find((p) => p.type === "day")!.value;
  return `${y}-${m}-${day}`;
}

// ---------------------------------------------------------------------------
// Module-level in-process dedup cache
//
// Purpose: deduplicate CONCURRENT requests within the same render cycle
// (e.g., the home page requests standings for 4 leagues in Promise.all).
//
// ⚠️  This is NOT a long-term cache — TTL is intentionally short for fixture
//     data (CACHE_TTL.FIXTURES_TODAY = 60 s).  For date-sensitive queries the
//     TTL is overridden to DEDUP_TTL_SECONDS (5 s) so the Map only coalesces
//     requests fired in the same millisecond, not across page refreshes.
//
// Cache key = full URL (includes date parameters, so stale-date bugs are
// impossible for date-range queries).  Date-free endpoints (fetchFixturesLast,
// fetchFixturesNext) use the short 5-second TTL to stay fresh.
// ---------------------------------------------------------------------------

const DEDUP_TTL_SECONDS = 5; // max 5 s dedup for live/today fixture calls

interface CacheEntry {
  data: unknown;
  expiresAt: number;
}

const _processCache = new Map<string, CacheEntry>();

function cacheGet<T>(key: string): T | undefined {
  const entry = _processCache.get(key);
  if (!entry) return undefined;
  if (Date.now() > entry.expiresAt) {
    _processCache.delete(key);
    return undefined;
  }
  return entry.data as T;
}

function cacheSet(key: string, data: unknown, ttlSeconds: number): void {
  _processCache.set(key, { data, expiresAt: Date.now() + ttlSeconds * 1000 });
}

// ---------------------------------------------------------------------------
// RealFootballProvider
//
// Caching strategy:
//
//   모든 쿼리 → apiFetch(..., noStore = false)  (default)
//     → in-process Map dedup cache  (5초 TTL, 동일 렌더 사이클 내 중복 요청 제거)
//     → Next.js Data Cache  (next: { revalidate: TTL })
//       · fixture 쿼리 : CACHE_TTL.FIXTURES_TODAY = 300 s (5분)
//       · standings    : CACHE_TTL.STANDINGS = 3600 s (1시간)
//       · match detail : CACHE_TTL.MATCH_DETAIL_LIVE/FINISHED
//
//   페이지 레벨 ISR (export const revalidate)이 함께 동작하므로,
//   force-dynamic + cache:"no-store" 조합 없이도 신선한 데이터를 유지한다.
// ---------------------------------------------------------------------------

export class RealFootballProvider implements IFootballProvider {
  readonly name = "api-football";
  readonly isMockMode = false;

  private readonly apiKey: string;
  private readonly host: string;

  constructor(apiKey: string, host = "v3.football.api-sports.io") {
    this.apiKey = apiKey;
    this.host = host;
  }

  // ---------------------------------------------------------------------------
  // Private fetch helper
  // ---------------------------------------------------------------------------

  /**
   * @param path      API path + query string  e.g. `/fixtures?date=2026-03-25&league=39`
   * @param revalidate Seconds for Next.js ISR cache.  Ignored when noStore=true.
   * @param tags       Next.js cache tags for on-demand revalidation.
   * @param noStore    When true:
   *                   • bypasses the Next.js Data Cache  (cache: "no-store")
   *                   • bypasses the in-process Map cache (uses only a 5-second
   *                     dedup TTL to coalesce parallel requests in the same cycle)
   *                   Use for all date-sensitive fixture queries.
   */
  private async apiFetch<T>(
    path: string,
    revalidate: number,
    tags?: string[],
    noStore = false,
  ): Promise<T> {
    const url = `https://${this.host}${path}`;

    // ── In-process dedup cache ────────────────────────────────────────────────
    // For noStore queries we still short-circuit if a request for the exact
    // same URL landed within the last 5 seconds (same render cycle).
    const dedupTtl = noStore ? DEDUP_TTL_SECONDS : revalidate;
    const cached = cacheGet<T>(url);
    if (cached !== undefined) {
      return cached;
    }

    // ── Build fetch options ───────────────────────────────────────────────────
    const fetchOptions: RequestInit = {
      headers: { "x-apisports-key": this.apiKey },
      ...(noStore
        // cache: "no-store" bypasses Next.js Data Cache entirely.
        // This is necessary because `next: { revalidate }` on individual
        // fetches takes precedence over the route's `force-dynamic` / `revalidate=0`.
        ? { cache: "no-store" as const }
        : {
            next: {
              revalidate,
              ...(tags?.length ? { tags } : {}),
            },
          }),
    };

    // ── 5-second hard timeout ─────────────────────────────────────────────────
    const fetchPromise   = fetch(url, fetchOptions);
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("TIMEOUT")), 5_000)
    );

    let res: Response;
    try {
      res = await Promise.race([fetchPromise, timeoutPromise]);
    } catch (fetchErr) {
      if ((fetchErr as Error).message === "TIMEOUT") {
        console.warn("[real-provider] TIMEOUT (5s) for", path, "— returning empty shape");
      } else {
        console.error("[real-provider] Network error for", path, fetchErr);
      }
      return { response: [] } as T;
    }

    const text = await res.text();

    // ── Rate limit handling ───────────────────────────────────────────────────
    if (!res.ok || res.status === 429) {
      if (text.includes("rateLimit") || text.includes("Too many requests")) {
        console.warn("[real-provider] RATE LIMIT hit for", path, "— returning empty shape");
      } else {
        console.error("[real-provider] HTTP", res.status, "for", path, text.slice(0, 300));
      }
      return { response: [] } as T;
    }

    let json: T;
    try {
      json = JSON.parse(text) as T;
    } catch (parseErr) {
      console.error("[real-provider] JSON parse failed for", path, parseErr);
      return { response: [] } as T;
    }

    // ── API-level error check (HTTP 200 with error body) ──────────────────────
    const errors = (json as Record<string, unknown>)?.errors;
    const hasErrors =
      errors &&
      (Array.isArray(errors)
        ? errors.length > 0
        : typeof errors === "object" && Object.keys(errors).length > 0);

    if (hasErrors) {
      const errStr = JSON.stringify(errors);
      if (errStr.includes("rateLimit") || errStr.includes("Too many")) {
        console.warn("[real-provider] API rate-limit in body for", path, "— returning empty shape");
      } else {
        console.error("[real-provider] API-level errors for", path, errStr);
      }
      return { response: [] } as T;
    }

    // ── 배포 확인용 응답 로그 ─────────────────────────────────────────────────
    // Vercel Functions 탭 또는 로컬 터미널에서 확인.
    // - results: API가 실제로 돌려준 경기 수
    // - params:  API가 수신한 쿼리 파라미터 (date/from/to 날짜가 KST인지 검증)
    // - first:   첫 번째 경기의 킥오프 datetime (어느 날 데이터인지 직접 확인)
    const j = json as Record<string, unknown>;
    const resultCount  = j?.results as number | undefined;
    const apiParams    = j?.parameters;
    const firstItem    = (j?.response as Record<string, unknown>[] | undefined)?.[0];
    const firstFixDate = (firstItem?.fixture as Record<string, unknown>)?.date as string | undefined;
    console.log(
      `[real-provider] ${path.split("?")[0]}`,
      `results=${resultCount ?? 0}`,
      `params=${JSON.stringify(apiParams)}`,
      firstFixDate ? `first_fixture=${firstFixDate}` : "(empty response)",
    );

    // ── Store in process cache ────────────────────────────────────────────────
    cacheSet(url, json, dedupTtl);

    return json;
  }

  // ---------------------------------------------------------------------------
  // IFootballProvider implementation
  // ---------------------------------------------------------------------------

  async fetchFixtures(
    leagueId: number,
    date?: string,
    season?: number
  ): Promise<Fixture[]> {
    const league = SUPPORTED_LEAGUES.find((l) => l.id === leagueId);
    const resolvedSeason = season ?? league?.season ?? new Date().getFullYear();
    // ── Fixed: was `new Date().toISOString()` (UTC) — now uses KST ──────────
    const resolvedDate   = date ?? kstTodayString();

    const data = await this.apiFetch<{ response: unknown[] }>(
      `/fixtures?date=${resolvedDate}&league=${leagueId}&season=${resolvedSeason}`,
      CACHE_TTL.FIXTURES_TODAY,
      cacheTags("fixtures", leagueId),
      // noStore = false — ISR 캐시(5분) 활용, API 호출 빈도 낮춤
    );

    const raw        = data?.response ?? [];
    const normalized = normalizeFixtures(raw, resolvedSeason);
    return normalized;
  }

  async fetchStandings(leagueId: number, season: number): Promise<Standings | null> {
    const data = await this.apiFetch<{ response: unknown[] }>(
      `/standings?league=${leagueId}&season=${season}`,
      CACHE_TTL.STANDINGS,
      cacheTags("standings", leagueId),
      // noStore = false (default) — standings change only after FT; caching is fine
    );

    if (!data?.response?.length) {
      console.warn(`[real-provider] fetchStandings league=${leagueId} season=${season}: empty response`);
      return null;
    }

    const rawLeague = (data.response[0] as Record<string, unknown>)?.league as Record<string, unknown> | undefined;
    // Every group is kept (multi-group cups return one inner array per group);
    // first-group-only consumers opt in via `firstGroupStandingsTable()`.
    const groups = normalizeStandingGroups(rawLeague?.standings);

    const league = SUPPORTED_LEAGUES.find((l) => l.id === leagueId);

    return {
      leagueId,
      // Exact registry match only — an unsupported league stays null rather
      // than being mislabeled as another competition.
      leagueSlug: league?.slug ?? null,
      season,
      groups,
      updatedAt: new Date().toISOString(),
    };
  }

  /**
   * Fetches a fixture's full detail: base fixture first (its status decides
   * everything else), then only the supplemental endpoints that could
   * possibly have data (Phase 4-D1). `/fixtures?id=` does NOT embed
   * `events`/`statistics`/`lineups`/`players` — each is fetched from its own
   * dedicated endpoint, confirmed via live API responses in Phase 4-D0.
   *
   * Sequencing: the base fixture is awaited alone first — supplemental
   * endpoints are never fired before we know the fixture exists and what
   * its status is. A pre-match/inactive status (see PRE_MATCH_STATUS_CODES)
   * only checks lineups (which can legitimately be announced ahead of
   * kickoff, or legitimately still be empty); a live/finished status
   * (SUPPLEMENTAL_FETCH_STATUS_CODES) fetches all four supplemental
   * endpoints via `Promise.allSettled`, so one endpoint failing (or
   * genuinely returning nothing — Phase 4-D0's confirmed K League 2 case,
   * where lineups/statistics/players were empty but events were not) never
   * prevents the others, or the base fixture, from rendering.
   */
  async fetchMatchDetail(fixtureId: number): Promise<MatchDetail | null> {
    const matchData = await this.apiFetch<{ response: unknown[] }>(
      `/fixtures?id=${fixtureId}`,
      CACHE_TTL.MATCH_DETAIL_LIVE,
      cacheTags("match", fixtureId),
    );

    if (!matchData?.response?.length) return null;

    const raw        = matchData.response[0] as Record<string, unknown>;
    const rawStatus   = ((raw?.fixture as Record<string, unknown>)?.status as Record<string, unknown>)?.short as string | undefined;
    const season      = (raw?.league as Record<string, unknown>)?.season as number ?? new Date().getFullYear();
    const fixture     = normalizeFixture(raw as unknown as Parameters<typeof normalizeFixture>[0], season);
    if (!fixture) return null;

    const isPreMatch = !rawStatus || PRE_MATCH_STATUS_CODES.has(rawStatus);
    const detailTtl  = FINISHED_STATUSES.includes(fixture.status) ? CACHE_TTL.MATCH_DETAIL_FINISHED : CACHE_TTL.MATCH_DETAIL_LIVE;
    const lineupsTtl = FINISHED_STATUSES.includes(fixture.status) ? CACHE_TTL.MATCH_DETAIL_FINISHED : CACHE_TTL.MATCH_LINEUPS_PENDING;
    const playersTtl = FINISHED_STATUSES.includes(fixture.status) ? CACHE_TTL.MATCH_DETAIL_FINISHED : CACHE_TTL.MATCH_PLAYERS_LIVE;

    const emptyResponse = { response: [] as unknown[] };
    const fetchLineups = () =>
      this.apiFetch<{ response: unknown[] }>(`/fixtures/lineups?fixture=${fixtureId}`, lineupsTtl, cacheTags("match", fixtureId))
        .catch(() => emptyResponse);

    if (isPreMatch) {
      const lineupsResult = await fetchLineups();
      return {
        ...fixture,
        lineups: orientLineups(normalizeLineups(lineupsResult.response), fixture.homeTeam.id),
        events: { status: "unavailable", items: [] },
        statistics: { status: "unavailable", home: null, away: null },
        players: { status: "unavailable", items: [] },
      };
    }

    const [lineupsSettled, eventsSettled, statisticsSettled, playersSettled] = await Promise.allSettled([
      fetchLineups(),
      this.apiFetch<{ response: unknown[] }>(`/fixtures/events?fixture=${fixtureId}`, detailTtl, cacheTags("match", fixtureId))
        .catch(() => emptyResponse),
      this.apiFetch<{ response: unknown[] }>(`/fixtures/statistics?fixture=${fixtureId}`, detailTtl, cacheTags("match", fixtureId))
        .catch(() => emptyResponse),
      this.fetchFixturePlayers(fixtureId, playersTtl).catch(() => []),
    ]);

    const lineupsResponse    = lineupsSettled.status    === "fulfilled" ? lineupsSettled.value.response    : [];
    const eventsResponse     = eventsSettled.status     === "fulfilled" ? eventsSettled.value.response     : [];
    const statisticsResponse = statisticsSettled.status === "fulfilled" ? statisticsSettled.value.response : [];
    const players            = playersSettled.status    === "fulfilled" ? playersSettled.value            : [];

    return {
      ...fixture,
      lineups: orientLineups(normalizeLineups(lineupsResponse), fixture.homeTeam.id),
      events: normalizeEvents(eventsResponse, fixture.homeTeam.id),
      statistics: orientStatistics(normalizeStatistics(statisticsResponse), fixture.homeTeam.id),
      players: players.length > 0 ? { status: "available", items: players } : { status: "unavailable", items: [] },
    };
  }

  async fetchTeam(teamId: number): Promise<Team | null> {
    const data = await this.apiFetch<{ response: unknown[] }>(
      `/teams?id=${teamId}`,
      CACHE_TTL.TEAM,
      cacheTags("team", teamId),
    );

    if (!data?.response?.length) return null;

    const raw = ((data.response[0] as Record<string, unknown>)?.team) as Parameters<typeof normalizeTeam>[0] | undefined;
    return raw ? normalizeTeam(raw) : null;
  }

  async fetchResults(
    leagueId: number,
    season: number,
    limit?: number
  ): Promise<Fixture[]> {
    const path = limit
      ? `/fixtures?league=${leagueId}&season=${season}&status=FT-AET-PEN&last=${limit}&timezone=Asia%2FSeoul`
      : `/fixtures?league=${leagueId}&season=${season}&status=FT-AET-PEN&timezone=Asia%2FSeoul`;

    const data = await this.apiFetch<{ response: unknown[] }>(
      path,
      CACHE_TTL.RESULTS,
      cacheTags("fixtures", leagueId),
    );

    const raw = data?.response ?? [];
    return normalizeFixtures(raw, season);
  }

  async fetchFixturesRange(
    leagueId: number,
    from: string,
    to: string,
    season?: number
  ): Promise<Fixture[]> {
    const league = SUPPORTED_LEAGUES.find((l) => l.id === leagueId);
    const resolvedSeason = season ?? league?.season ?? new Date().getFullYear();

    const data = await this.apiFetch<{ response: unknown[] }>(
      `/fixtures?from=${from}&to=${to}&league=${leagueId}&season=${resolvedSeason}&timezone=Asia%2FSeoul`,
      CACHE_TTL.FIXTURES_TODAY,
      cacheTags("fixtures", leagueId),
      // noStore = false — ISR 캐시 활용
    );

    const raw = data?.response ?? [];
    return normalizeFixtures(raw, resolvedSeason);
  }

  async fetchFixturesLast(
    leagueId: number,
    season: number,
    n: number
  ): Promise<Fixture[]> {
    const data = await this.apiFetch<{ response: unknown[] }>(
      `/fixtures?league=${leagueId}&season=${season}&status=FT&last=${n}&timezone=Asia%2FSeoul`,
      CACHE_TTL.FIXTURES_TODAY,
      cacheTags("fixtures", leagueId),
      // noStore = false — ISR 캐시 활용
    );

    const raw = data?.response ?? [];
    return normalizeFixtures(raw, season);
  }

  async fetchFixturesNext(
    leagueId: number,
    season: number,
    n: number
  ): Promise<Fixture[]> {
    const data = await this.apiFetch<{ response: unknown[] }>(
      `/fixtures?league=${leagueId}&season=${season}&status=NS&next=${n}&timezone=Asia%2FSeoul`,
      CACHE_TTL.FIXTURES_TODAY,
      cacheTags("fixtures", leagueId),
      // noStore = false — ISR 캐시 활용
    );

    const raw = data?.response ?? [];
    return normalizeFixtures(raw, season);
  }

  async fetchTeamResults(teamId: number, n: number): Promise<Fixture[]> {
    const data = await this.apiFetch<{ response: unknown[] }>(
      `/fixtures?team=${teamId}&status=FT-AET-PEN&last=${n}&timezone=Asia%2FSeoul`,
      CACHE_TTL.RESULTS,
      cacheTags("team", teamId),
    );
    return normalizeFixtures(data?.response ?? [], currentFootballSeason());
  }

  async fetchTeamFixturesNext(teamId: number, n: number): Promise<Fixture[]> {
    const data = await this.apiFetch<{ response: unknown[] }>(
      `/fixtures?team=${teamId}&status=NS-PST&next=${n}&timezone=Asia%2FSeoul`,
      CACHE_TTL.FIXTURES_TODAY,
      cacheTags("team", teamId),
    );
    return normalizeFixtures(data?.response ?? [], currentFootballSeason());
  }

  /**
   * Fetch a player's profile and per-competition season stats.
   * Endpoint: /players?id={playerId}&season={season} — returns one player
   * object plus a `statistics` array with one entry per team+competition the
   * player featured in that season. Cache key/tag includes both playerId and
   * season so different seasons never collide.
   */
  async fetchPlayerProfile(playerId: number, season: number): Promise<PlayerDetail | null> {
    const data = await this.apiFetch<{ response: RawPlayerResponseItem[] }>(
      `/players?id=${playerId}&season=${season}`,
      CACHE_TTL.PLAYER,
      cacheTags("player", `${playerId}:${season}`),
    );

    const item = data?.response?.[0];
    if (!item) return null;

    return normalizePlayerDetail(item, season);
  }

  /**
   * Fetch the current squad's player IDs for one team, for squad-membership
   * checks only (Phase 4-C4.3) — not the full merged squad view used by the
   * team page (see lib/football/squads.ts's getLiveSquad, which additionally
   * merges season stats + mock enrichment and is deliberately NOT reused
   * here: its "any error -> fall back to MOCK_SQUADS" behavior would silently
   * turn a real API failure into a false "member"/"not-member" verdict from
   * stale demo data, instead of the "unknown" this needs).
   *
   * Same endpoint + cache tag as getLiveSquad's own squad fetch
   * (`/players/squads?team={teamId}`, `squad:{teamId}`) so Next's Data Cache
   * naturally shares one entry between the team page and every player-detail
   * request that checks this team — no separate persistent cache structure,
   * and nothing keyed by playerId (a team's squad is the same regardless of
   * which player is being looked up).
   *
   * `apiFetch` already collapses every failure mode (network error, timeout,
   * HTTP error, rate limit, JSON parse failure, API-level `errors` field) to
   * `{ response: [] }` — which this method treats identically to a genuinely
   * empty response: both return `null` ("unknown"), never `[]` standing in
   * for "confirmed empty roster".
   */
  async fetchTeamSquadPlayerIds(teamId: number): Promise<number[] | null> {
    const data = await this.apiFetch<{ response: Array<{ players: Array<{ id: number }> }> }>(
      `/players/squads?team=${teamId}`,
      CACHE_TTL.SQUAD,
      [`squad:${teamId}`],
    );

    const players = data?.response?.[0]?.players;
    if (!Array.isArray(players) || players.length === 0) return null;

    return players.map((p) => p.id);
  }

  async fetchHeadToHead(team1Id: number, team2Id: number): Promise<H2HData> {
    const data = await this.apiFetch<{ response: unknown[] }>(
      `/fixtures/headtohead?h2h=${team1Id}-${team2Id}&last=10`,
      CACHE_TTL.RESULTS,
    );

    const raw = data?.response ?? [];
    const matches: H2HRecord[] = [];
    let team1Wins = 0, team2Wins = 0, draws = 0;

    const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

    for (const item of raw) {
      const r       = item as Record<string, unknown>;
      const fix     = r.fixture  as Record<string, unknown>;
      const goals   = r.goals    as Record<string, number | null> | undefined;
      const teams   = r.teams    as Record<string, Record<string, unknown>> | undefined;
      const league  = r.league   as Record<string, unknown> | undefined;

      const homeTeamId   = (teams?.home?.id   as number | undefined) ?? 0;
      const awayTeamId   = (teams?.away?.id   as number | undefined) ?? 0;
      const homeTeamName = (teams?.home?.name as string | undefined) ?? "";
      const awayTeamName = (teams?.away?.name as string | undefined) ?? "";
      const homeTeamLogo = (teams?.home?.logo as string | null | undefined) ?? null;
      const awayTeamLogo = (teams?.away?.logo as string | null | undefined) ?? null;

      const statusCode  = ((fix?.status as Record<string, unknown>)?.short as string | undefined) ?? "";
      const fixtureId   = (fix?.id   as number | undefined) ?? 0;
      const date        = (fix?.date as string | undefined) ?? "";
      const leagueId    = (league?.id   as number | undefined) ?? 0;
      const leagueName  = (league?.name as string | undefined) ?? "";

      const homeScore = goals?.home ?? null;
      const awayScore = goals?.away ?? null;

      // Preserved as sent — never inferred. Winner only when exactly one side
      // is flagged `winner === true`; shoot-out score only when numeric.
      const homeWinner = teams?.home?.winner === true, awayWinner = teams?.away?.winner === true;
      const winnerTeamId =
        homeWinner !== awayWinner ? (homeWinner ? homeTeamId : awayTeamId) || null : null;
      const penalty = (r.score as Record<string, Record<string, unknown> | undefined> | undefined)?.penalty;
      const rawSeason = num(league?.season);
      const rawRound  = league?.round;

      const record: H2HRecord = {
        fixtureId,
        status: statusCode,
        date,
        leagueId,
        leagueName,
        homeTeamId,
        homeTeam: homeTeamName,
        homeTeamLogoUrl: homeTeamLogo,
        awayTeamId,
        awayTeam: awayTeamName,
        awayTeamLogoUrl: awayTeamLogo,
        homeScore,
        awayScore,
        winnerTeamId,
        penaltyHome: num(penalty?.home),
        penaltyAway: num(penalty?.away),
        season: rawSeason !== null && Number.isInteger(rawSeason) && rawSeason > 0 ? rawSeason : null,
        round: typeof rawRound === "string" && rawRound.trim() !== "" ? rawRound : null,
      };
      const outcome = resolveH2HOutcome(record);
      matches.push(outcome ? { ...record, result: outcome.result } : record);

      // Provider-level summary: exact pair only, same outcome rule as `result`
      const isPair =
        (homeTeamId === team1Id && awayTeamId === team2Id) ||
        (homeTeamId === team2Id && awayTeamId === team1Id);
      if (!isPair || !outcome || homeScore === null || awayScore === null) continue;
      if (outcome.result === "draw")                 draws++;
      else if (outcome.winnerTeamId === team1Id)     team1Wins++;
      else if (outcome.winnerTeamId === team2Id)     team2Wins++;
    }

    return { team1Id, team2Id, matches, summary: { team1Wins, team2Wins, draws } };
  }

  async fetchTeamStatistics(leagueId: number, season: number, teamId: number): Promise<TeamStatistics | null> {
    const data = await this.apiFetch<{ response: unknown }>(
      `/teams/statistics?league=${leagueId}&season=${season}&team=${teamId}`,
      CACHE_TTL.STANDINGS,
    );

    const r = data?.response as Record<string, unknown> | undefined;
    if (!r) return null;

    const fixtures    = r.fixtures    as Record<string, Record<string, number>> | undefined;
    const goals       = r.goals       as Record<string, Record<string, Record<string, number>>> | undefined;
    const cleanSheets = r.clean_sheet as Record<string, number> | undefined;

    const avgGoalsFor     = goals?.for?.average?.total     ?? 0;
    const avgGoalsAgainst = goals?.against?.average?.total ?? 0;

    return {
      teamId,
      leagueId,
      season,
      form: (r.form as string) ?? "",
      played:        { home: fixtures?.played?.home ?? 0, away: fixtures?.played?.away ?? 0, total: fixtures?.played?.total ?? 0 },
      wins:          { home: fixtures?.wins?.home   ?? 0, away: fixtures?.wins?.away   ?? 0, total: fixtures?.wins?.total   ?? 0 },
      draws:         { home: fixtures?.draws?.home  ?? 0, away: fixtures?.draws?.away  ?? 0, total: fixtures?.draws?.total  ?? 0 },
      losses:        { home: fixtures?.loses?.home  ?? 0, away: fixtures?.loses?.away  ?? 0, total: fixtures?.loses?.total  ?? 0 },
      goalsFor:      { home: goals?.for?.total?.home      ?? 0, away: goals?.for?.total?.away      ?? 0, total: goals?.for?.total?.total      ?? 0 },
      goalsAgainst:  { home: goals?.against?.total?.home  ?? 0, away: goals?.against?.total?.away  ?? 0, total: goals?.against?.total?.total  ?? 0 },
      cleanSheets:   { home: cleanSheets?.home ?? 0, away: cleanSheets?.away ?? 0, total: cleanSheets?.total ?? 0 },
      avgGoalsFor:   typeof avgGoalsFor     === "string" ? parseFloat(avgGoalsFor)     : avgGoalsFor,
      avgGoalsAgainst: typeof avgGoalsAgainst === "string" ? parseFloat(avgGoalsAgainst) : avgGoalsAgainst,
    };
  }

  /**
   * Fetches and normalizes `/fixtures/players` into the full field set the
   * endpoint actually returns (Phase 4-D0/D1 — captain/substitute/saves/
   * tackles/duels/dribbles/fouls/penalty, not just the narrow subset used
   * for MOM selection). Reused by `fetchMatchDetail` (as one of the four
   * supplemental endpoints, called at most once per request) as well as by
   * the standalone callers on `IFootballProvider` (admin/cron analysis
   * routes) — `ttl` defaults to the finished-match TTL for those callers,
   * which only ever request this after a match has concluded.
   */
  async fetchFixturePlayers(fixtureId: number, ttl: number = CACHE_TTL.MATCH_DETAIL_FINISHED): Promise<FixturePlayerStats[]> {
    const data = await this.apiFetch<{ response: unknown[] }>(
      `/fixtures/players?fixture=${fixtureId}`,
      ttl,
      cacheTags("match", fixtureId),
    );

    return normalizeFixturePlayers(data?.response ?? []).items;
  }
}
