import { notFound, redirect } from "next/navigation";
import { isValidLocale, type Locale } from "@/lib/i18n";
import { buildMetadata, notFoundMetadata } from "@/lib/seo/metadata";
import { getServerUser } from "@/lib/auth";
import { TEAM_REGISTRY, VALID_TEAM_SLUGS } from "@/lib/football/teamRegistry";
import { LEAGUE_BY_SLUG } from "@/lib/football/constants";
import { getPostsByTeam } from "@/lib/community/teamPosts";
import {
  TEAM_URL_REDIRECTS,
  resolveTeamUrlSlug,
  canonicalTeamUrl,
  canonicalLeagueUrl,
} from "@/lib/football/slugs";
import PostCard from "@/components/community/PostCard";
import { isNewsBotPost } from "@/lib/community/newsbot";
import AdSlot from "@/components/ads/AdSlot";
import { PageHeader, btnPrimary, btnSecondary } from "@/components/ui/kv";
import PostsLoadError from "@/components/community/PostsLoadError";
import type { Metadata } from "next";

// ─── Types ────────────────────────────────────────────────────────────────────

type PostCategory =
  | "match-discussion"
  | "transfer-news"
  | "tactics"
  | "highlights"
  | "predictions"
  | "general"
  | "notice";

type SortKey = "hot" | "latest" | "trending";

const CATEGORY_META: Record<
  PostCategory,
  { labelEn: string; labelKo: string; color: string; bg: string; border: string }
> = {
  "match-discussion": { labelEn: "Match Discussion", labelKo: "경기 토론",   color: "#059669", bg: "rgba(34,197,94,0.1)",   border: "rgba(34,197,94,0.25)"   },
  "transfer-news":    { labelEn: "Transfer News",    labelKo: "이적 뉴스",   color: "#f59e0b", bg: "rgba(245,158,11,0.1)",  border: "rgba(245,158,11,0.25)"  },
  "tactics":          { labelEn: "Tactics",          labelKo: "전술 분석",   color: "#8b5cf6", bg: "rgba(139,92,246,0.1)",  border: "rgba(139,92,246,0.25)"  },
  "highlights":       { labelEn: "Highlights",       labelKo: "하이라이트",  color: "#ef4444", bg: "rgba(239,68,68,0.1)",   border: "rgba(239,68,68,0.25)"   },
  "predictions":      { labelEn: "Predictions",      labelKo: "예측",        color: "#06b6d4", bg: "rgba(6,182,212,0.1)",   border: "rgba(6,182,212,0.25)"   },
  "general":          { labelEn: "General",          labelKo: "일반",        color: "#8b949e", bg: "rgba(139,148,158,0.1)", border: "rgba(139,148,158,0.25)" },
  "notice":           { labelEn: "Notice",           labelKo: "공지사항",    color: "#059669", bg: "rgba(22,163,74,0.08)",  border: "rgba(22,163,74,0.2)"    },
};

const ALL_CATEGORIES: PostCategory[] = [
  "match-discussion", "transfer-news", "tactics", "highlights", "predictions", "general",
];

// Fully dynamic — rendered on first request, no build-time pre-generation.
export const dynamic = "force-dynamic";

// ─── Metadata ─────────────────────────────────────────────────────────────────

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isValidLocale(locale)) return {};
  const internalSlug  = resolveTeamUrlSlug(slug);
  const entry         = TEAM_REGISTRY[internalSlug];
  if (!entry) return notFoundMetadata(locale as Locale, "team");
  const loc           = locale as Locale;
  const name          = loc === "ko" ? entry.nameKo : entry.nameEn;
  const canonicalSlug = canonicalTeamUrl(internalSlug);
  return buildMetadata({
    locale: loc,
    title:
      loc === "ko"
        ? `${name} 팬 게시판`
        : `${name} Fan Board`,
    description:
      loc === "ko"
        ? `${name} 팬들과 함께 경기 토론, 이적 뉴스, 전술 분석을 나눠보세요.`
        : `Join ${name} fans to discuss matches, transfers, tactics and the latest news.`,
    path: `/team/${canonicalSlug}/community`,
  });
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default async function TeamCommunityPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<{ category?: string; sort?: string; page?: string }>;
}) {
  const { locale, slug } = await params;
  const sp = await searchParams;
  if (!isValidLocale(locale)) notFound();

  // 301 redirect old slugs
  if (TEAM_URL_REDIRECTS[slug]) {
    redirect(`/${locale}/team/${TEAM_URL_REDIRECTS[slug]}/community`);
  }

  const internalSlug = resolveTeamUrlSlug(slug);
  const entry        = TEAM_REGISTRY[internalSlug];
  if (!entry) notFound();

  const loc    = locale as Locale;
  const isKo   = loc === "ko";
  const league = LEAGUE_BY_SLUG[entry.leagueSlug];
  const user   = await getServerUser();
  const isLoggedIn = !!user;

  const teamName   = isKo ? entry.nameKo : entry.nameEn;
  const leagueName = isKo ? league.nameKo : league.name;

  const activeCategory = (sp.category as PostCategory | undefined) ?? null;
  const activeSort     = (sp.sort as SortKey | undefined) ?? "latest";
  const activePage     = Math.max(1, parseInt(sp.page ?? "1", 10));

  const postsResult = await getPostsByTeam(internalSlug, {
    category: activeCategory,
    sort: activeSort,
    page: activePage,
    limit: 20,
  }).catch(() => ({ posts: [], total: 0, hasMore: false, failed: true as const }));
  const { posts, total, hasMore } = postsResult;
  // A failed read shows an error state in the list area — never "(0)" or "no posts yet".
  const postsFailed = "failed" in postsResult && postsResult.failed === true;

  const pinnedPosts  = posts.filter((p) => p.isPinned);
  const regularPosts = posts.filter((p) => !p.isPinned);

  const sortOptions: { key: SortKey; label: string }[] = [
    { key: "latest",   label: isKo ? "최신"      : "Latest"   },
    { key: "hot",      label: isKo ? "🔥 인기"   : "🔥 Hot"  },
    { key: "trending", label: isKo ? "📈 트렌딩" : "📈 Trending" },
  ];

  const writeHref = isLoggedIn
    ? `/${loc}/community/write?team=${internalSlug}`
    : `/${loc}/auth/login`;

  return (
    <>
      <style>{`
        .kv-team-comm-hover:hover { background: #ecfdf5; }
      `}</style>
      <main className="min-h-screen bg-gray-50">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 pb-16 sm:px-6 lg:px-8">
          <PageHeader
            back={{ href: `/${loc}/team/${slug}`, label: isKo ? `${teamName} 팀 정보` : `${teamName} club page` }}
            eyebrow={<a href={`/${loc}/league/${canonicalLeagueUrl(entry.leagueSlug)}`} className="hover:underline">{league.flag} {leagueName}</a>}
            title={isKo ? `${teamName} 팬 게시판` : `${teamName} fan board`}
            // Team filtering is not active (getPostsByTeam: the production table's team column is unconfirmed — WORKLOG #35),
            // so say what the list really is instead of presenting every post as this club's.
            description={isKo ? "팀별 분류는 아직 적용되지 않아, 지금은 커뮤니티 전체 글이 표시됩니다." : "Club filtering is not active yet — all community posts are shown."}
            actions={<a href={writeHref} className={isLoggedIn ? btnPrimary : btnSecondary}>✏️ {isLoggedIn ? (isKo ? "글쓰기" : "Write") : (isKo ? "로그인하고 글쓰기" : "Sign in to write")}</a>}
          />

          {/* Filters: category chips + sort (URL based) */}
          <div className="flex flex-col gap-3">
            <nav aria-label={isKo ? "카테고리" : "Categories"} className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0" style={{ scrollbarWidth: "none" }}>
              <div className="flex min-w-max gap-2">
                <a href={`/${loc}/team/${slug}/community${activeSort !== "latest" ? `?sort=${activeSort}` : ""}`} aria-current={!activeCategory ? "page" : undefined}
                  className={`inline-flex shrink-0 items-center rounded-full border px-3 py-1.5 text-xs font-semibold no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${!activeCategory ? "border-emerald-600 bg-emerald-600 text-white" : "border-gray-200 bg-white text-gray-600 hover:border-emerald-300"}`}>
                  {isKo ? "전체" : "All"}
                </a>
                {ALL_CATEGORIES.map((cat) => {
                  const meta = CATEGORY_META[cat] ?? CATEGORY_META["general"];
                  const isActive = activeCategory === cat;
                  return (
                    <a key={cat} href={`/${loc}/team/${slug}/community?category=${cat}${activeSort !== "latest" ? `&sort=${activeSort}` : ""}`} aria-current={isActive ? "page" : undefined}
                      className={`inline-flex shrink-0 items-center rounded-full border px-3 py-1.5 text-xs font-semibold no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${isActive ? "" : "border-gray-200 bg-white text-gray-600 hover:border-emerald-300"}`}
                      style={isActive ? { backgroundColor: meta.bg, color: meta.color, borderColor: meta.border } : undefined}>
                      {isKo ? meta.labelKo : meta.labelEn}
                    </a>
                  );
                })}
              </div>
            </nav>
            <nav aria-label={isKo ? "정렬" : "Sort"} className="flex gap-1">
              {sortOptions.map((opt) => {
                const isActive = activeSort === opt.key;
                const base = activeCategory ? `?category=${activeCategory}&sort=${opt.key}` : `?sort=${opt.key}`;
                const href = opt.key === "latest" ? `/${loc}/team/${slug}/community${activeCategory ? `?category=${activeCategory}` : ""}` : `/${loc}/team/${slug}/community${base}`;
                return (
                  <a key={opt.key} href={href} aria-current={isActive ? "page" : undefined}
                    className={`rounded-md px-3 py-1 text-xs font-bold no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${isActive ? "bg-emerald-50 text-emerald-700" : "text-gray-500 hover:text-gray-800"}`}>
                    {opt.label}
                  </a>
                );
              })}
            </nav>
          </div>

          {/* Pinned posts */}
          {pinnedPosts.length > 0 && (
            <section>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
                <span style={{ width: 3, height: 18, borderRadius: 2, backgroundColor: "#059669", flexShrink: 0 }} />
                <h2 style={{ color: "#111827", fontSize: 16, fontWeight: 800, margin: 0 }}>
                  {isKo ? "📌 고정 게시글" : "📌 Pinned"}
                </h2>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {pinnedPosts.map((post) => {
                  const meta = CATEGORY_META[post.category] ?? CATEGORY_META["general"];
                  return (
                    <PostCard
                      key={post.id}
                      href={`/${loc}/community/post/${post.id}`}
                      aiSummary={isNewsBotPost(post)}
                      title={post.title}
                      preview={post.preview}
                      timeAgo={post.timeAgo}
                      category={meta}
                      isPinned={post.isPinned}
                      isHot={post.isHot}
                      authorName={post.authorName}
                      authorBadge={post.authorBadge}
                      rankColor={post.rankColor}
                      upvotes={post.likeCount}
                      comments={post.commentCount}
                      views={post.viewCount}
                      isKo={isKo}
                    />
                  );
                })}
              </div>
            </section>
          )}

          {/* Main posts */}
          <section>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
              <span style={{ width: 3, height: 18, borderRadius: 2, backgroundColor: "#059669", flexShrink: 0 }} />
              <h2 style={{ color: "#111827", fontSize: 16, fontWeight: 800, margin: 0 }}>
                {activeCategory
                  ? (isKo ? (CATEGORY_META[activeCategory] ?? CATEGORY_META["general"]).labelKo : (CATEGORY_META[activeCategory] ?? CATEGORY_META["general"]).labelEn)
                  : (isKo ? "커뮤니티 전체 글" : "All community posts")}
                {!postsFailed && <span style={{ color: "#6b7280", fontSize: 13, fontWeight: 400, marginLeft: 8 }}>({total})</span>}
              </h2>
            </div>

            {postsFailed ? (
              <PostsLoadError isKo={isKo} retryHref={`/${loc}/team/${slug}/community${activeCategory || activeSort !== "latest" ? `?${new URLSearchParams({ ...(activeCategory ? { category: activeCategory } : {}), ...(activeSort !== "latest" ? { sort: activeSort } : {}) })}` : ""}`} compact={false} />
            ) : regularPosts.length === 0 ? (
              <div
                style={{
                  backgroundColor: "#ffffff", border: "1px solid #e5e7eb",
                  borderRadius: 12, padding: "48px 20px", textAlign: "center",
                }}
              >
                <span style={{ fontSize: 36 }}>{entry.flag}</span>
                <p style={{ color: "#6b7280", fontSize: 14, marginTop: 12 }}>
                  {isKo
                    ? `아직 ${teamName} 관련 게시글이 없습니다 — 첫 번째로 작성해보세요!`
                    : `No ${teamName} posts yet — be the first!`}
                </p>
                {isLoggedIn && (
                  <a
                    href={`/${loc}/community/write?team=${internalSlug}`}
                    style={{
                      display: "inline-block", marginTop: 16,
                      padding: "8px 20px", backgroundColor: "#059669",
                      color: "#ffffff", fontSize: 13, fontWeight: 700,
                      borderRadius: 8, textDecoration: "none",
                    }}
                  >
                    {isKo ? "첫 글 작성하기" : "Write the first post"}
                  </a>
                )}
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {regularPosts.map((post) => {
                  const meta = CATEGORY_META[post.category] ?? CATEGORY_META["general"];
                  return (
                    <PostCard
                      key={post.id}
                      href={`/${loc}/community/post/${post.id}`}
                      aiSummary={isNewsBotPost(post)}
                      title={post.title}
                      preview={post.preview}
                      timeAgo={post.timeAgo}
                      category={meta}
                      isPinned={post.isPinned}
                      isHot={post.isHot}
                      authorName={post.authorName}
                      authorBadge={post.authorBadge}
                      rankColor={post.rankColor}
                      upvotes={post.likeCount}
                      comments={post.commentCount}
                      views={post.viewCount}
                      isKo={isKo}
                    />
                  );
                })}
              </div>
            )}
          </section>

          {/* Pagination */}
          {(activePage > 1 || hasMore) && (
            <div style={{ display: "flex", justifyContent: "center", gap: 8, paddingTop: 8 }}>
              {activePage > 1 && (
                <a
                  href={`/${loc}/team/${slug}/community?${new URLSearchParams({
                    ...(activeCategory ? { category: activeCategory } : {}),
                    ...(activeSort !== "latest" ? { sort: activeSort } : {}),
                    page: String(activePage - 1),
                  }).toString()}`}
                  style={{
                    padding: "8px 18px", borderRadius: 8, fontSize: 13, fontWeight: 600,
                    backgroundColor: "transparent", color: "#6b7280",
                    border: "1px solid #e5e7eb", textDecoration: "none",
                  }}
                >
                  ← {isKo ? "이전" : "Prev"}
                </a>
              )}
              {hasMore && (
                <a
                  href={`/${loc}/team/${slug}/community?${new URLSearchParams({
                    ...(activeCategory ? { category: activeCategory } : {}),
                    ...(activeSort !== "latest" ? { sort: activeSort } : {}),
                    page: String(activePage + 1),
                  }).toString()}`}
                  style={{
                    padding: "8px 18px", borderRadius: 8, fontSize: 13, fontWeight: 600,
                    backgroundColor: "rgba(34,197,94,0.1)", color: "#059669",
                    border: "1px solid rgba(34,197,94,0.25)", textDecoration: "none",
                  }}
                >
                  {isKo ? "다음" : "Next"} →
                </a>
              )}
            </div>
          )}
          {/* Ad: below the list (never between the header/filters and the posts) */}
          <AdSlot slotId={`team-${slug}-comm-bottom`} size="leaderboard" />
        </div>
      </main>
    </>
  );
}
