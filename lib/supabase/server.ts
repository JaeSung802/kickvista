import { createServerClient } from "@supabase/ssr";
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
