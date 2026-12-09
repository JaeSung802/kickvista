/**
 * Transfer Center — server log lines only (no behaviour change).
 *
 * Three JSON lines (one per console call), searchable by their `ev` value:
 *   football-fetch   one per provider request attempt for /transfers?team= and /teams?league= (real.ts apiFetch)
 *   transfer-team    one per team load in a Transfer Center scope (+ one `bg:true` line per background refresh)
 *   transfer-scope   one summary per team-list load (`phase:"lists"`) and per transfer load (`phase:"transfers"`)
 *
 * Linking: loadId (one random UUID per page request) → teamKey `${loadId}:${teamId}` → fetchId (a short random id
 * made each time the app sends a provider request; it records the app's attempt, not that the provider received it).
 * The ids travel in an AsyncLocalStorage store, so no function signature or return value changes. Loads that join
 * a request already in flight share its attempt object and therefore log the same fetchId.
 *
 * Safety: every exported hook runs inside `quiet`, and every value a log line needs is computed there (real.ts passes
 * callbacks, not values). An exception while logging is dropped; it never replaces a load's result, its error object
 * or the backoff that guarded sets.
 *
 * Never logged: the API key or any request header, cookies, IPs, user data, response bodies, player or team names,
 * provider error messages. Provider `errors` are reported only as allow-listed classes (own keys of ERROR_CLASS),
 * network errors only as a code matching /^[A-Z][A-Z0-9_]+$/ (else "other"), exception names only as identifiers.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { cache } from "react";
import { FootballApiError } from "./provider/errors";
import { LEAGUE_BY_SLUG } from "./constants";

// ─── safety ───────────────────────────────────────────────────────────────────

/** Runs a log-only step; any exception inside is dropped and `fallback` returned. */
function quiet<T>(fallback: T, f: () => T): T { try { return f(); } catch { return fallback; } }

// ─── ids + request context ────────────────────────────────────────────────────

const newFetchId = (): string => crypto.randomUUID().replace(/-/g, "").slice(0, 12);

/** Per page request (React request cache): one loadId, plus the scope the page asked loadScopeLists for. */
export interface RequestCtx { loadId: string | null; league: string | null; season: number | null }
const requestCtx = cache((): RequestCtx => ({ loadId: crypto.randomUUID(), league: null, season: null }));
/** loadScopeLists passes the requested scope (`league` exactly as requested, e.g. "all"); loadTransferScope reads it back. */
export function requestLoad(scope?: { league: string; season: number }): RequestCtx {
  return quiet<RequestCtx>({ loadId: null, league: null, season: null }, () => {
    const r = requestCtx();
    if (scope) { r.league = scope.league; r.season = scope.season; }
    return r;
  });
}
const leagueIdOf = (league: string | undefined): number | null =>
  quiet(null, () => (league ? LEAGUE_BY_SLUG[league as keyof typeof LEAGUE_BY_SLUG]?.id ?? null : null));

// ─── store ────────────────────────────────────────────────────────────────────

export type Outcome = "hit" | "fetched" | "skip_backoff" | "shared_inflight" | "fail_fetch" | "fail_normalize" | "fail_empty" | "fail_other";
export type Stage = "guard" | "provider" | "normalize" | "check" | "cache";
interface Classified { outcome: Outcome; kind: string | null; stage: Stage | null; errName: string | null }
export interface BackoffInfo { count: number; retryAfterMs: number; prevOutcome: Outcome | null; prevKind: string | null }

/** One provider attempt behind a guarded load: written by the inner cache function and by apiFetch. */
export interface Attempt {
  owner: Unit;
  fetchId: string | null;
  inner: null | { t0: number; stage: Stage; done: boolean; ok: boolean; value?: unknown; error?: unknown; cls?: Classified; ms?: number };
  settled: boolean;   // the outer (cached) call has settled
  stale: boolean;     // it settled with a value other than the inner result → cache value shown, inner = background refresh
  bgLogged: boolean;
}

/** One team (or one league list) load inside a scope. */
export interface Unit {
  loadId: string | null;
  teamId?: number;
  league?: string; season?: number;
  t0: number;
  via: "own" | "joined" | "backoff" | null;
  attempt: Attempt | null;
  backoff: BackoffInfo | null;
  record?: UnitRecord;
}
export interface UnitRecord extends Classified { fetchId: string | null; shared: Outcome | null; backoff: BackoffInfo | null; bgRefresh: boolean; ms: number }

const als = new AsyncLocalStorage<Unit>();
const currentUnit = (): Unit | undefined => als.getStore();

export function newUnit(loadId: string | null, ids: Pick<Unit, "teamId" | "league" | "season">): Unit {
  return { loadId, ...ids, t0: Date.now(), via: null, attempt: null, backoff: null };
}
const blankUnit = (): Unit => ({ loadId: null, t0: 0, via: null, attempt: null, backoff: null });

// ─── output ───────────────────────────────────────────────────────────────────

function emit(level: "log" | "warn", line: Record<string, unknown>): void {
  try { console[level](JSON.stringify(line)); } catch { /* logging never breaks a load */ }
}
const NAME_RE = /^[A-Za-z][A-Za-z0-9_$]{0,40}$/;
export const errNameOf = (e: unknown): string => quiet("other", () => {
  const n = (e as { name?: unknown } | null)?.name;
  return typeof n === "string" && NAME_RE.test(n) ? n : "other";
});
const NET_RE = /^[A-Z][A-Z0-9_]{1,40}$/;
export const netCodeOf = (e: unknown): string => quiet("other", () => {
  const c = (e as { cause?: { code?: unknown } } | null)?.cause?.code;
  return typeof c === "string" && NET_RE.test(c) ? c : "other";
});

// ─── classification ───────────────────────────────────────────────────────────

/** Provider failure kind for the log (the thrown kind is unchanged; `detail` only splits parse into json / shape). */
export function fetchKindOf(e: FootballApiError): string {
  if (e.detail === "empty_list") return "empty_list";
  if (e.kind === "parse") return e.detail === "shape" ? "shape" : "parse_json";
  return e.kind;
}
function classifyInner(stage: Stage, e: unknown): Classified {
  if (stage === "normalize") return { outcome: "fail_normalize", kind: null, stage, errName: errNameOf(e) };
  if (e instanceof FootballApiError) {
    if (e.detail === "empty_list") return { outcome: "fail_empty", kind: "empty_list", stage, errName: null };
    return { outcome: "fail_fetch", kind: fetchKindOf(e), stage, errName: null };
  }
  return { outcome: "fail_other", kind: null, stage, errName: errNameOf(e) };
}
/** How a settled outer call came about, from the attempt behind it. */
function classifyOuter(a: Attempt | null, ok: boolean, valueOrError: unknown): Classified {
  const inner = a?.inner;
  if (ok) {
    if (inner?.done && inner.ok && inner.value === valueOrError) return { outcome: "fetched", kind: null, stage: null, errName: null };
    return { outcome: "hit", kind: null, stage: null, errName: null };
  }
  if (inner?.done && !inner.ok && inner.error === valueOrError && inner.cls) return inner.cls;
  return { outcome: "fail_other", kind: null, stage: "cache", errName: errNameOf(valueOrError) };
}

// ─── guarded (backoff / in-flight) hooks ──────────────────────────────────────

const _attempts = new Map<string, Attempt>();
/** Why the last failure of a key happened (log only; guarded's own _failures map is untouched). Cleared on success. */
const _lastFailure = new Map<string, { outcome: Outcome; kind: string | null }>();

export function onBackoff(key: string, failed: { count: number; until: number }): void {
  quiet(undefined, () => {
    const u = currentUnit(); if (!u) return;
    const last = _lastFailure.get(key);
    u.via = "backoff";
    u.backoff = { count: failed.count, retryAfterMs: failed.until - Date.now(), prevOutcome: last?.outcome ?? null, prevKind: last?.kind ?? null };
  });
}
export function onJoin(key: string): void {
  quiet(undefined, () => { const u = currentUnit(); if (!u) return; u.via = "joined"; u.attempt = _attempts.get(key) ?? null; });
}
/** Called right before guarded runs its own request; the attempt is shared with later joiners of the same key. */
export function onOwnStart(key: string): Attempt {
  const a: Attempt = { owner: blankUnit(), fetchId: null, inner: null, settled: false, stale: false, bgLogged: false };
  quiet(undefined, () => { const u = currentUnit(); if (u) { a.owner = u; u.via = "own"; u.attempt = a; } _attempts.set(key, a); });
  return a;
}
export function onOwnEnd(key: string, a: Attempt): void {
  quiet(undefined, () => { if (_attempts.get(key) === a) _attempts.delete(key); });
}
export function onFailure(key: string, a: Attempt, e: unknown): void {
  quiet(undefined, () => { const c = classifyOuter(a, false, e); _lastFailure.set(key, { outcome: c.outcome, kind: c.kind }); });
}
/** Same moment guarded clears its _failures entry after a success: drop the log-only failure note too. */
export function onSuccess(key: string): void {
  quiet(undefined, () => { _lastFailure.delete(key); });
}

// ─── inner cache function hooks ───────────────────────────────────────────────

export function innerStart(): Attempt | null {
  return quiet(null, () => {
    const a = currentUnit()?.attempt ?? null;
    if (a) a.inner = { t0: Date.now(), stage: "provider", done: false, ok: false };
    return a;
  });
}
export function innerStage(a: Attempt | null, stage: Stage): void { quiet(undefined, () => { if (a?.inner) a.inner.stage = stage; }); }
export function innerOk<T>(a: Attempt | null, value: T): T {
  quiet(undefined, () => { if (a?.inner) { Object.assign(a.inner, { done: true, ok: true, value, ms: Date.now() - a.inner.t0 }); maybeLogBg(a); } });
  return value;
}
export function innerFail(a: Attempt | null, e: unknown): void {
  quiet(undefined, () => { if (a?.inner) { Object.assign(a.inner, { done: true, ok: false, error: e, cls: classifyInner(a.inner.stage, e), ms: Date.now() - a.inner.t0 }); maybeLogBg(a); } });
}

/** A refresh that ran after the cache value was already returned (stale entry): its own line, `bg:true`. Called only inside quiet. */
function maybeLogBg(a: Attempt): void {
  if (!a.settled || !a.stale || !a.inner?.done || a.bgLogged) return;
  a.bgLogged = true;
  const cls = a.inner.ok ? { outcome: "fetched" as Outcome, kind: null, stage: null, errName: null } : a.inner.cls!;
  const u = a.owner; const fail = !a.inner.ok;
  if (u.teamId !== undefined) {
    emit(fail ? "warn" : "log", { ev: "transfer-team", bg: true, teamKey: `${u.loadId}:${u.teamId}`, teamId: u.teamId, fetchId: a.fetchId,
      ...cls, shared: null, backoff: null, ms: a.inner.ms });
  } else {
    emit(fail ? "warn" : "log", { ev: "transfer-scope", phase: "lists", bg: true, loadId: u.loadId, league: u.league, leagueId: leagueIdOf(u.league),
      season: u.season, at: new Date().toISOString(), fetchId: a.fetchId, ...cls, ms: a.inner.ms });
  }
}

// ─── unit run + record ────────────────────────────────────────────────────────

/** Runs one team/list load inside its own store and returns its exact result or error; when it settles, records (and logs) it. */
export function runUnit<T>(unit: Unit, fn: () => Promise<T>, logTeamLine: boolean): Promise<T> {
  const settle = (ok: boolean, v: unknown) => quiet(undefined, () => {
    const a = unit.attempt;
    let cls: Classified;
    if (unit.via === "backoff") cls = { outcome: "skip_backoff", kind: null, stage: "guard", errName: null };
    else {
      cls = classifyOuter(a, ok, v);
      if (unit.via === "own" && a && !a.settled) { a.settled = true; a.stale = ok && cls.outcome === "hit" && !!a.inner; maybeLogBg(a); }
    }
    // fetchId of the request this load waited for: none for a backoff skip, and none when the cache value was shown
    // (a background refresh then logs its own bg:true line with its fetchId; bgRefresh marks that it started).
    const waited = unit.via === "own" || unit.via === "joined" ? a : null;
    const fetchId = waited && !waited.stale ? waited.fetchId : null;
    const bgRefresh = !!waited?.stale;
    const rec: UnitRecord = unit.via === "joined"
      ? { outcome: "shared_inflight", kind: cls.kind, stage: cls.stage, errName: cls.errName, fetchId, shared: cls.outcome, backoff: null, bgRefresh, ms: Date.now() - unit.t0 }
      : { ...cls, fetchId, shared: null, backoff: unit.backoff, bgRefresh, ms: Date.now() - unit.t0 };
    unit.record = rec;
    if (logTeamLine && unit.teamId !== undefined) {
      emit(ok ? "log" : "warn", { ev: "transfer-team", bg: false, teamKey: `${unit.loadId}:${unit.teamId}`, teamId: unit.teamId, fetchId: rec.fetchId,
        outcome: rec.outcome, kind: rec.kind, stage: rec.stage, errName: rec.errName, shared: rec.shared, backoff: rec.backoff, bgRefresh, ms: rec.ms });
    }
  });
  return als.run(unit, fn).then((v) => { settle(true, v); return v; }, (e) => { settle(false, e); throw e; });
}

// ─── summaries (all values computed inside quiet) ─────────────────────────────

const countBy = (recs: (UnitRecord | undefined)[]) => {
  const c: Record<string, number> = {};
  for (const r of recs) { const k = r?.outcome ?? "unknown"; c[k] = (c[k] ?? 0) + 1; }
  return c;
};

export function logScopeLists(ctx: RequestCtx, units: Unit[], settled: PromiseSettledResult<unknown>[], t0: number): void {
  quiet(undefined, () => {
    const okFlags = settled.map((r) => r.status === "fulfilled");
    emit(okFlags.every(Boolean) ? "log" : "warn", {
      ev: "transfer-scope", phase: "lists", bg: false, loadId: ctx.loadId, league: ctx.league, season: ctx.season, at: new Date(t0).toISOString(),
      lists: units.length, byOutcome: countBy(units.map((u) => u.record)),
      failed: units.flatMap((u, i) => (okFlags[i] ? [] : [{ league: u.league, outcome: u.record?.outcome ?? null, kind: u.record?.kind ?? null }])),
      units: units.map((u) => ({ league: u.league, leagueId: leagueIdOf(u.league), fetchId: u.record?.fetchId ?? null, outcome: u.record?.outcome ?? null,
        kind: u.record?.kind ?? null, stage: u.record?.stage ?? null, errName: u.record?.errName ?? null, shared: u.record?.shared ?? null,
        backoff: u.record?.backoff ?? null, bgRefresh: u.record?.bgRefresh ?? false, ms: u.record?.ms ?? null })),
      ms: Date.now() - t0,
    });
  });
}

/** `league` / `season` come from the request context set by loadScopeLists (the requested scope, e.g. "all"), never from the teams. */
export function logScopeTransfers(ctx: RequestCtx, units: Unit[], results: readonly unknown[], status: string, concurrency: number, t0: number): void {
  quiet(undefined, () => {
    emit(status === "ok" ? "log" : "warn", {
      ev: "transfer-scope", phase: "transfers", bg: false, loadId: ctx.loadId, league: ctx.league, season: ctx.season, at: new Date(t0).toISOString(),
      teams: units.length, status, byOutcome: countBy(units.map((u) => u.record)),
      failed: units.flatMap((u, i) => (results[i] !== null ? [] : [{ teamId: u.teamId, outcome: u.record?.outcome ?? null, kind: u.record?.kind ?? null }])),
      ms: Date.now() - t0, concurrency,
    });
  });
}

// ─── provider request line (real.ts) ──────────────────────────────────────────

/** Allow-list of provider `errors` keys (lower-cased). Only OWN keys count: constructor, __proto__, toString… → "other". */
const ERROR_CLASS: Record<string, string> = {
  token: "auth", requests: "quota_day", ratelimit: "rate_minute", plan: "plan", access: "plan", subscription: "plan",
  team: "param", league: "param", season: "param", required: "param", parameters: "param",
};
/** Classes of a provider `errors` value, from its keys only (values are never read). */
export function errorClassesOf(errors: unknown): string[] {
  return quiet(["other"], () => {
    const keys = Array.isArray(errors) ? errors.map(() => "") : errors && typeof errors === "object" ? Object.keys(errors) : [];
    return [...new Set(keys.map((k) => { const lk = k.toLowerCase(); return Object.hasOwn(ERROR_CLASS, lk) ? ERROR_CLASS[lk] : "other"; }))].sort();
  });
}
const intHeader = (h: Headers, name: string): number | null => { const v = h.get(name); return v !== null && /^\d{1,9}$/.test(v.trim()) ? Number(v.trim()) : null; };

export interface FetchTrace { fetchId: string; unit: Unit | undefined; attempt: Attempt | null; ids: Record<string, number | null>; startedAt: string; t0: number; msHeaders: number | null; rl: { day: number | null; minute: number | null } | null; status: number | null }

/** Ids from a traced path (/transfers?team= or /teams?league=&season=); null for every other path. */
function tracedIds(path: string): Record<string, number | null> | null {
  const [p, q = ""] = path.split("?");
  const sp = new URLSearchParams(q);
  const num = (k: string) => { const v = sp.get(k); return v && /^\d{1,9}$/.test(v) ? Number(v) : null; };
  if (p === "/transfers" && sp.has("team")) return { teamId: num("team") };
  if (p === "/teams" && sp.has("league")) return { leagueId: num("league"), season: num("season") };
  return null;
}

/** Process-memory dedup hit in apiFetch: no request sent. */
export function fetchMemoHit(path: string): void {
  quiet(undefined, () => {
    const ids = tracedIds(path); if (!ids) return;
    emit("log", { ev: "football-fetch", fetchId: null, loadId: currentUnit()?.loadId ?? null, ...ids, bg: null, startedAt: new Date().toISOString(), outcome: "process_cache" });
  });
}
export function fetchStart(path: string): FetchTrace | null {
  return quiet(null, () => {
    const ids = tracedIds(path); if (!ids) return null;
    const unit = currentUnit(); const attempt = unit?.attempt ?? null;
    const fetchId = newFetchId();
    if (attempt) attempt.fetchId = fetchId;
    return { fetchId, unit, attempt, ids, startedAt: new Date().toISOString(), t0: Date.now(), msHeaders: null, rl: null, status: null };
  });
}
export function fetchHeaders(tr: FetchTrace | null, res: Response): void {
  if (!tr) return;
  quiet(undefined, () => {
    tr.msHeaders = Date.now() - tr.t0; tr.status = res.status;
    tr.rl = { day: intHeader(res.headers, "x-ratelimit-requests-remaining"), minute: intHeader(res.headers, "x-ratelimit-remaining") };
  });
}
export interface FetchEnd { outcome: string; bytes?: number | null; netCode?: string | null; errorClass?: string[] | null; results?: number | null; requestNotAborted?: boolean }
/** `make` builds the line's values; it runs here, inside quiet — so real.ts never computes a log value outside protection. */
export function fetchEnd(tr: FetchTrace | null, make: () => FetchEnd): void {
  if (!tr) return;            // untraced path: `make` is never called
  quiet(undefined, () => {
    const end = make(); const a = tr.attempt;
    emit(end.outcome === "ok" ? "log" : "warn", {
      ev: "football-fetch", fetchId: tr.fetchId, loadId: tr.unit?.loadId ?? null, ...tr.ids, bg: a ? a.settled && a.stale : null,
      startedAt: tr.startedAt, msHeaders: tr.msHeaders, msTotal: Date.now() - tr.t0, status: tr.status, bytes: end.bytes ?? null,
      outcome: end.outcome, netCode: end.netCode ?? null, errorClass: end.errorClass ?? null, results: end.results ?? null, rl: tr.rl,
      requestNotAborted: end.requestNotAborted ?? false,
    });
  });
}
