/**
 * Favourite teams and leagues for visitors, kept in this browser only (localStorage) — no account, no
 * database, no sync between devices or accounts. Only identifiers are stored (team registry keys, league
 * slugs); names are resolved from the app's own data when shown.
 *
 * Robust by design: a missing/blocked storage, corrupted JSON, unknown shapes or unexpected values never
 * throw — they read as "no favourites" (bad entries are dropped). Writes report success so the UI can say
 * when saving failed. The account-level `profiles.favorite_league` column is NOT read or written here.
 */
export const FAVORITES_KEY = "kv:favorites:v1";
export const FAVORITES_EVENT = "kv:favorites-change";
export const FAVORITES_MAX = 50;

export type FavoriteKind = "team" | "league";
export interface Favorites { teams: string[]; leagues: string[] }

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,59}$/;
const empty = (): Favorites => ({ teams: [], leagues: [] });

function cleanList(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const x of v) if (typeof x === "string" && SLUG_RE.test(x) && !out.includes(x)) out.push(x);
  return out.slice(0, FAVORITES_MAX);
}

/** Parses a stored value; anything unexpected becomes an empty list (never throws). */
export function parseFavorites(raw: string | null | undefined): Favorites {
  if (!raw) return empty();
  try {
    const v = JSON.parse(raw) as unknown;
    if (!v || typeof v !== "object" || Array.isArray(v)) return empty();
    const o = v as Record<string, unknown>;
    return { teams: cleanList(o.teams), leagues: cleanList(o.leagues) };
  } catch {
    return empty();
  }
}

function storage(): Storage | null {
  try { return typeof window !== "undefined" ? window.localStorage : null; } catch { return null; }
}

export function readFavorites(): Favorites {
  try { return parseFavorites(storage()?.getItem(FAVORITES_KEY)); } catch { return empty(); }
}

/** Saves the whole set; returns false when the browser refused (private mode, quota, blocked storage). */
export function writeFavorites(f: Favorites): boolean {
  const s = storage();
  if (!s) return false;
  try {
    s.setItem(FAVORITES_KEY, JSON.stringify({ teams: cleanList(f.teams), leagues: cleanList(f.leagues) }));
    window.dispatchEvent(new Event(FAVORITES_EVENT));
    return true;
  } catch {
    return false;
  }
}

const listOf = (f: Favorites, kind: FavoriteKind) => (kind === "team" ? f.teams : f.leagues);

export function isFavorite(f: Favorites, kind: FavoriteKind, slug: string): boolean {
  return listOf(f, kind).includes(slug);
}

/** Adds or removes one item (no duplicates); returns the new set, or null when saving failed. */
export function toggleFavorite(kind: FavoriteKind, slug: string): Favorites | null {
  if (!SLUG_RE.test(slug)) return null;
  const cur = readFavorites();
  const list = listOf(cur, kind);
  const nextList = list.includes(slug) ? list.filter((x) => x !== slug) : [...list, slug];
  if (nextList.length > FAVORITES_MAX) return null;
  const next: Favorites = kind === "team" ? { ...cur, teams: nextList } : { ...cur, leagues: nextList };
  return writeFavorites(next) ? next : null;
}

/** Subscribes to changes from this tab (custom event) and other tabs (storage event). */
export function subscribeFavorites(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => { if (e.key === null || e.key === FAVORITES_KEY) cb(); };
  window.addEventListener(FAVORITES_EVENT, cb);
  window.addEventListener("storage", onStorage);
  return () => { window.removeEventListener(FAVORITES_EVENT, cb); window.removeEventListener("storage", onStorage); };
}
