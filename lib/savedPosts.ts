/**
 * Posts saved with the post page's "저장" button — in THIS browser only (localStorage), like lib/favorites.ts.
 * Not synced with the account. Never throws: blocked / full / corrupted storage reads as empty, a failed write
 * returns null so the button can say so. Before this, the button only toggled screen state (saved nothing).
 */
export const SAVED_POSTS_KEY = "kv:saved-posts:v1";
export const SAVED_POSTS_EVENT = "kv:saved-posts-change";
export const SAVED_POSTS_MAX = 100;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface SavedPost { id: string; title: string; savedAt: string }

function storage(): Storage | null {
  try { return typeof window !== "undefined" ? window.localStorage : null; } catch { return null; }
}

export function parseSavedPosts(raw: string | null): SavedPost[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw);
    if (!Array.isArray(v)) return [];
    const seen = new Set<string>(); const out: SavedPost[] = [];
    for (const x of v) {
      if (!x || typeof x !== "object") continue;
      const id = (x as SavedPost).id, title = (x as SavedPost).title, savedAt = (x as SavedPost).savedAt;
      if (typeof id !== "string" || !UUID_RE.test(id) || seen.has(id)) continue;
      seen.add(id);
      out.push({ id, title: typeof title === "string" ? title.slice(0, 200) : "", savedAt: typeof savedAt === "string" ? savedAt : "" });
      if (out.length >= SAVED_POSTS_MAX) break;
    }
    return out;
  } catch { return []; }
}

export function readSavedPosts(): SavedPost[] {
  const s = storage(); if (!s) return [];
  try { return parseSavedPosts(s.getItem(SAVED_POSTS_KEY)); } catch { return []; }
}

function write(list: SavedPost[]): boolean {
  const s = storage(); if (!s) return false;
  try {
    s.setItem(SAVED_POSTS_KEY, JSON.stringify(list.slice(0, SAVED_POSTS_MAX)));
    try { window.dispatchEvent(new Event(SAVED_POSTS_EVENT)); } catch {}
    return true;
  } catch { return false; }
}

export function isPostSaved(id: string): boolean { return readSavedPosts().some((p) => p.id === id); }

/** Adds or removes the post. Returns the new saved state, or null when it could not be stored / the id is invalid. */
export function toggleSavedPost(id: string, title: string): boolean | null {
  if (!UUID_RE.test(id)) return null;
  const list = readSavedPosts();
  const on = list.some((p) => p.id === id);
  const next = on ? list.filter((p) => p.id !== id) : [{ id, title: title.slice(0, 200), savedAt: new Date().toISOString() }, ...list];
  return write(next) ? !on : null;
}

export function removeSavedPost(id: string): boolean { return write(readSavedPosts().filter((p) => p.id !== id)); }

export function subscribeSavedPosts(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => { if (e.key === SAVED_POSTS_KEY) cb(); };
  window.addEventListener(SAVED_POSTS_EVENT, cb); window.addEventListener("storage", onStorage);
  return () => { window.removeEventListener(SAVED_POSTS_EVENT, cb); window.removeEventListener("storage", onStorage); };
}
