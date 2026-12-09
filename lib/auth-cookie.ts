/**
 * Browser-side: is there a Supabase session cookie? (@supabase/ssr cookies are readable, not httpOnly.)
 * Cached pages use it to skip per-user API calls for signed-out visitors. A present cookie is not proof of
 * a valid session — the API still checks it.
 */
export function hasAuthCookie(): boolean {
  return /(?:^|;\s*)sb-[^=;]*-auth-token(?:\.\d+)?=/.test(document.cookie);
}
