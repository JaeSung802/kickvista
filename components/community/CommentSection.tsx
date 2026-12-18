"use client";

import { useRef, useState } from "react";
import LikeButton from "@/components/community/LikeButton";
import ReportModal from "@/components/community/ReportModal";
import { createComment, createReply, deleteComment } from "@/lib/community/actions";
import type { CommentData, ReplyData, CommentRemoved, DeleteCommentError } from "@/lib/community/actions";
import { MemberName, UserAvatar, TeamTag, TitleBadge, RankLabel } from "@/components/ui/UserAvatar";
import type { AvatarLook } from "@/lib/cosmetics";
import { authorLabel } from "@/lib/community/types";
import { btnPrimary, btnSecondary, inputCls, focusRing } from "@/components/ui/kv";
import { timeAgo } from "@/lib/community/time-ago";

interface CommentSectionProps {
  postId: string;
  commentCount: number;
  locale: "ko" | "en";
  isLoggedIn?: boolean;
  /** The signed-in user's own look next to the input (left out when the profile could not be read). */
  me?: { nickname: string; border: string | null; avatar: AvatarLook | null } | null;
  initialComments?: CommentData[];
  /** Signed-in user's id: shows the delete button on their own comments. */
  currentUserId?: string | null;
}

const deleteLabels = {
  ko: {
    delete: "삭제",
    deleting: "삭제 중...",
    confirm: "이 댓글을 삭제할까요?\n삭제한 댓글은 되돌릴 수 없으며 '삭제된 댓글입니다'로 표시됩니다.",
    deleted: "삭제된 댓글입니다.",
    hidden: "숨겨진 댓글입니다.",
    errors: {
      unauthenticated: "로그인이 필요합니다. 다시 로그인해 주세요.",
      not_found: "댓글을 찾을 수 없습니다. 이미 삭제되었거나 숨겨졌을 수 있습니다.",
      unavailable: "지금은 댓글을 삭제할 수 없습니다. 잠시 후 다시 시도해 주세요.",
      failed: "댓글을 삭제하지 못했습니다. 다시 시도해 주세요.",
    } satisfies Record<DeleteCommentError, string>,
  },
  en: {
    delete: "Delete",
    deleting: "Deleting...",
    confirm: "Delete this comment?\nYou can't undo this; it will show as 'This comment was deleted.'",
    deleted: "This comment was deleted.",
    hidden: "This comment was hidden.",
    errors: {
      unauthenticated: "Please sign in again.",
      not_found: "This comment wasn't found. It may already be deleted or hidden.",
      unavailable: "Deleting comments isn't available right now. Please try again later.",
      failed: "Couldn't delete the comment. Please try again.",
    } satisfies Record<DeleteCommentError, string>,
  },
};

const actionCls = `tap rounded text-xs font-semibold transition-colors ${focusRing}`;

type OnDeleted = (commentId: string) => void;

/** Delete control for the author's own comment / reply (confirm, one request at a time). */
function DeleteCommentButton({ postId, commentId, locale, onDeleted }: { postId: string; commentId: string; locale: "ko" | "en"; onDeleted: OnDeleted }) {
  const tx = deleteLabels[locale];
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDelete() {
    if (busyRef.current) return;
    if (!window.confirm(tx.confirm)) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    try {
      const result = await deleteComment(postId, commentId);
      if (result.ok) { onDeleted(commentId); return; }
      setError(tx.errors[result.error] ?? tx.errors.failed);
    } catch {
      setError(tx.errors.failed);
    }
    busyRef.current = false;
    setBusy(false);
  }

  return (
    <>
      <button
        type="button"
        onClick={handleDelete}
        disabled={busy}
        data-testid="comment-delete"
        className={`${actionCls} ${busy ? "cursor-not-allowed text-gray-300" : "text-gray-500 hover:text-red-600"}`}
      >
        {busy ? tx.deleting : tx.delete}
      </button>
      {error && <span role="alert" className="text-xs text-red-500">{error}</span>}
    </>
  );
}

/** Placeholder for a deleted / hidden comment: no text, author or actions. */
function RemovedNote({ removed, locale, small }: { removed: CommentRemoved; locale: "ko" | "en"; small?: boolean }) {
  const tx = deleteLabels[locale];
  return (
    <p data-testid="comment-removed" className={`${small ? "text-xs" : "text-sm"} italic text-gray-400 m-0`}>
      {removed === "hidden" ? tx.hidden : tx.deleted}
    </p>
  );
}

// ─── ReplyItem ────────────────────────────────────────────────────────────────

function ReplyItem({
  reply,
  postId,
  locale,
  isLoggedIn,
  loginHref,
  currentUserId,
  onDeleted,
}: {
  reply: ReplyData;
  postId: string;
  locale: "ko" | "en";
  isLoggedIn: boolean;
  loginHref: string;
  currentUserId?: string | null;
  onDeleted: OnDeleted;
}) {
  if (reply.removed) {
    return (
      <div className="flex gap-2.5 py-3 ml-12 border-t border-gray-100" data-comment-id={reply.id}>
        <div className="w-7 h-7 rounded-full bg-gray-100 shrink-0" />
        <div className="flex-1 min-w-0 flex items-center"><RemovedNote removed={reply.removed} locale={locale} small /></div>
      </div>
    );
  }

  const isMine = !!currentUserId && reply.author.id === currentUserId;

  return (
    <div className="flex gap-2.5 py-3 ml-12 border-t border-gray-100" data-comment-id={reply.id}>
      <UserAvatar name={authorLabel(reply.author.nickname, locale === "ko")} avatar={reply.author.avatar} border={reply.author.border} size={28} />
      <div className="flex-1 min-w-0">
        <div className="flex flex-wrap items-center gap-1.5 mb-1">
          <span className="max-w-full truncate text-[13px] font-semibold text-gray-900"><MemberName name={authorLabel(reply.author.nickname, locale === "ko")} look={reply.author.nameStyle} /></span>
          <TeamTag team={reply.author.team} isKo={locale === "ko"} />
          <TitleBadge title={reply.author.title} isKo={locale === "ko"} />
          <span className="shrink-0 text-xs text-gray-500" suppressHydrationWarning>{timeAgo(reply.createdAt, locale === "ko")}</span>
        </div>
        <p className="mb-2 whitespace-pre-line break-words text-sm leading-relaxed text-gray-800">{reply.content}</p>
        <div className="flex items-center gap-3.5 flex-wrap">
          <LikeButton
            initialCount={reply.likeCount}
            postId={reply.id}
            locale={locale}
            isLoggedIn={isLoggedIn}
            loginHref={loginHref}
            variant="heart"
            size="sm"
          />
          {isMine && <DeleteCommentButton postId={postId} commentId={reply.id} locale={locale} onDeleted={onDeleted} />}
        </div>
      </div>
    </div>
  );
}

// ─── CommentItem ──────────────────────────────────────────────────────────────

function CommentItem({
  comment,
  postId,
  locale,
  isLoggedIn,
  loginHref,
  onReplyAdded,
  currentUserId,
  onDeleted,
}: {
  comment: CommentData;
  postId: string;
  locale: "ko" | "en";
  isLoggedIn: boolean;
  loginHref: string;
  onReplyAdded: (commentId: string, reply: ReplyData) => void;
  currentUserId?: string | null;
  onDeleted: OnDeleted;
}) {
  const [showReplyBox, setShowReplyBox] = useState(false);
  const [replyText, setReplyText]       = useState("");
  const [showReplies, setShowReplies]   = useState(true);
  const [submitting, setSubmitting]     = useState(false);
  const [replyError, setReplyError]     = useState<string | null>(null);

  const replies   = comment.replies ?? [];
  const isMine    = !comment.removed && !!currentUserId && comment.author.id === currentUserId;

  async function handleReplySubmit() {
    const text = replyText.trim();
    if (!text || submitting) return;
    setSubmitting(true);
    setReplyError(null);

    const result = await createReply(postId, comment.id, text);
    setSubmitting(false);

    if (result.error) {
      setReplyError(locale === "ko" ? "답글 작성에 실패했습니다." : "Failed to post reply.");
      return;
    }

    onReplyAdded(comment.id, result.reply!);
    setReplyText("");
    setShowReplyBox(false);
    setShowReplies(true);
  }

  const replyList = showReplies && replies.map((reply) => (
    <ReplyItem
      key={reply.id}
      reply={reply}
      postId={postId}
      locale={locale}
      isLoggedIn={isLoggedIn}
      loginHref={loginHref}
      currentUserId={currentUserId}
      onDeleted={onDeleted}
    />
  ));

  if (comment.removed) {
    // Keeps its place (and its replies) in the thread; no text, author or actions.
    return (
      <div className="border-b border-gray-100" data-comment-id={comment.id}>
        <div className="flex gap-3 py-4">
          <div className="w-9 h-9 rounded-full bg-gray-100 shrink-0" />
          <div className="flex-1 min-w-0 flex items-center gap-3 flex-wrap">
            <RemovedNote removed={comment.removed} locale={locale} />
            {replies.length > 0 && (
              <button onClick={() => setShowReplies((p) => !p)} className={`${actionCls} text-gray-500 hover:text-gray-900`}>
                {showReplies
                  ? (locale === "ko" ? `답글 숨기기` : `Hide replies`)
                  : (locale === "ko" ? `답글 ${replies.length}개 보기` : `Show ${replies.length} ${replies.length === 1 ? "reply" : "replies"}`)}
              </button>
            )}
          </div>
        </div>
        {replyList}
      </div>
    );
  }

  return (
    <div className="border-b border-gray-100" data-comment-id={comment.id}>
      {/* Main comment */}
      <div className="flex gap-3 py-4">
        {/* Avatar */}
        <UserAvatar name={authorLabel(comment.author.nickname, locale === "ko")} avatar={comment.author.avatar} border={comment.author.border} size={36} />

        <div className="flex-1 min-w-0">
          {/* Author row */}
          <div className="flex items-center flex-wrap gap-1.5 mb-1.5">
            <span className="text-sm font-bold text-gray-900"><MemberName name={authorLabel(comment.author.nickname, locale === "ko")} look={comment.author.nameStyle} /></span>
            <TeamTag team={comment.author.team} isKo={locale === "ko"} />
            <TitleBadge title={comment.author.title} isKo={locale === "ko"} />
            {comment.author.nickname && <RankLabel points={comment.author.points} isKo={locale === "ko"} staff={comment.author.staff} />}
            <span className="text-xs text-gray-500" suppressHydrationWarning>{timeAgo(comment.createdAt, locale === "ko")}</span>
          </div>

          {/* Content */}
          <p className="mb-2.5 whitespace-pre-line break-words text-[15px] leading-relaxed text-gray-800">{comment.content}</p>

          {/* Actions */}
          <div className="flex items-center gap-3.5 flex-wrap">
            <LikeButton
              initialCount={comment.likeCount}
              postId={comment.id}
              locale={locale}
              isLoggedIn={isLoggedIn}
              loginHref={loginHref}
              variant="heart"
              size="sm"
            />
            <button
              onClick={() => {
                if (!isLoggedIn) { window.location.href = loginHref; return; }
                setShowReplyBox((p) => !p);
              }}
              aria-expanded={showReplyBox}
              className={`${actionCls} ${showReplyBox ? "text-emerald-700" : "text-gray-500 hover:text-gray-900"}`}
            >
              {locale === "ko" ? "답글" : "Reply"}
            </button>
            {/* own comment: no report button (the server refuses it as own_content anyway) */}
            {!isMine && (
              <ReportModal
                type="comment"
                targetId={comment.id}
                locale={locale}
                isLoggedIn={isLoggedIn}
                loginHref={loginHref}
              />
            )}
            {isMine && <DeleteCommentButton postId={postId} commentId={comment.id} locale={locale} onDeleted={onDeleted} />}
            {replies.length > 0 && (
              <button
                onClick={() => setShowReplies((p) => !p)}
                className={`${actionCls} text-gray-500 hover:text-gray-900`}
              >
                {showReplies
                  ? (locale === "ko" ? `답글 숨기기` : `Hide replies`)
                  : (locale === "ko" ? `답글 ${replies.length}개 보기` : `Show ${replies.length} ${replies.length === 1 ? "reply" : "replies"}`)}
              </button>
            )}
          </div>

          {/* Inline reply box */}
          {showReplyBox && (
            <div className="mt-3">
              <textarea
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder={
                  locale === "ko"
                    ? `@${authorLabel(comment.author.nickname, true)}에게 답글...`
                    : `Reply to @${authorLabel(comment.author.nickname, false)}...`
                }
                rows={2}
                aria-label={locale === "ko" ? "답글 내용" : "Reply"}
                className={`${inputCls} resize-y leading-relaxed`}
              />
              {replyError && (
                <p className="text-xs text-red-500 mt-1">{replyError}</p>
              )}
              <div className="flex justify-end gap-2 mt-2">
                <button
                  onClick={() => { setShowReplyBox(false); setReplyText(""); setReplyError(null); }}
                  className={btnSecondary}
                >
                  {locale === "ko" ? "취소" : "Cancel"}
                </button>
                <button
                  onClick={handleReplySubmit}
                  disabled={!replyText.trim() || submitting}
                  className={btnPrimary}
                >
                  {submitting
                    ? (locale === "ko" ? "작성 중..." : "Posting...")
                    : (locale === "ko" ? "답글 작성" : "Reply")}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Replies */}
      {replyList}
    </div>
  );
}

// ─── CommentSection ───────────────────────────────────────────────────────────

type SortKey = "top" | "newest";

export default function CommentSection({
  postId,
  commentCount,
  locale,
  isLoggedIn = false,
  me = null,
  initialComments = [],
  currentUserId = null,
}: CommentSectionProps) {
  const [sortBy, setSortBy]           = useState<SortKey>("top");
  const [commentText, setCommentText] = useState("");
  const [comments, setComments]       = useState<CommentData[]>(initialComments);
  const [localCount, setLocalCount]   = useState(commentCount);
  const [submitting, setSubmitting]   = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const loginHref = `/${locale}/auth/login`;

  async function handleCommentSubmit() {
    const text = commentText.trim();
    if (!text || submitting) return;
    setSubmitting(true);
    setSubmitError(null);

    const result = await createComment(postId, text);
    setSubmitting(false);

    if (result.error) {
      setSubmitError(locale === "ko" ? "댓글 작성에 실패했습니다." : "Failed to post comment.");
      return;
    }

    setComments((prev) => [result.comment!, ...prev]);
    setLocalCount((c) => c + 1);
    setCommentText("");
  }

  // A deleted comment keeps its place (and replies) as a placeholder; the
  // comment count does not change (it counts top-level comments in any state).
  function handleDeleted(commentId: string) {
    const strip = <T extends { id: string; content: string; removed?: CommentRemoved }>(c: T): T =>
      c.id === commentId ? { ...c, content: "", removed: "deleted" } : c;
    setComments((prev) => prev.map((c) => ({ ...strip(c), replies: (c.replies ?? []).map(strip) })));
  }

  function handleReplyAdded(commentId: string, reply: ReplyData) {
    setComments((prev) =>
      prev.map((c) =>
        c.id === commentId
          ? { ...c, replies: [...(c.replies ?? []), reply] }
          : c
      )
    );
  }

  const sortedComments = [...comments].sort((a, b) => {
    if (sortBy === "top")    return b.likeCount - a.likeCount;
    if (sortBy === "newest") return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    return 0;
  });

  const sortLabel = {
    en: { top: "Top", newest: "Newest" },
    ko: { top: "추천순", newest: "최신순" },
  }[locale];

  return (
    <section className="card overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-4 border-b border-gray-100 sm:px-6">
        <h2 className="text-base font-extrabold text-gray-900">
          {locale === "ko" ? "댓글" : "Comments"} <span className="tabular-nums text-emerald-700">{localCount}</span>
        </h2>
        {/* Sort tabs */}
        <div role="group" aria-label={locale === "ko" ? "댓글 정렬" : "Sort comments"} className="flex rounded-xl bg-gray-200/70 p-0.5">
          {(["top", "newest"] as SortKey[]).map((key) => (
            <button
              key={key}
              onClick={() => setSortBy(key)}
              aria-pressed={sortBy === key}
              className={`whitespace-nowrap rounded-[10px] px-3 py-1.5 text-xs font-semibold transition-colors ${focusRing} ${
                sortBy === key ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-900"
              }`}
            >
              {sortLabel[key]}
            </button>
          ))}
        </div>
      </div>

      <div className="px-4 sm:px-6">
        {/* Comment input */}
        <div className="py-5 border-b border-gray-100">
          {isLoggedIn ? (
            <div className="flex gap-3">
              {me && <UserAvatar name={me.nickname} avatar={me.avatar} border={me.border} size={36} />}
              <div className="flex-1">
                <textarea
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder={locale === "ko" ? "댓글을 남겨보세요" : "Write a comment"}
                  rows={3}
                  aria-label={locale === "ko" ? "댓글 내용" : "Comment"}
                  className={`${inputCls} resize-y leading-relaxed`}
                />
                {submitError && (
                  <p className="text-xs text-red-500 mt-1">{submitError}</p>
                )}
                <div className="flex justify-end mt-2">
                  <button
                    onClick={handleCommentSubmit}
                    disabled={!commentText.trim() || submitting}
                    className={btnPrimary}
                  >
                    {submitting
                      ? (locale === "ko" ? "작성 중..." : "Posting...")
                      : (locale === "ko" ? "댓글 작성" : "Post Comment")}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between bg-gray-50 rounded-2xl px-5 py-4 gap-3 flex-wrap">
              <div className="flex items-center gap-3">
                <p className="text-sm text-gray-500 leading-snug">
                  {locale === "ko"
                    ? "로그인하면 댓글을 남길 수 있습니다"
                    : "Sign in to leave a comment"}
                </p>
              </div>
              <a
                href={loginHref}
                className={`${btnPrimary} shrink-0`}
              >
                {locale === "ko" ? "로그인" : "Sign In"}
              </a>
            </div>
          )}
        </div>

        {/* Comment list */}
        <div>
          {sortedComments.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-sm text-gray-500">
                {locale === "ko" ? "첫 댓글을 남겨보세요" : "Be the first to comment"}
              </p>
            </div>
          ) : (
            sortedComments.map((comment) => (
              <CommentItem
                key={comment.id}
                comment={comment}
                postId={postId}
                locale={locale}
                isLoggedIn={isLoggedIn}
                loginHref={loginHref}
                onReplyAdded={handleReplyAdded}
                currentUserId={currentUserId}
                onDeleted={handleDeleted}
              />
            ))
          )}
        </div>
      </div>
    </section>
  );
}
