"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createPost, updatePost, type EditablePost, type OwnPostError } from "@/lib/community/actions";
import { UserAvatar } from "@/components/ui/UserAvatar";
import type { AvatarLook } from "@/lib/cosmetics";
import { btnPrimary, btnSecondary, inputCls, focusRing } from "@/components/ui/kv";
import { USER_POST_CATEGORIES, type PostCategory } from "@/lib/community/types";

interface WritePostFormProps {
  locale: "ko" | "en";
  userNickname: string;
  userBorder?: string | null;
  userAvatar?: AvatarLook | null;
  teamSlug?: string | null;
  leagueSlug?: string | null;
  backHref?: string;
  isAdmin?: boolean;
  initialCategory?: string | null;
  /** Edit mode: the author's own post (title, content, category and tags only). */
  editPost?: EditablePost;
}

const CATEGORY_META: Record<PostCategory, { labelEn: string; labelKo: string }> = {
  "match-discussion": { labelEn: "Match Discussion", labelKo: "경기 토론" },
  "transfer-news":    { labelEn: "Transfer News",    labelKo: "이적 뉴스" },
  "tactics":          { labelEn: "Tactics",          labelKo: "전술 분석" },
  "highlights":       { labelEn: "Highlights",       labelKo: "하이라이트" },
  "predictions":      { labelEn: "Predictions",      labelKo: "예측" },
  "general":          { labelEn: "General",          labelKo: "일반" },
  "notice":           { labelEn: "Notice",           labelKo: "공지사항" },
};

const BASE_CATEGORIES = USER_POST_CATEGORIES;

const labels = {
  en: {
    categoryLabel: "Category",
    titleLabel: "Title",
    titlePlaceholder: "What's on your mind? (5–120 characters)",
    contentLabel: "Content",
    contentPlaceholder: "Share your analysis, opinion, or news...",
    tagsLabel: "Tags",
    tagsPlaceholder: "e.g. Arsenal, Premier League (comma-separated)",
    submit: "Publish",
    cancel: "Cancel",
    charCount: "characters",
    required: "This field is required",
    successTitle: "Published",
    successBody: "Your post is now live in the community.",
    viewPost: "View Post",
    backToCommunity: "Back to Community",
    guidelines: "Posting Guidelines",
    guidelineItems: [
      "Be respectful and constructive",
      "Stay on topic — football related only",
      "No spam, no self-promotion links",
      "Cite sources for factual claims",
      "English or Korean only",
    ],
    serverError: "Failed to publish. Please try again.",
    editSubmit: "Save Changes",
    editSaving: "Saving...",
    editErrors: {
      unauthenticated: "Please sign in again.",
      forbidden: "You can't edit this post.",
      not_found: "This post wasn't found. It may have been deleted.",
      invalid: "Check the title (5–120 characters), content (20+ characters) and category.",
      unavailable: "Editing isn't available right now. Please try again later.",
      failed: "Couldn't save your changes. Please try again.",
    } satisfies Record<OwnPostError, string>,
  },
  ko: {
    categoryLabel: "카테고리",
    titleLabel: "제목",
    titlePlaceholder: "어떤 이야기를 하고 싶으신가요? (5~120자)",
    contentLabel: "내용",
    contentPlaceholder: "분석, 의견 또는 뉴스를 공유하세요...",
    tagsLabel: "태그",
    tagsPlaceholder: "예: 아스날, 프리미어리그 (쉼표로 구분)",
    submit: "게시하기",
    cancel: "취소",
    charCount: "자",
    required: "필수 항목입니다",
    successTitle: "게시되었습니다",
    successBody: "커뮤니티에서 바로 볼 수 있습니다.",
    viewPost: "게시글 보기",
    backToCommunity: "커뮤니티로 돌아가기",
    guidelines: "작성 가이드",
    guidelineItems: [
      "서로 존중하고 건설적으로 작성하세요",
      "주제에 맞는 내용 — 축구 관련만",
      "스팸, 홍보 링크 금지",
      "사실 주장 시 출처를 명시하세요",
      "한국어 또는 영어만 사용",
    ],
    serverError: "게시에 실패했습니다. 다시 시도해 주세요.",
    editSubmit: "수정 저장",
    editSaving: "저장 중...",
    editErrors: {
      unauthenticated: "로그인이 필요합니다. 다시 로그인해 주세요.",
      forbidden: "이 게시글을 수정할 권한이 없습니다.",
      not_found: "게시글을 찾을 수 없습니다. 삭제되었을 수 있습니다.",
      invalid: "제목(5~120자), 내용(20자 이상), 카테고리를 확인해 주세요.",
      unavailable: "지금은 게시글을 수정할 수 없습니다. 잠시 후 다시 시도해 주세요.",
      failed: "수정 내용을 저장하지 못했습니다. 다시 시도해 주세요.",
    } satisfies Record<OwnPostError, string>,
  },
};

const labelCls = "text-sm font-bold text-gray-900";

export default function WritePostForm({ locale, userNickname, userBorder, userAvatar, teamSlug, leagueSlug, backHref, isAdmin, initialCategory, editPost }: WritePostFormProps) {
  const tx = labels[locale];
  const router = useRouter();
  const busyRef = useRef(false);
  const BASE_WITH_NOTICE: PostCategory[] = isAdmin
    ? [...BASE_CATEGORIES, "notice"]
    : BASE_CATEGORIES;
  // Editing keeps the post's current category selectable (e.g. an older category).
  const ALL_CATEGORIES: PostCategory[] =
    editPost && !BASE_WITH_NOTICE.includes(editPost.category)
      ? [...BASE_WITH_NOTICE, editPost.category]
      : BASE_WITH_NOTICE;

  const resolvedInitial = (
    initialCategory && Object.keys(CATEGORY_META).includes(initialCategory)
      ? initialCategory as PostCategory
      : null
  );

  const [category, setCategory]   = useState<PostCategory | null>(editPost?.category ?? resolvedInitial);
  const [titleText, setTitle]     = useState(editPost?.title ?? "");
  const [content, setContent]     = useState(editPost?.content ?? "");
  const [tags, setTags]           = useState(editPost ? editPost.tags.join(", ") : "");
  const [mode, setMode]           = useState<"edit" | "preview">("edit");
  const [loading, setLoading]     = useState(false);
  const [newPostId, setNewPostId] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [errors, setErrors]       = useState<{ category?: boolean; title?: boolean; content?: boolean }>({});

  const titleLen   = titleText.length;
  const contentLen = content.length;
  const canSubmit  = !loading && !!category && titleText.trim().length >= 5 && content.trim().length >= 20;

  function validate() {
    const errs: typeof errors = {};
    if (!category)                    errs.category = true;
    if (titleText.trim().length < 5)  errs.title    = true;
    if (content.trim().length < 20)   errs.content  = true;
    setErrors(errs);
    return Object.keys(errs).length === 0;
  }

  async function handleSubmit() {
    if (busyRef.current) return;
    if (!validate() || !category) return;
    busyRef.current = true;
    setLoading(true);
    setServerError(null);

    if (editPost) {
      let error: OwnPostError | null = null;
      try {
        const res = await updatePost(editPost.id, {
          category,
          title:   titleText,
          content,
          tags:    tags.split(",").map((t) => t.trim()).filter(Boolean),
        });
        if (res.ok) {
          router.push(`/${locale}/community/post/${editPost.id}`);
          router.refresh();
          return;
        }
        error = res.error;
      } catch {
        error = "failed";
      }
      setServerError(tx.editErrors[error] ?? tx.editErrors.failed);
      busyRef.current = false;
      setLoading(false);
      return;
    }

    const result = await createPost({
      category,
      title:      titleText,
      content,
      tags:       tags.split(",").map((t) => t.trim()).filter(Boolean),
      teamSlug:   teamSlug ?? null,
      leagueSlug: leagueSlug ?? null,
    });

    setLoading(false);
    busyRef.current = false;

    if (result.error) {
      setServerError(tx.serverError);
      return;
    }

    setNewPostId(result.id!);
  }

  // ─── Success screen ───────────────────────────────────────────────────────
  if (newPostId) {
    return (
      <div className="card p-12 text-center max-w-xl mx-auto">
        <div aria-hidden="true" className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-xl font-bold text-emerald-600">✓</div>
        <h2 className="text-xl font-bold text-gray-900 mb-2">{tx.successTitle}</h2>
        <p className="text-sm text-gray-500 mb-6 leading-relaxed">{tx.successBody}</p>
        <div className="flex gap-3 justify-center flex-wrap">
          <a
            href={`/${locale}/community/post/${newPostId}`}
            className={btnPrimary}
          >
            {tx.viewPost}
          </a>
          <a
            href={`/${locale}/community`}
            className={btnSecondary}
          >
            {tx.backToCommunity}
          </a>
        </div>
      </div>
    );
  }

  const selectedMeta = category ? CATEGORY_META[category] : null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
      {/* Main form — 2/3 */}
      <div className="lg:col-span-2 flex flex-col gap-6">

        {/* Form card */}
        <div className="card overflow-hidden">
          {/* Edit / Preview tabs */}
          <div className="flex items-center justify-between gap-3 border-b border-gray-100 px-4 sm:px-6">
            <div role="group" aria-label={locale === "ko" ? "보기" : "View"} className="flex gap-4">
              {(["edit", "preview"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={mode === m}
                  onClick={() => setMode(m)}
                  className={`-mb-px border-b-2 py-3.5 text-sm font-semibold transition-colors ${focusRing} ${
                    mode === m ? "border-emerald-600 text-gray-900" : "border-transparent text-gray-500 hover:text-gray-800"
                  }`}
                >
                  {m === "edit" ? (locale === "ko" ? "작성" : "Write") : (locale === "ko" ? "미리보기" : "Preview")}
                </button>
              ))}
            </div>
            <span className="flex min-w-0 items-center gap-2 text-sm font-semibold text-gray-700">
              <UserAvatar name={userNickname} avatar={userAvatar} border={userBorder} size={24} />
              <span className="truncate">{userNickname}</span>
            </span>
          </div>

          <div className="p-4 sm:p-6">
            {mode === "preview" ? (
              /* Preview mode */
              <div className="flex flex-col gap-4">
                {selectedMeta && (
                  <span className="self-start text-xs font-semibold text-gray-500">
                    {locale === "ko" ? CATEGORY_META[category!].labelKo : CATEGORY_META[category!].labelEn}
                  </span>
                )}
                <h1 className="break-words text-[22px] font-extrabold leading-snug tracking-tight text-gray-900">
                  {titleText || (locale === "ko" ? "(제목 없음)" : "(No title)")}
                </h1>
                <div className="flex flex-col gap-4">
                  {(content || "").split("\n\n").filter(Boolean).map((para, idx) => (
                    <p key={idx} className="whitespace-pre-line break-words text-base leading-[1.8] text-gray-800">
                      {para}
                    </p>
                  ))}
                </div>
                {tags && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {tags.split(",").map((t) => t.trim()).filter(Boolean).map((tag) => (
                      <span key={tag} className="text-xs text-gray-600 bg-gray-100 rounded-md px-2 py-0.5">
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              /* Edit mode */
              <div className="flex flex-col gap-5">

                {/* Category */}
                <div>
                  <p id="post-category" className={`${labelCls} mb-2.5`}>{tx.categoryLabel}</p>
                  <div role="group" aria-labelledby="post-category" className="flex flex-wrap gap-2">
                    {ALL_CATEGORIES.map((cat) => {
                      const m        = CATEGORY_META[cat];
                      const selected = category === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => { setCategory(cat); setErrors((e) => ({ ...e, category: false })); }}
                          className={`tap rounded-full px-3.5 py-2 text-[13px] font-semibold transition-colors ${focusRing} ${
                            selected ? "bg-brand-navy text-white" : "bg-white text-gray-600 ring-1 ring-inset ring-gray-200 hover:text-gray-900 hover:ring-gray-300"
                          }`}
                        >
                          {locale === "ko" ? m.labelKo : m.labelEn}
                        </button>
                      );
                    })}
                  </div>
                  {errors.category && <p className="text-xs text-red-600 mt-1.5">{tx.required}</p>}
                </div>

                {/* Title */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label htmlFor="post-title" className={labelCls}>{tx.titleLabel}</label>
                    <span className={`text-xs ${titleLen > 100 ? "text-red-600" : "text-gray-500"}`}>
                      {titleLen}/120
                    </span>
                  </div>
                  <input
                    id="post-title"
                    type="text"
                    value={titleText}
                    onChange={(e) => { setTitle(e.target.value.slice(0, 120)); setErrors((er) => ({ ...er, title: false })); }}
                    placeholder={tx.titlePlaceholder}
                    className={`${inputCls} ${errors.title ? "border-red-400 focus:border-red-400 focus:ring-red-100" : ""}`}
                  />
                  {errors.title && <p className="text-xs text-red-600 mt-1.5">{tx.required}</p>}
                </div>

                {/* Content */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label htmlFor="post-content" className={labelCls}>{tx.contentLabel}</label>
                    <span className={`text-xs ${contentLen > 4500 ? "text-amber-700" : "text-gray-500"}`}>
                      {contentLen.toLocaleString()} {tx.charCount}
                    </span>
                  </div>
                  <textarea
                    id="post-content"
                    value={content}
                    onChange={(e) => { setContent(e.target.value); setErrors((er) => ({ ...er, content: false })); }}
                    placeholder={tx.contentPlaceholder}
                    rows={12}
                    className={`${inputCls} resize-y leading-relaxed ${errors.content ? "border-red-400 focus:border-red-400 focus:ring-red-100" : ""}`}
                  />
                  {errors.content && <p className="text-xs text-red-600 mt-1.5">{tx.required}</p>}
                </div>

                {/* Tags */}
                <div>
                  <label htmlFor="post-tags" className={`${labelCls} mb-2 block`}>{tx.tagsLabel} <span className="font-normal text-gray-500">{locale === "ko" ? "(선택)" : "(optional)"}</span></label>
                  <input
                    id="post-tags"
                    type="text"
                    value={tags}
                    onChange={(e) => setTags(e.target.value)}
                    placeholder={tx.tagsPlaceholder}
                    className={inputCls}
                  />
                </div>

                {/* Server error */}
                {serverError && (
                  <p role="alert" className="text-sm text-red-500">{serverError}</p>
                )}

                {/* Actions */}
                <div className="flex items-center justify-between flex-wrap gap-3 pt-1">
                  <a
                    href={backHref ?? `/${locale}/community`}
                    className={btnSecondary}
                  >
                    {tx.cancel}
                  </a>
                  <button
                    onClick={handleSubmit}
                    disabled={!canSubmit}
                    className={btnPrimary}
                  >
                    {editPost
                      ? (loading ? tx.editSaving : tx.editSubmit)
                      : loading
                        ? (locale === "ko" ? "게시 중..." : "Publishing...")
                        : tx.submit}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Sidebar — 1/3 */}
      <div className="flex flex-col gap-4">
        {/* Guidelines */}
        <div className="card overflow-hidden">
          <div className="px-4 pt-4 pb-1">
            <h3 className="text-sm font-bold text-gray-900">
              {tx.guidelines}
            </h3>
          </div>
          <div className="px-4 py-3.5">
            <ol className="flex flex-col gap-2 pl-4 list-decimal">
              {tx.guidelineItems.map((item, idx) => (
                <li key={idx} className="text-[13px] leading-relaxed text-gray-600">{item}</li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}
