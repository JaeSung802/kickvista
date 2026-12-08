"use client";

/**
 * Post like (▲ upvote): optimistic, confirmed by the server action; a failure rolls back AND says so.
 * Comment likes ("heart"): there is no comment-like storage, so the count is shown read-only — the previous
 * client-only toggle changed the number without saving anything (WORKLOG #50).
 */
import { useRef, useState } from "react";
import { togglePostLike } from "@/lib/community/actions";

interface LikeButtonProps {
  initialCount: number;
  initialLiked?: boolean;
  postId: string;
  locale: "ko" | "en";
  /** Pass false when user is not logged in — click redirects to login */
  isLoggedIn?: boolean;
  loginHref?: string;
  /** "upvote" = ▲ arrow style (post-level), "heart" = read-only count (per-comment) */
  variant?: "upvote" | "heart";
  size?: "sm" | "md";
  /** When given, the like reports its outcome here (the caller shows the message) instead of its own status line. */
  onResult?: (r: "ok" | "error") => void;
}

export default function LikeButton({
  initialCount,
  initialLiked = false,
  postId,
  locale,
  isLoggedIn = false,
  loginHref,
  variant = "upvote",
  size = "md",
  onResult,
}: LikeButtonProps) {
  const [liked,   setLiked]   = useState(initialLiked);
  const [count,   setCount]   = useState(initialCount);
  const [pending, setPending] = useState(false);
  const [failed,  setFailed]  = useState(false);
  // Blocks a second click in the same tick, before `pending` re-renders.
  const busyRef = useRef(false);
  const isSm = size === "sm";
  const isKo = locale === "ko";
  const countLabel = count >= 1000 ? `${(count / 1000).toFixed(1)}k` : count;

  if (variant === "heart") {
    return (
      <span data-comment-likes={count} className={`inline-flex shrink-0 items-center gap-1 text-gray-400 ${isSm ? "text-[11px]" : "text-xs"}`}
        aria-label={isKo ? `좋아요 ${count}` : `${count} likes`} title={isKo ? "댓글 좋아요는 아직 누를 수 없습니다" : "Comment likes are read-only for now"}>
        <span aria-hidden="true">♡</span>{countLabel}
      </span>
    );
  }

  async function handleClick() {
    if (!isLoggedIn) {
      if (loginHref) window.location.href = loginHref;
      return;
    }
    if (pending || busyRef.current) return;
    busyRef.current = true;
    setPending(true);
    setFailed(false);
    const prevLiked = liked;
    const prevCount = count;
    setLiked(!prevLiked);
    setCount(prevLiked ? prevCount - 1 : prevCount + 1);
    let ok = false;
    try {
      const result = await togglePostLike(postId);
      if (!result.error) {
        const nowLiked = result.liked!;
        setLiked(nowLiked);
        // count null: saved, but the new total was not read → previous count ± 1 from the confirmed state
        setCount(typeof result.count === "number" ? result.count : prevCount + (nowLiked === prevLiked ? 0 : nowLiked ? 1 : -1));
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok) { setLiked(prevLiked); setCount(prevCount); setFailed(true); }
    onResult?.(ok ? "ok" : "error");
    busyRef.current = false;
    setPending(false);
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={handleClick}
        disabled={pending}
        aria-pressed={liked}
        aria-label={isKo ? `추천 ${count}` : `Like, ${count}`}
        data-like-button=""
        className={`inline-flex shrink-0 items-center rounded-lg border font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 disabled:opacity-70 ${
          isSm ? "gap-1 px-3 py-1.5 text-xs" : "gap-1.5 px-4 py-2 text-[13px]"} ${
          liked ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-gray-200 bg-white text-gray-600 hover:border-gray-300 hover:text-gray-800"}`}
      >
        <span aria-hidden="true">▲</span>
        <span>{countLabel}</span>
        {!isSm && <span>{isKo ? "추천" : "Like"}</span>}
      </button>
      {!onResult && (
        <span role="status" aria-live="polite" data-like-status={failed ? "error" : ""} className="text-[11px] text-red-600">
          {failed ? (isKo ? "추천하지 못했습니다. 다시 시도해 주세요." : "Could not save your like. Please try again.") : ""}
        </span>
      )}
    </span>
  );
}
