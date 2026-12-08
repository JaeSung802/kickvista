import { Fragment } from "react";
import PostsLoadError from "@/components/community/PostsLoadError";
import { isSupabaseReadError } from "@/lib/supabase/errors";
import { PageContainer, SectionTitle, StateBox, btnPrimary, btnSecondary, cardCls, focusRing } from "@/components/ui/kv";
import { notFound } from "next/navigation";
import { isValidLocale, type Locale } from "@/lib/i18n";
import { buildMetadata, notFoundMetadata } from "@/lib/seo/metadata";
import { getServerUser } from "@/lib/auth";
import AdBanner from "@/components/ads/AdBanner";
import AdInContent from "@/components/ads/AdInContent";
import PostActions from "@/components/community/PostActions";
import PostOwnerMenu from "@/components/community/PostOwnerMenu";
import PostViewTracker from "@/components/community/PostViewTracker";
import { getServerRole, isAdmin } from "@/lib/admin/roles";
import CommentSection from "@/components/community/CommentSection";
import { getPost, listPosts, listComments } from "@/lib/community/actions";
import { isNewsBotPost, splitNewsSource, isStaleNewsPost } from "@/lib/community/newsbot";
import type { PostCategory } from "@/lib/community/types";
import type { Metadata } from "next";

// ─── Category metadata ────────────────────────────────────────────────────────

const CATEGORY_META: Record<
  PostCategory,
  { labelEn: string; labelKo: string; color: string; bg: string }
> = {
  "match-discussion": { labelEn: "Match Discussion", labelKo: "경기 토론",  color: "#059669", bg: "rgba(34,197,94,0.1)"   },
  "transfer-news":    { labelEn: "Transfer News",    labelKo: "이적 뉴스",  color: "#f59e0b", bg: "rgba(245,158,11,0.1)"  },
  "tactics":          { labelEn: "Tactics",          labelKo: "전술 분석",  color: "#8b5cf6", bg: "rgba(139,92,246,0.1)"  },
  "highlights":       { labelEn: "Highlights",       labelKo: "하이라이트", color: "#ef4444", bg: "rgba(239,68,68,0.1)"   },
  "predictions":      { labelEn: "Predictions",      labelKo: "예측",       color: "#06b6d4", bg: "rgba(6,182,212,0.1)"   },
  "general":          { labelEn: "General",          labelKo: "일반",       color: "#8b949e", bg: "rgba(139,148,158,0.1)" },
  "notice":           { labelEn: "Notice",           labelKo: "공지사항",   color: "#059669", bg: "rgba(22,163,74,0.08)"  },
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatDate(iso: string, locale: string): string {
  return new Date(iso).toLocaleDateString(
    locale === "ko" ? "ko-KR" : "en-GB",
    { year: "numeric", month: "long", day: "numeric" }
  );
}

/** Registration date of a post on KickVista, always in KST (not the source article's date). */
function formatRegisteredDateKST(iso: string, locale: string): string {
  return new Date(iso).toLocaleDateString(
    locale === "ko" ? "ko-KR" : "en-GB",
    { timeZone: "Asia/Seoul", year: "numeric", month: "long", day: "numeric" }
  );
}

// ─── Metadata ─────────────────────────────────────────────────────────────────

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}): Promise<Metadata> {
  const { locale, id } = await params;
  if (!isValidLocale(locale)) return {};
  const loc  = locale as Locale;
  // On a failed read the page shows its own "could not load" state; keep that version out of search indexes.
  const post = await getPost(id).catch((e) => { if (isSupabaseReadError(e)) return undefined; throw e; });
  if (post === undefined) return { robots: { index: false, follow: false } };
  if (!post) return notFoundMetadata(loc, "post");
  return buildMetadata({
    locale: loc,
    title: post.title,
    description: post.content.slice(0, 160).replace(/\n+/g, " "),
    path: `/community/post/${id}`,
  });
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default async function CommunityPostPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  if (!isValidLocale(locale)) notFound();
  const loc  = locale as Locale;
  const isKo = loc === "ko";

  const [userR, postR] = await Promise.allSettled([getServerUser(), getPost(id)]);
  const user = userR.status === "fulfilled" ? userR.value : null;
  // A failed read is not "no such post" (404). An expected connection failure is answered on the page itself —
  // not by throwing (the error boundary / dev overlay are for unexpected errors). Retry = the user reloads.
  if (postR.status === "rejected") {
    if (!isSupabaseReadError(postR.reason)) throw postR.reason; // a code error → error boundary (diagnosable)
    return (
      <main className="min-h-[60vh] bg-gray-50" data-post-state="error">
        <PageContainer width="detail" className="py-10">
          <h1 className="sr-only">{isKo ? "게시글" : "Post"}</h1>
          <StateBox kind="error" title={isKo ? "게시글을 불러오지 못했습니다" : "Could not load the post"}
            action={<>
              <a href={`/${loc}/community/post/${id}`} className={btnPrimary}>{isKo ? "다시 시도" : "Try again"}</a>
              <a href={`/${loc}/community`} className={btnSecondary}>{isKo ? "커뮤니티 목록" : "Community list"}</a>
            </>}>
            {isKo ? "커뮤니티 서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요." : "The community service could not be reached. Please try again in a moment."}
          </StateBox>
        </PageContainer>
      </main>
    );
  }
  const post = postR.value;
  if (!post) notFound();
  const isLoggedIn = !!user;
  // Edit / delete: the author only, and notices also need the admin role
  // (the server actions and RLS check the same again).
  const isAuthor = !!user && user.id === post.authorId && !post.isRemoved;
  const canManage = isAuthor && (post.category !== "notice" || isAdmin(await getServerRole()));

  const [commentsR, relatedR] = await Promise.allSettled([
    listComments(id, { strict: true }),
    listPosts({ category: post.category, limit: 3, excludeId: id }),
  ]);
  // The post itself loaded; a failed comments / related read is reported in that block only (never as "0").
  const initialComments = commentsR.status === "fulfilled" ? commentsR.value : [];
  // Identified read failures only; any other rejection is a code error and goes to the error boundary.
  for (const r of [commentsR, relatedR]) if (r.status === "rejected" && !isSupabaseReadError(r.reason)) throw r.reason;
  const commentsFailed  = commentsR.status === "rejected";
  const relatedPosts    = relatedR.status  === "fulfilled" ? relatedR.value.posts : [];
  const relatedFailed   = relatedR.status === "rejected" || (relatedR.status === "fulfilled" && relatedR.value.failed === true);

  const catMeta  = CATEGORY_META[post.category] ?? CATEGORY_META["general"];
  const catLabel = isKo ? catMeta.labelKo : catMeta.labelEn;
  // News-bot post: label, registration date, 30-day notice and a clickable source
  // link (display only — the stored title and body are not changed).
  const isBot   = isNewsBotPost(post);
  const news    = isBot ? splitNewsSource(post.content) : null;
  const isStale = isBot && isStaleNewsPost(post.createdAt);
  const paragraphs = (news ? news.body : post.content).split("\n\n").filter(Boolean);
  // Notices read as one announcement: no ads between their paragraphs
  // (the banner after the content and the site-wide ads stay).
  const showInContentAds = post.category !== "notice";

  const chip = "inline-flex items-center rounded px-2 py-0.5 text-[11px] font-semibold";
  return (
    <main className="min-h-screen bg-gray-50 pb-16">
      <PostViewTracker key={post.id} postId={post.id} />
      <PageContainer width="detail" className="flex flex-col gap-6 pt-6">

        {/* Breadcrumb */}
        <nav aria-label={isKo ? "위치" : "Breadcrumb"} className="flex min-w-0 flex-wrap items-center gap-1.5 text-[13px]">
          <a href={`/${loc}/community`} className={`rounded text-gray-500 hover:text-gray-800 ${focusRing}`}>{isKo ? "커뮤니티" : "Community"}</a>
          <span aria-hidden="true" className="text-gray-300">›</span>
          <a href={`/${loc}/community?category=${post.category}`} className={`rounded font-medium hover:underline ${focusRing}`} style={{ color: catMeta.color }}>{catLabel}</a>
          <span aria-hidden="true" className="text-gray-300">›</span>
          <span className="min-w-0 max-w-[16rem] truncate text-gray-700" aria-current="page">{post.title}</span>
        </nav>

        {/* Post article */}
        <article className={`${cardCls} overflow-hidden`} data-post-state="ok">
          <div aria-hidden="true" className="h-[3px]" style={{ backgroundColor: catMeta.color }} />

          <div className="px-5 pt-6 pb-5 sm:px-7">
            <div className="mb-3.5 flex flex-wrap items-center gap-2">
              <span className={`${chip} border`} style={{ color: catMeta.color, backgroundColor: catMeta.bg, borderColor: `${catMeta.color}40` }}>{catLabel}</span>
              {post.isPinned && <span className={`${chip} border border-amber-200 bg-amber-50 text-amber-700`}>📌 {isKo ? "고정" : "Pinned"}</span>}
              {post.isHot && <span className={`${chip} border border-red-200 bg-red-50 text-red-600`}>🔥 {isKo ? "인기" : "Hot"}</span>}
              {canManage && (
                <div className="ml-auto">
                  <PostOwnerMenu postId={post.id} category={post.category} locale={loc} />
                </div>
              )}
            </div>

            <h1 className="mb-5 break-words text-[22px] font-extrabold leading-snug text-gray-900">{post.title}</h1>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-4">
              <div className="flex items-center gap-2.5">
                <div aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gray-50 text-xl" style={{ border: `2px solid ${post.rankColor}` }}>
                  {post.authorBadge}
                </div>
                <div className="min-w-0">
                  <div className="truncate text-[13px] font-bold text-gray-900">{post.authorName}</div>
                  <div className="text-[10px] font-bold uppercase tracking-wide" style={{ color: post.rankColor }}>{post.rankTier}</div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3.5 text-xs text-gray-500">
                <span>{formatDate(post.createdAt, loc)}</span>
                <span aria-label={isKo ? `조회 ${post.viewCount}` : `${post.viewCount} views`}>👁 {post.viewCount.toLocaleString()}</span>
                <span aria-label={isKo ? `댓글 ${post.commentCount}` : `${post.commentCount} comments`}>💬 {post.commentCount}</span>
              </div>
            </div>
          </div>

          {/* Hero image (server-rendered: no client error handler here) */}
          {post.imageUrl && (
            <div className="px-5 pb-1 sm:px-7">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={post.imageUrl} alt={post.title} className="max-h-[360px] w-full rounded-lg border border-gray-100 object-cover" />
            </div>
          )}

          {/* Post body */}
          <div className="border-t border-gray-100 px-5 pb-7 sm:px-7">
            <div className="flex flex-col gap-5 pt-6">
              {isBot && (
                <div data-newsbot-label="" className="flex flex-col gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`${chip} border border-indigo-200 bg-indigo-50 font-bold text-indigo-700`}>
                      {isKo ? "자동 수집 · AI 생성 요약" : "Auto-collected · AI-generated summary"}
                    </span>
                    <span data-newsbot-registered={post.createdAt} className="text-xs text-slate-500">
                      {isKo ? "게시물 등록일 " : "Posted on KickVista "}{formatRegisteredDateKST(post.createdAt, loc)}
                    </span>
                  </div>
                  <p className="m-0 text-xs leading-relaxed text-slate-500">
                    {isKo
                      ? "기사를 바탕으로 자동 생성된 요약이라 원문과 다를 수 있습니다. 등록일은 원문 기사의 발행일이 아닙니다."
                      : "This summary was generated automatically from a news article and may differ from it. The date above is when it was posted here, not when the article was published."}
                  </p>
                  {isStale && (
                    <p data-newsbot-stale="" role="note" className="m-0 text-xs font-semibold leading-relaxed text-amber-700">
                      {isKo
                        ? "등록된 지 30일 이상 지난 게시물입니다. 현재 상황은 원문과 최신 보도를 확인해 주세요."
                        : "This post was published more than 30 days ago. Please check the original article and the latest reports for the current situation."}
                    </p>
                  )}
                </div>
              )}
              {paragraphs.map((para, idx) => (
                <Fragment key={idx}>
                  <p className="m-0 whitespace-pre-line break-words text-[15px] leading-[1.85] text-gray-700">{para}</p>
                  {/* In-content ads: after paragraph 1 / 3, only for long posts (never in notices) */}
                  {showInContentAds && idx === 0 && paragraphs.length > 2 && (
                    <AdInContent slot={process.env.NEXT_PUBLIC_ADSENSE_SLOT_IN_CONTENT ?? "2222222222"} />
                  )}
                  {showInContentAds && idx === 2 && paragraphs.length > 4 && (
                    <AdInContent slot={process.env.NEXT_PUBLIC_ADSENSE_SLOT_IN_CONTENT ?? "2222222222"} />
                  )}
                </Fragment>
              ))}
              {news && (
                <div data-newsbot-source={news.source.kind} className="text-sm">
                  {news.source.kind === "ok" ? (
                    <a href={news.source.url} target="_blank" rel="noopener noreferrer nofollow" className={`rounded font-bold text-emerald-700 underline ${focusRing}`}>
                      {isKo ? "기사 원문 보기" : "Read the original article"} ↗
                    </a>
                  ) : (
                    <span className="text-gray-500">{isKo ? "원문 링크를 확인할 수 없습니다." : "The original article link is not available."}</span>
                  )}
                </div>
              )}
            </div>
          </div>

          {post.tags.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 border-t border-gray-100 px-5 py-3.5 sm:px-7">
              <span className="mr-1 text-xs text-gray-500">{isKo ? "태그:" : "Tags:"}</span>
              {post.tags.map((tag) => <span key={tag} className={`${chip} border border-gray-200 bg-gray-50 text-gray-500`}>#{tag}</span>)}
            </div>
          )}

          {/* Post-end banner — after content, before actions */}
          <div className="px-5 pb-5 sm:px-7">
            <AdBanner slot={process.env.NEXT_PUBLIC_ADSENSE_SLOT_BANNER ?? "0000000000"} />
          </div>

          {/* PostActions — like (server) / save (this browser) / share / report (hidden for the author) */}
          <PostActions postId={post.id} title={post.title} likeCount={post.likeCount} isLikedByUser={post.isLikedByUser} isLoggedIn={isLoggedIn}
            isAuthor={!!user && user.id === post.authorId} locale={loc} />
        </article>

        {/* Related posts: failed → said; none → no block (an optional block, not "0 posts") */}
        {relatedFailed && (
          <section aria-label={isKo ? "관련 게시글" : "Related posts"}>
            <PostsLoadError isKo={isKo} retryHref={`/${loc}/community/post/${id}`} />
          </section>
        )}
        {!relatedFailed && relatedPosts.length > 0 && (
          <section aria-labelledby="related-posts" data-related-state="ok">
            <SectionTitle id="related-posts">{isKo ? "관련 게시글" : "Related posts"}</SectionTitle>
            <ul className="flex flex-col gap-1.5">
              {relatedPosts.map((rp) => {
                const rpCat = CATEGORY_META[rp.category] ?? CATEGORY_META["general"];
                return (
                  <li key={rp.id}>
                    <a href={`/${loc}/community/post/${rp.id}`} className={`block rounded-lg border border-gray-200 bg-white px-4 py-3.5 transition-colors hover:border-emerald-200 hover:bg-emerald-50 ${focusRing}`}>
                      <div className="mb-1.5 flex flex-wrap items-center gap-2 text-[11px] text-gray-500">
                        <span className={`${chip} border text-[10px]`} style={{ color: rpCat.color, backgroundColor: rpCat.bg, borderColor: `${rpCat.color}40` }}>{isKo ? rpCat.labelKo : rpCat.labelEn}</span>
                        <span>👁 {rp.viewCount.toLocaleString()}</span>
                        <span>💬 {rp.commentCount}</span>
                      </div>
                      <div className="mb-1 break-words text-sm font-bold leading-snug text-gray-900">{rp.title}</div>
                      <div className="line-clamp-2 text-xs leading-normal text-gray-500">{rp.preview}</div>
                    </a>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {/* Comments — full interactive section (failed → said, never "0 comments") */}
        {commentsFailed ? (
          <section aria-label={isKo ? "댓글" : "Comments"} data-comments-state="error">
            <StateBox kind="error" compact title={isKo ? "댓글을 불러오지 못했습니다" : "Could not load the comments"}
              action={<a href={`/${loc}/community/post/${id}`} className={btnSecondary}>{isKo ? "다시 시도" : "Try again"}</a>}>
              {isKo ? "잠시 후 다시 시도해 주세요." : "Please try again in a moment."}
            </StateBox>
          </section>
        ) : (
          <div data-comments-state={initialComments.length > 0 ? "ok" : "empty"}>
            <CommentSection
              postId={post.id}
              commentCount={post.commentCount}
              locale={loc}
              isLoggedIn={isLoggedIn}
              userBadge={isLoggedIn ? "🥉" : undefined}
              initialComments={initialComments}
              currentUserId={user?.id ?? null}
            />
          </div>
        )}

        <a href={`/${loc}/community`} className={`inline-flex items-center gap-1.5 self-start rounded text-[13px] text-gray-500 hover:text-gray-800 ${focusRing}`}>
          ← {isKo ? "커뮤니티로 돌아가기" : "Back to Community"}
        </a>
      </PageContainer>
    </main>
  );
}
