import { createServerClient } from "@supabase/ssr";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

/** Upper bound for one server-side Supabase request (reads, auth checks). */
export const SUPABASE_SERVER_TIMEOUT_MS = 8_000;

export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Server Component — cookie writes are ignored here
          }
        },
      },
      // Next.js App Router의 fetch 데이터 캐시를 우회 — DB 변경 즉시 반영.
      // Server-side time limit: an unreachable / hanging API ends the request after SUPABASE_SERVER_TIMEOUT_MS instead of
      // holding the page; callers then show their own "could not load" state. A signal the caller passes wins. No retry here.
      global: {
        fetch: (url: RequestInfo | URL, options?: RequestInit) =>
          fetch(url, { ...options, cache: "no-store", signal: options?.signal ?? AbortSignal.timeout(SUPABASE_SERVER_TIMEOUT_MS) }),
      },
    }
  );
}

/**
 * Cookie-free anon client for public reads (no session). It does not touch cookies() and does not force no-store,
 * so pages that use it can be cached (ISR) — the page's `revalidate` bounds how stale the data gets. Only for data
 * every visitor may see: visibility filters must be in the query or RLS, never in "who is signed in".
 */
export function createPublicClient() {
  return createSupabaseClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: (url: RequestInfo | URL, options?: RequestInit) =>
        fetch(url, { ...options, signal: options?.signal ?? AbortSignal.timeout(SUPABASE_SERVER_TIMEOUT_MS) }),
    },
  });
}
