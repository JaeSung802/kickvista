"use client";

/**
 * Post actions: like (server, LikeButton) · save (this browser, lib/savedPosts.ts — listed on /favorites) ·
 * share (copy link; says so when copying is not possible) · report (ReportModal; hidden for the author).
 * Every action reports failure instead of pretending it worked.
 */
import { useEffect, useState } from "react";
import LikeButton from "@/components/community/LikeButton";
import ReportModal from "@/components/community/ReportModal";
import { isPostSaved, subscribeSavedPosts, toggleSavedPost } from "@/lib/savedPosts";

interface PostActionsProps {
  postId: string;
  /** used for the saved-posts list */
  title?: string;
  likeCount: number;
  isLikedByUser?: boolean;
  isLoggedIn: boolean;
  /** True when the signed-in user wrote this post — hides the report button */
  isAuthor?: boolean;
  locale: "ko" | "en";
}

const btn = "inline-flex items-center gap-1.5 rounded-lg border px-4 py-2 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600";

export default function PostActions({ postId, title = "", likeCount, isLikedByUser = false, isLoggedIn, isAuthor = false, locale }: PostActionsProps) {
  const isKo = locale === "ko";
  const [saved, setSaved] = useState<boolean | null>(null); // null until the browser storage was read (SSR = neutral)
  // one status line under the row for every action (src = which action wrote it)
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string; src: "like" | "save" | "share" } | null>(null);
  const loginHref = `/${locale}/auth/login`;

  useEffect(() => {
    const sync = () => setSaved(isPostSaved(postId));
    sync();
    return subscribeSavedPosts(sync);
  }, [postId]);

  function handleSave() {
    const next = toggleSavedPost(postId, title);
    if (next === null) { setMsg({ kind: "error", src: "save", text: isKo ? "이 브라우저에 저장하지 못했습니다." : "Could not save in this browser." }); return; }
    setSaved(next);
    setMsg({ kind: "ok", src: "save", text: next ? (isKo ? "이 브라우저에 저장했습니다(즐겨찾기 화면에서 보기)." : "Saved in this browser (see Favourites).") : (isKo ? "저장을 해제했습니다." : "Removed from saved.") });
  }

  function handleLike(r: "ok" | "error") {
    if (r === "error") setMsg({ kind: "error", src: "like", text: isKo ? "추천하지 못했습니다. 다시 시도해 주세요." : "Could not save your like. Please try again." });
    else setMsg((m) => (m?.src === "like" ? null : m));
  }

  async function handleShare() {
    const url = window.location.href;
    try {
      if (!navigator.clipboard?.writeText) throw new Error("no clipboard");
      await navigator.clipboard.writeText(url);
      setMsg({ kind: "ok", src: "share", text: isKo ? "링크를 복사했습니다." : "Link copied." });
    } catch {
      // Copying can be refused (permissions, insecure context): say so and show the address to copy by hand.
      setMsg({ kind: "error", src: "share", text: (isKo ? "링크를 복사하지 못했습니다. 주소를 직접 복사해 주세요: " : "Could not copy the link. Copy this address: ") + url });
    }
  }

  return (
    <div data-post-actions="" className="flex flex-col gap-2 border-t border-gray-100 px-5 py-5 sm:px-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <LikeButton initialCount={likeCount} initialLiked={isLikedByUser} postId={postId} locale={locale} isLoggedIn={isLoggedIn} loginHref={loginHref} variant="upvote" size="md" onResult={handleLike} />
          <button type="button" onClick={handleSave} disabled={saved === null} aria-pressed={saved === true} data-save-button=""
            className={`${btn} ${saved ? "border-amber-200 bg-amber-50 text-amber-700" : "border-gray-200 bg-white text-gray-600 hover:border-gray-300 hover:text-gray-800"} disabled:opacity-60`}>
            <span aria-hidden="true">🔖</span>{saved ? (isKo ? "저장됨" : "Saved") : (isKo ? "저장" : "Save")}
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button type="button" onClick={handleShare} data-share-button="" className={`${btn} border-gray-200 bg-white text-gray-600 hover:border-gray-300 hover:text-gray-800`}>
            <span aria-hidden="true">🔗</span>{isKo ? "공유" : "Share"}
          </button>
          {!isAuthor && <ReportModal type="post" targetId={postId} locale={locale} isLoggedIn={isLoggedIn} loginHref={loginHref} trigger="button" />}
        </div>
      </div>
      <p role="status" aria-live="polite" data-post-action-status={msg?.kind ?? ""} data-like-status={msg?.src === "like" ? msg.kind : ""} className={`min-h-[1rem] break-all text-xs ${msg?.kind === "error" ? "text-red-600" : "text-emerald-700"}`}>
        {msg?.text ?? ""}
      </p>
    </div>
  );
}
