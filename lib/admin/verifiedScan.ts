/**
 * /admin/users "인증 상태" filter. Verification lives in Supabase Auth, the list in `profiles`, so the filter needs
 * BOTH complete: every Auth account (listUsers, page by page) and every profile id that matches the other filters.
 * Anything short of complete — an API error, a count that does not add up, more than the scan cap — is reported as
 * such, and the page then shows no filtered result at all (a partial result would look like the full answer).
 *
 * Before (p6): one listUsers({ perPage: 1000 }) call, so accounts after the first 1000 were silently missed, and the
 * matching ids went into one `id=in.(…)` URL, which grows past URL limits with thousands of ids.
 */
import { logSupabaseFailure } from "@/lib/supabase/errors";

export const AUTH_PAGE_SIZE = 1000;
export const AUTH_MAX_PAGES = 50; // 50,000 accounts
export const ID_PAGE_SIZE = 1000;
export const ID_MAX_PAGES = 50;

export type ScanFailure = "failed" | "incomplete" | "too_large";
export type Scan<T> = { ok: true; value: T } | { ok: false; reason: ScanFailure };

export interface AuthInfo { email: string | null; verified: boolean }

/** The part of the Auth admin API used here (supabase-js `auth.admin`). */
export interface ListUsersApi {
  listUsers(p: { page: number; perPage: number }): Promise<{
    data: { users?: Array<{ id: string; email?: string | null; email_confirmed_at?: string | null }>; total?: number } | null;
    error: unknown;
  }>;
}

/**
 * Reads every Auth account. Ends at the first short page; when the server reported a total (x-total-count), the
 * number of accounts seen must equal it. (supabase-js' `nextPage` is not used: it parses only one digit of the page.)
 */
export async function scanAuthAccounts(api: ListUsersApi, pageSize = AUTH_PAGE_SIZE, maxPages = AUTH_MAX_PAGES): Promise<Scan<Map<string, AuthInfo>>> {
  const map = new Map<string, AuthInfo>();
  let total = 0;
  for (let page = 1; page <= maxPages; page++) {
    let res: Awaited<ReturnType<ListUsersApi["listUsers"]>>;
    try { res = await api.listUsers({ page, perPage: pageSize }); }
    catch (e) { logSupabaseFailure("admin:users:listUsers", e); return { ok: false, reason: "failed" }; }
    if (res.error || !res.data || !Array.isArray(res.data.users)) {
      logSupabaseFailure("admin:users:listUsers", res.error ?? { message: "no data" });
      return { ok: false, reason: "failed" };
    }
    for (const u of res.data.users) map.set(u.id, { email: u.email ?? null, verified: !!u.email_confirmed_at });
    const t = Number(res.data.total) || 0;
    if (t > total) total = t;
    if (res.data.users.length < pageSize) {
      if (total > 0 && map.size !== total) {
        console.warn(`[admin:users] auth scan incomplete: saw ${map.size} of ${total} accounts`);
        return { ok: false, reason: "incomplete" };
      }
      return { ok: true, value: map };
    }
  }
  console.warn(`[admin:users] auth scan stopped at ${maxPages} pages (${map.size} accounts)`);
  return { ok: false, reason: "too_large" };
}

/** One page of profile ids (already filtered and ordered by the caller); `count` only asked on the first page. */
export type IdPageFetcher = (from: number, to: number, withCount: boolean) => Promise<{ ids: string[]; count: number | null }>;

/** Reads every matching profile id. The first page's exact count is the target; a different final number = incomplete. */
export async function scanProfileIds(fetchPage: IdPageFetcher, pageSize = ID_PAGE_SIZE, maxPages = ID_MAX_PAGES): Promise<Scan<string[]>> {
  const ids: string[] = [];
  let target: number | null = null;
  for (let p = 0; p < maxPages; p++) {
    let page: { ids: string[]; count: number | null };
    // Next range starts after the rows actually received (a server row limit below pageSize must not skip rows).
    try { page = await fetchPage(ids.length, ids.length + pageSize - 1, p === 0); }
    catch (e) { logSupabaseFailure("admin:users:profileIds", e); return { ok: false, reason: "failed" }; }
    if (p === 0) {
      if (page.count === null) { console.warn("[admin:users] profile id scan: no count"); return { ok: false, reason: "incomplete" }; }
      target = page.count;
    }
    ids.push(...page.ids);
    // An empty page or reaching the count ends the scan; the count decides whether it was all.
    if (page.ids.length === 0 || ids.length >= target!) {
      if (ids.length !== target || new Set(ids).size !== ids.length) {
        console.warn(`[admin:users] profile id scan incomplete: ${ids.length} of ${target}`);
        return { ok: false, reason: "incomplete" };
      }
      return { ok: true, value: ids };
    }
  }
  console.warn(`[admin:users] profile id scan stopped at ${maxPages} pages`);
  return { ok: false, reason: "too_large" };
}

/** Profile ids (in list order) whose Auth account has the wanted state. Profiles without an Auth account match neither. */
export function matchVerified(ids: string[], auth: Map<string, AuthInfo>, want: "confirmed" | "unconfirmed"): string[] {
  return ids.filter((id) => { const a = auth.get(id); return !!a && a.verified === (want === "confirmed"); });
}
