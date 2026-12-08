"use client";

/**
 * "저장한 글" on /favorites: posts saved with the post page's 저장 button (lib/savedPosts.ts, this browser only).
 * Renders nothing until storage was read, and nothing when the list is empty (the favourites empty state stays as is).
 * Titles are the ones stored at save time (plain text), so a later edit or deletion of the post is not reflected.
 */
import { useEffect, useState } from "react";
import { readSavedPosts, removeSavedPost, subscribeSavedPosts, type SavedPost } from "@/lib/savedPosts";

export default function SavedPostsList({ locale }: { locale: "ko" | "en" }) {
  const isKo = locale === "ko";
  const [list, setList] = useState<SavedPost[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const sync = () => setList(readSavedPosts());
    sync();
    return subscribeSavedPosts(sync);
  }, []);

  if (!list || list.length === 0) return null;
  return (
    <section aria-labelledby="fav-posts" data-saved-posts={list.length} className="mt-6">
      <h2 id="fav-posts" className="mb-1 text-xs font-bold text-gray-500">{isKo ? `저장한 글 ${list.length}` : `Saved posts ${list.length}`}</h2>
      <p className="mb-2 text-[11px] text-gray-400">
        {isKo ? "이 브라우저에만 저장되며 계정과 동기화되지 않습니다. 제목은 저장할 때의 제목입니다." : "Stored in this browser only, not synced with your account. Titles are as they were when saved."}
      </p>
      <span role="status" aria-live="polite" className="text-xs text-red-600">{failed ? (isKo ? "이 브라우저에 저장하지 못했습니다." : "Could not save in this browser.") : ""}</span>
      <ul className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-200 bg-white">
        {list.map((p) => {
          const title = p.title || (isKo ? "(제목 없음)" : "(untitled)");
          return (
            <li key={p.id} data-saved-post={p.id} className="flex items-center gap-3 px-4 py-3">
              <a href={`/${locale}/community/post/${p.id}`} className="min-w-0 flex-1 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">
                <span className="block truncate text-sm font-semibold text-gray-900">{title}</span>
                {p.savedAt && <span className="block truncate text-xs text-gray-400">{(isKo ? "저장: " : "Saved: ") + p.savedAt.slice(0, 10)}</span>}
              </a>
              <button type="button" onClick={() => { const ok = removeSavedPost(p.id); setFailed(!ok); }}
                aria-label={isKo ? `저장 해제: ${title}` : `Remove from saved: ${title}`}
                className="shrink-0 rounded-lg border border-gray-200 px-2.5 py-1 text-xs font-semibold text-gray-500 hover:border-red-200 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">
                {isKo ? "해제" : "Remove"}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
