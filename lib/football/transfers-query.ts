/**
 * Transfer Center — server data loading.
 *
 * Scope: the teams taking part in the CURRENT season of the selected league, from the provider's
 * GET /teams?league=<id>&season=<year> (one call per league and season, cached 24 h). Only the selected
 * league is loaded ("all" loads the five). The page shows transfers linked to those teams; it does not
 * decide which league a club was in when a transfer happened. TEAM_REGISTRY is used only to link a team
 * id to an existing KickVista team page / Korean name — never as a substitute team list.
 *
 * Calls: one GET /transfers?team=<id> per team in scope. Each team's normalised result (trimmed to
 * RETENTION_DAYS) is cached for TRANSFER_TTL_SECONDS in the shared Data Cache; search, sort, type/period
 * filters and paging run on that cached data with no further API calls. Failures are not cached: a failed
 * request is not sent again from this instance for 30 s (doubling up to 5 min) and concurrent loads of the
 * same key share one request. The Data Cache is per deployment/region and can be evicted (and several
 * instances can miss at once), so it lowers the call count but is not a cap.
 */
import { unstable_cache } from "next/cache";
import { getFootballProvider } from "./provider";
import { FootballApiError } from "./provider/errors";
import { currentFootballSeason, LEAGUE_BY_SLUG } from "./constants";
import { TEAM_REGISTRY, type TeamEntry } from "./teamRegistry";
import type { LeagueSlug } from "./types";
import { RETENTION_DAYS, addDays, dedupeTransfers, kstToday, normalizeTeamTransfers, type NormalizeStats, type TransferItem } from "./transfers";
import { innerFail, innerOk, innerStage, innerStart, logScopeLists, logScopeTransfers, newUnit,
  onBackoff, onFailure, onJoin, onOwnEnd, onOwnStart, onSuccess, requestLoad, runUnit } from "./transfer-log";

export const TRANSFER_LEAGUES: LeagueSlug[] = ["premier-league", "la-liga", "bundesliga", "serie-a", "ligue-1"];
/** The provider updates transfers "several times a week" and recommends one call a day per query. */
export const TRANSFER_TTL_SECONDS = 43_200;
/** Team lists: same update rhythm; one call per league and season a day. */
export const TEAM_LIST_TTL_SECONDS = 86_400;
const CONCURRENCY = 6;
const BACKOFF_MS = 30_000, BACKOFF_MAX_MS = 300_000;

// ─── registry links (by team id only) ─────────────────────────────────────────

const REGISTRY_BY_ID = new Map<number, TeamEntry>(Object.values(TEAM_REGISTRY).map((t) => [t.id, t]));
export const registryById = (id: number): TeamEntry | undefined => REGISTRY_BY_ID.get(id);

/** Registry league of a KickVista team slug inside the five leagues — only to read legacy ?team=<slug> URLs. */
export function slugLeague(slug: string): string | null {
  const t = Object.prototype.hasOwnProperty.call(TEAM_REGISTRY, slug) ? TEAM_REGISTRY[slug] : undefined;
  return t && TRANSFER_LEAGUES.includes(t.leagueSlug) ? t.leagueSlug : null;
}
/** Team id named by a URL value: a numeric provider id, or a registry slug's id. */
export function teamIdOf(value: string): number | null {
  if (/^[1-9]\d{0,8}$/.test(value)) return Number(value);
  return Object.prototype.hasOwnProperty.call(TEAM_REGISTRY, value) ? TEAM_REGISTRY[value].id : null;
}
/** URL value for a team: its KickVista slug when the registry has that id, else the provider id. */
export const teamParam = (id: number): string => registryById(id)?.slug ?? String(id);

/**
 * Same rule as the home page: mock data only when FOOTBALL_MOCK_MODE=true is set on purpose for local
 * tests, never on a Vercel deployment. A missing API key alone makes the provider fall back to mock,
 * which is treated as "no data source".
 */
export function transfersDataAvailable(): boolean {
  return !getFootballProvider().isMockMode || (process.env.FOOTBALL_MOCK_MODE === "true" && !process.env.VERCEL_ENV);
}

// ─── backoff + in-flight sharing (per key, this instance) ─────────────────────

const _failures = new Map<string, { count: number; until: number }>();
const _inflight = new Map<string, Promise<unknown>>();

function guarded<T>(key: string, path: string, run: () => Promise<T>): Promise<T> {
  const failed = _failures.get(key);
  if (failed && failed.until > Date.now()) {
    onBackoff(key, failed); // log only
    return Promise.reject(new FootballApiError("http", path, failed.until - Date.now()));
  }
  const pending = _inflight.get(key) as Promise<T> | undefined;
  if (pending) { onJoin(key); return pending; } // the joiner logs the owner's fetchId
  const attempt = onOwnStart(key);
  const p = run()
    .then((r) => { _failures.delete(key); onSuccess(key); return r; }) // onSuccess: log only, cannot throw
    .catch((e) => {
      onFailure(key, attempt, e); // log only (cannot throw); the two backoff lines below are unchanged
      const count = (_failures.get(key)?.count ?? 0) + 1;
      _failures.set(key, { count, until: Date.now() + Math.min(BACKOFF_MS * 2 ** (count - 1), BACKOFF_MAX_MS) });
      throw e;
    })
    .finally(() => { _inflight.delete(key); onOwnEnd(key, attempt); });
  _inflight.set(key, p);
  return p;
}

// ─── current-season team lists ────────────────────────────────────────────────

export interface ScopeTeam { id: number; name: string; logo: string | null; league: LeagueSlug }
export interface LeagueTeamList { league: LeagueSlug; season: number; fetchedAt: string; teams: ScopeTeam[] }

/** Checks a /teams response: positive integer id, non-empty name, logo only from the API CDN; duplicates dropped. */
export function normalizeLeagueTeams(response: unknown, league: LeagueSlug): ScopeTeam[] {
  if (!Array.isArray(response)) return [];
  const seen = new Set<number>(); const out: ScopeTeam[] = [];
  for (const row of response) {
    const t = (row as { team?: { id?: unknown; name?: unknown; logo?: unknown } })?.team;
    if (!t || typeof t.id !== "number" || !Number.isInteger(t.id) || t.id <= 0 || seen.has(t.id)) continue;
    const name = typeof t.name === "string" ? t.name.trim() : "";
    if (!name) continue;
    seen.add(t.id);
    out.push({ id: t.id, name, logo: typeof t.logo === "string" && /^https:\/\/media(-\d)?\.api-sports\.io\//.test(t.logo) ? t.logo : null, league });
  }
  return out;
}

/**
 * Teams of `league` in `season` (default: the current season). Cached 24 h per league AND season, so a new
 * season never reads the previous season's list. A failed or empty answer throws and is not cached; while a
 * good list for the same league and season is still in the Data Cache, Next keeps serving it (with its own
 * fetch time) during a failed refresh. There is no fallback to TEAM_REGISTRY.
 */
export function loadLeagueTeams(league: LeagueSlug, season: number = currentFootballSeason()): Promise<LeagueTeamList> {
  const leagueId = LEAGUE_BY_SLUG[league].id;
  const path = `/teams?league=${leagueId}&season=${season}`;
  return guarded(`teams:${leagueId}:${season}`, path, () => unstable_cache(
    async (): Promise<LeagueTeamList> => {
      const a = innerStart(); // log only: stage provider → normalize → check
      try {
        const raw = await getFootballProvider().fetchLeagueTeams(leagueId, season);
        innerStage(a, "normalize");
        const teams = normalizeLeagueTeams(raw, league);
        innerStage(a, "check");
        if (!teams.length) throw new FootballApiError("api_error", path, undefined, "empty_list"); // empty list: not cached, shown as a failure
        return innerOk(a, { league, season, fetchedAt: new Date().toISOString(), teams });
      } catch (e) { innerFail(a, e); throw e; }
    },
    ["transfer-league-teams-v1", String(leagueId), String(season)],
    { revalidate: TEAM_LIST_TTL_SECONDS, tags: ["transfer-teams", `transfer-teams:${leagueId}:${season}`] },
  )());
}

export interface ScopeLists { season: number; ok: LeagueTeamList[]; failed: LeagueSlug[] }

/** Team lists for the selected league ("all" = the five), loaded in parallel; failures reported per league. */
export async function loadScopeLists(league: string, season: number = currentFootballSeason()): Promise<ScopeLists> {
  const leagues = league === "all" ? TRANSFER_LEAGUES : TRANSFER_LEAGUES.filter((l) => l === league);
  const t0 = Date.now();
  const ctx = requestLoad({ league, season }); // stores the REQUESTED scope ("all" or one league) for this page request
  const units = leagues.map((l) => newUnit(ctx.loadId, { league: l, season }));
  const res = await Promise.allSettled(leagues.map((l, i) => runUnit(units[i], () => loadLeagueTeams(l, season), false)));
  logScopeLists(ctx, units, res, t0);
  return {
    season,
    ok: res.flatMap((r) => (r.status === "fulfilled" ? [r.value] : [])),
    failed: leagues.filter((_, i) => res[i].status === "rejected"),
  };
}

/**
 * The URL team checked against the loaded lists: `selected` when it takes part, and the team value the URL
 * should hold — its canonical spelling, null when it is not in the lists, or unchanged when a list failed
 * (membership unknown; the results show the failure). A URL that already holds `team` is never redirected.
 */
export function checkTeam(lists: ScopeLists, team: string | null): { selected: ScopeTeam | null; team: string | null } {
  if (!team) return { selected: null, team: null };
  const id = teamIdOf(team);
  const selected = lists.ok.flatMap((l) => l.teams).find((t) => t.id === id) ?? null;
  if (selected) return { selected, team: teamParam(selected.id) };
  return { selected: null, team: lists.failed.length ? team : null };
}

// ─── transfers per team ───────────────────────────────────────────────────────

interface TeamTransfers { teamId: number; fetchedAt: string; items: TransferItem[]; stats: NormalizeStats }

function loadTeam(teamId: number): Promise<TeamTransfers> {
  return guarded(`transfers:${teamId}`, `/transfers?team=${teamId}`, () => unstable_cache(
    async (): Promise<TeamTransfers> => {
      const a = innerStart(); // log only: stage provider → normalize
      try {
        const raw = await getFootballProvider().fetchTeamTransfers(teamId);
        innerStage(a, "normalize");
        const { items, stats } = normalizeTeamTransfers(raw, teamId, addDays(kstToday(), -RETENTION_DAYS));
        return innerOk(a, { teamId, fetchedAt: new Date().toISOString(), items, stats });
      } catch (e) { innerFail(a, e); throw e; }
    },
    ["transfers-team-v1", String(teamId)],
    { revalidate: TRANSFER_TTL_SECONDS, tags: ["transfers", `transfers:${teamId}`] },
  )());
}

export type TransferScopeResult =
  | { status: "unavailable" }
  | { status: "ok" | "partial" | "error"; items: TransferItem[]; teams: ScopeTeam[]; failed: ScopeTeam[]; oldestFetchedAt: string | null; dropped: number };

/** Loads every team in scope (at most CONCURRENCY requests at a time) and merges the results. */
export async function loadTransferScope(teams: ScopeTeam[]): Promise<TransferScopeResult> {
  if (!transfersDataAvailable()) return { status: "unavailable" };
  const t0 = Date.now();
  const ctx = requestLoad(); // same page request → the loadId and the requested scope stored by loadScopeLists
  const units = teams.map((tm) => newUnit(ctx.loadId, { teamId: tm.id }));
  const results: (TeamTransfers | null)[] = new Array(teams.length).fill(null);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, teams.length) }, async () => {
    while (next < teams.length) {
      const i = next++;
      try { results[i] = await runUnit(units[i], () => loadTeam(teams[i].id), true); } catch { results[i] = null; }
    }
  }));
  const ok = results.filter((r): r is TeamTransfers => r !== null);
  const failed = teams.filter((_, i) => results[i] === null);
  const status = ok.length === 0 ? "error" : failed.length ? "partial" : "ok";
  logScopeTransfers(ctx, units, results, status, CONCURRENCY, t0);
  return {
    status,
    items: dedupeTransfers(ok.map((r) => r.items)),
    teams,
    failed,
    oldestFetchedAt: ok.length ? ok.map((r) => r.fetchedAt).sort()[0] : null,
    dropped: ok.reduce((n, r) => n + r.stats.noDate + r.stats.sameTeam, 0),
  };
}
