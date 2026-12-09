/**
 * Classify a Supabase / PostgREST read failure for logs and UI state — without hosts, URLs, raw messages or stacks.
 *  network  — the API could not be reached (DNS ENOTFOUND, ECONNREFUSED, ECONNRESET, "fetch failed")
 *  timeout  — the request hit the server-side time limit (lib/supabase/server.ts) or another abort
 *  db       — the API answered with an error (PostgREST / Postgres code, e.g. 42501, PGRST116)
 *  unknown  — anything else
 * `code` is a short machine code only (e.g. "ENOTFOUND", "42501"); it never contains a host name.
 */
export type SupabaseFailureKind = "network" | "timeout" | "db" | "unknown";

export function classifySupabaseError(err: unknown): { kind: SupabaseFailureKind; code: string | null } {
  if (!err || typeof err !== "object") return { kind: "unknown", code: null };
  const e = err as { message?: unknown; details?: unknown; code?: unknown; name?: unknown };
  const text = `${typeof e.name === "string" ? e.name : ""} ${typeof e.message === "string" ? e.message : ""} ${typeof e.details === "string" ? e.details : ""}`;
  if (/AbortError|TimeoutError|aborted due to timeout|operation was aborted/i.test(text)) return { kind: "timeout", code: "TIMEOUT" };
  const sys = text.match(/\b(ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH|UND_ERR_[A-Z_]+)\b/);
  if (sys) return { kind: sys[1] === "ETIMEDOUT" ? "timeout" : "network", code: sys[1] };
  if (/fetch failed|Failed to fetch|NetworkError/i.test(text)) return { kind: "network", code: null };
  if (typeof e.code === "string" && /^[A-Z0-9]{2,8}$/.test(e.code)) return { kind: "db", code: e.code };
  return { kind: "unknown", code: null };
}

/**
 * One bounded log line: "[where] read failed kind=network code=ENOTFOUND".
 * Expected connection failures (network, timeout) are handled on the page (area message), so they are logged as a
 * WARNING — still visible in the server log, but not raised as an error (in `next dev`, server console.error calls
 * surface as dev-overlay issues on every view). Database / unknown failures stay at error level.
 */
export function logSupabaseFailure(where: string, err: unknown): void {
  const { kind, code } = classifySupabaseError(err);
  const line = `[${where}] read failed kind=${kind}${code ? ` code=${code}` : ""}`;
  if (kind === "network" || kind === "timeout") console.warn(line);
  else console.error(line);
}

/**
 * A failed Supabase READ that was identified and logged (network / timeout / database answer). Pages may answer it
 * with an area message. Anything that is NOT a SupabaseReadError (a code bug, a bad data shape, …) must keep
 * propagating to the error boundary so it can be diagnosed — never be turned into "could not load".
 */
export class SupabaseReadError extends Error {
  constructor(readonly where: string, readonly kind: SupabaseFailureKind, readonly code: string | null) {
    super(`${where}: read failed (${kind})`);
    this.name = "SupabaseReadError";
  }
}
export function isSupabaseReadError(e: unknown): e is SupabaseReadError {
  return e instanceof SupabaseReadError;
}
/** Log one bounded line and return the typed error to throw. */
export function readFailure(where: string, err: unknown): SupabaseReadError {
  logSupabaseFailure(where, err);
  const { kind, code } = classifySupabaseError(err);
  return new SupabaseReadError(where, kind, code);
}
