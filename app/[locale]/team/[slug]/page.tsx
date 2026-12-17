import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { isValidLocale, type Locale } from "@/lib/i18n";
import { buildMetadata, notFoundMetadata } from "@/lib/seo/metadata";
import { getFootballProvider } from "@/lib/football/provider";
import { LEAGUE_BY_SLUG } from "@/lib/football/constants";
import { fixturesToMatches, standingsToRows } from "@/lib/football/adapters";
import { queryStandings, isHomeFootballDataAvailable } from "@/lib/football/query";
import { TEAM_REGISTRY } from "@/lib/football/teamRegistry";
import {
  TEAM_URL_REDIRECTS,
  resolveTeamUrlSlug,
  canonicalTeamUrl,
  canonicalLeagueUrl,
} from "@/lib/football/slugs";
import { getPostsByTeam } from "@/lib/community/teamPosts";
import { sportsTeamJsonLd } from "@/lib/seo/jsonld";
import PostCard from "@/components/community/PostCard";
import { isNewsBotPost } from "@/lib/community/newsbot";
import AdSlot from "@/components/ads/AdSlot";
import PostsLoadError from "@/components/community/PostsLoadError";
import TeamHeader from "@/components/teams/TeamHeader";
import { timeAgo } from "@/lib/community/time-ago";
import FeaturedMatch from "@/components/home/FeaturedMatch";
import { MatchRow, TeamMatchLead } from "@/components/match/MatchRow";
import { getLiveSquad } from "@/lib/football/squads";
import { TeamLogo } from "@/components/ui/TeamLogo";
import { PlayerPhoto } from "@/components/ui/PlayerPhoto";

type PostCategory = "match-discussion" | "transfer-news" | "tactics" | "highlights" | "predictions" | "general" | "notice";

const CATEGORY_META: Record<PostCategory, { labelEn: string; labelKo: string; color: string; bg: string; border: string }> = {
  "match-discussion": { labelEn: "Match Discussion", labelKo: "경기 토론",  color: "var(--accent)", bg: "#ecfdf5", border: "#a7f3d0" },
  "transfer-news":    { labelEn: "Transfer News",    labelKo: "이적 뉴스",  color: "var(--warn)", bg: "#fffbeb", border: "#fde68a" },
  "tactics":          { labelEn: "Tactics",          labelKo: "전술 분석",  color: "#7c3aed", bg: "#f5f3ff", border: "#ddd6fe" },
  "highlights":       { labelEn: "Highlights",       labelKo: "하이라이트", color: "var(--error)", bg: "#fef2f2", border: "#fecaca" },
  "predictions":      { labelEn: "Predictions",      labelKo: "예측",       color: "#0891b2", bg: "#ecfeff", border: "#a5f3fc" },
  "general":          { labelEn: "General",          labelKo: "일반",       color: "var(--text-secondary)", bg: "#f9fafb", border: "var(--card-border)" },
  "notice":           { labelEn: "Notice",           labelKo: "공지사항",   color: "var(--accent)", bg: "#ecfdf5", border: "#a7f3d0" },
};

// Rendered on the first visit, then served from cache (ISR) and re-rendered at most every 300s. The empty
// generateStaticParams means nothing is pre-built (no Football API calls at build time; 250+ team×locale pages).
export const revalidate = 300;
export async function generateStaticParams() {
  return [];
}

// ─── Metadata ─────────────────────────────────────────────────────────────────

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isValidLocale(locale)) return {};
  const internalSlug = resolveTeamUrlSlug(slug);
  const entry = TEAM_REGISTRY[internalSlug];
  if (!entry) return notFoundMetadata(locale as Locale, "team");
  const loc = locale as Locale;
  const name = loc === "ko" ? entry.nameKo : entry.nameEn;
  const canonicalSlug = canonicalTeamUrl(internalSlug);
  return buildMetadata({
    locale: loc,
    title:       name,
    description: loc === "ko"
      ? `${name}의 최신 경기 결과, 예정 경기, 순위 정보를 KickVista에서 확인하세요.`
      : `${name} latest results, upcoming fixtures and standings on KickVista.`,
    path: `/team/${canonicalSlug}`,
  });
}

// ─── Labels ───────────────────────────────────────────────────────────────────

const labels = {
  en: {
    recentResults:     "Recent Results",
    upcomingFixtures:  "Upcoming Fixtures",
    standingsPosition: "League Position",
    viewFullTable:     "Full table →",
    viewAllMatches:    "All matches →",
    noResults:         "No recent results.",
    noUpcoming:        "No upcoming fixtures.",
    notInStandings:    "Not in standings.",
    pts:  "Pts",  played: "P",  won: "W",  drawn: "D",  lost: "L",  form: "Form",
  },
  ko: {
    recentResults:     "최근 결과",
    upcomingFixtures:  "다가오는 경기",
    standingsPosition: "리그 순위",
    viewFullTable:     "전체 순위 →",
    viewAllMatches:    "전체 경기 →",
    noResults:         "최근 결과가 없습니다.",
    noUpcoming:        "예정된 경기가 없습니다.",
    notInStandings:    "순위 정보가 없습니다.",
    pts:  "승점",  played: "경기",  won: "승",  drawn: "무",  lost: "패",  form: "최근",
  },
};

// ─── Page ─────────────────────────────────────────────────────────────────────

export default async function TeamPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  if (!isValidLocale(locale)) notFound();

  if (TEAM_URL_REDIRECTS[slug]) {
    redirect(`/${locale}/team/${TEAM_URL_REDIRECTS[slug]}`);
  }

  const internalSlug = resolveTeamUrlSlug(slug);
  const entry = TEAM_REGISTRY[internalSlug];
  if (!entry) notFound();

  const loc       = locale as Locale;
  const isKo      = loc === "ko";
  const t         = labels[loc];
  const league    = LEAGUE_BY_SLUG[entry.leagueSlug];
  const teamName  = isKo ? entry.nameKo : entry.nameEn;
  const leagueName = isKo ? league.nameKo : league.name;

  const jsonLd = sportsTeamJsonLd({ nameEn: entry.nameEn, nameKo: entry.nameKo, leagueName, slug, locale: loc });

  const provider = getFootballProvider();
  // No real football data source or a failed (strict) request → say so (not "no results"), and never show mock fixtures.
  const footballAvailable = isHomeFootballDataAvailable();
  const unavailableMsg = isKo ? "지금은 경기 정보를 제공할 수 없습니다." : "Match data is not available right now.";
  const teamLogo = `https://media.api-sports.io/football/teams/${entry.id}.png`;

  const [recentR, upcomingR, liveAllR, standingsR, latestPostsR, hotPostsR, squadR] = await Promise.allSettled([
    footballAvailable ? provider.fetchTeamResults(entry.id, league.id, league.season, 5, { strict: true }) : Promise.resolve([]),
    footballAvailable ? provider.fetchTeamFixturesNext(entry.id, league.id, league.season, 5, { strict: true }) : Promise.resolve([]),
    footballAvailable ? provider.fetchFixtures(league.id, undefined, league.season) : Promise.resolve([]),
    queryStandings(entry.leagueSlug),
    getPostsByTeam(internalSlug, { sort: "latest", limit: 10 }),
    getPostsByTeam(internalSlug, { sort: "hot",    limit: 5  }),
    getLiveSquad(internalSlug), // same 24h-cached calls as the squad tab
  ]);

  const recentFixtures = recentR.status      === "fulfilled" ? recentR.value      : [];
  const upcomingFixtures = upcomingR.status  === "fulfilled" ? upcomingR.value    : [];
  const liveAllFixtures  = liveAllR.status   === "fulfilled" ? liveAllR.value     : [];
  const standings      = standingsR.status   === "fulfilled" ? standingsR.value   : null;
  const EMPTY_POSTS = { posts: [], total: 0, page: 1, pageSize: 10, hasMore: false } as const;
  const latestPosts    = latestPostsR.status === "fulfilled" ? latestPostsR.value : EMPTY_POSTS;
  const hotPosts       = hotPostsR.status    === "fulfilled" ? hotPostsR.value    : EMPTY_POSTS;
  // A failed read is not "no posts" (listPosts sets failed). A rejection here is not a read failure (listPosts does not
  // throw for those) but a code error → error boundary.
  for (const r of [latestPostsR, hotPostsR]) if (r.status === "rejected") throw r.reason;
  const latestFailed   = latestPostsR.status === "rejected" || ("failed" in latestPosts && latestPosts.failed === true);
  const hotFailed      = hotPostsR.status === "rejected" || ("failed" in hotPosts && hotPosts.failed === true);

  const LIVE       = new Set(["1H", "HT", "2H", "ET", "P"]);
  const liveFixtures = liveAllFixtures.filter(
    (f) => LIVE.has(f.status) && (f.homeTeam.id === entry.id || f.awayTeam.id === entry.id)
  );
  const recentMatches   = fixturesToMatches(recentFixtures, loc);
  const liveMatches     = fixturesToMatches(liveFixtures, loc);
  const upcomingMatches = fixturesToMatches(upcomingFixtures, loc);

  const tableRows   = standings ? standingsToRows(standings, loc) : [];
  const standingRow = tableRows.find((r) => r.team === entry.nameEn || r.teamKo === entry.nameKo) ?? null;
  // Five rows around the team (fewer near the top or bottom of the table).
  const teamIdx     = standingRow ? tableRows.indexOf(standingRow) : -1;
  const snippetFrom = Math.max(0, Math.min(teamIdx - 2, tableRows.length - 5));
  const tableSnippet = teamIdx >= 0 ? tableRows.slice(snippetFrom, snippetFrom + 5) : [];
  const slugByTeamId = new Map(Object.entries(TEAM_REGISTRY).map(([s, e]) => [e.id, s]));

  // Oldest → newest, like a form guide reads.
  const formMatches = recentMatches
    .filter((m) => m.status === "finished" && m.homeScore != null && m.awayScore != null)
    .slice(0, 5)
    .reverse();

  const squad = squadR.status === "fulfilled" && squadR.value.status === "ok" ? squadR.value.players : [];
  const leaders = ([
    { key: "goals",       label: isKo ? "최다 득점" : "Top scorer" },
    { key: "assists",     label: isKo ? "최다 도움" : "Most assists" },
    { key: "appearances", label: isKo ? "최다 출전" : "Most appearances" },
  ] as const).flatMap(({ key, label }) => {
    const best = squad.reduce<(typeof squad)[number] | null>((b, p) => ((p[key] ?? 0) > (b?.[key] ?? 0) ? p : b), null);
    return best ? [{ label, player: best, value: best[key] as number }] : [];
  });

  return (
    <main className="bg-gray-50 min-h-screen">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      {/* ── Team Header with tabs ── */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-6">
        <TeamHeader
          slug={internalSlug}
          teamName={teamName}
          teamLogo={teamLogo}
          leagueSlug={entry.leagueSlug}
          leagueFlag={league.flag}
          leagueName={leagueName}
          locale={loc}
          position={standingRow?.pos}
          points={standingRow?.pts}
          form={standingRow?.form}
          activeTab={0}
        />
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">

          {/* ── Main ── */}
          <div className="lg:col-span-2 flex flex-col gap-8">

            {/* Live or next match — the same scoreboard card as the home page's featured match */}
            {(() => {
              const feature = liveMatches[0] ?? upcomingMatches[0];
              if (!feature) return null;
              const day = feature.date
                ? new Date(feature.date + "T12:00:00").toLocaleDateString(isKo ? "ko-KR" : "en-GB", { month: "short", day: "numeric", weekday: "short" })
                : undefined;
              return (
                <section>
                  <h2 className="mb-4 text-base font-bold text-gray-900">
                    {feature.status === "live" ? (isKo ? "진행 중인 경기" : "Live now") : (isKo ? "다음 경기" : "Next Match")}
                  </h2>
                  <FeaturedMatch match={feature} locale={loc} dayLabel={day} />
                </section>
              );
            })()}

            {/* Recent Results */}
            <section>
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <h2 className="text-base font-bold text-gray-900">{t.recentResults}</h2>
                </div>
                <a href={`/${loc}/league/${canonicalLeagueUrl(entry.leagueSlug)}/results`}
                   className="tap text-sm text-emerald-600 hover:text-emerald-700 font-medium no-underline transition-colors">
                  {t.viewAllMatches}
                </a>
              </div>

              {recentMatches.length === 0 ? (
                <div className="card py-10 text-center text-sm text-gray-400">
                  {footballAvailable && recentR.status === "fulfilled" ? t.noResults : unavailableMsg}
                </div>
              ) : (
                <div className="card divide-y divide-gray-100 overflow-hidden">
                  {recentMatches.map((m) => (
                    <MatchRow key={m.id} match={m} locale={loc} focusTeam={teamName} lead={<TeamMatchLead match={m} teamName={teamName} isKo={isKo} />} />
                  ))}
                </div>
              )}
            </section>

            {/* Upcoming Fixtures */}
            <section>
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <h2 className="text-base font-bold text-gray-900">{t.upcomingFixtures}</h2>
                </div>
                <a href={`/${loc}/league/${canonicalLeagueUrl(entry.leagueSlug)}/fixtures`}
                   className="tap text-sm text-emerald-600 hover:text-emerald-700 font-medium no-underline transition-colors">
                  {t.viewAllMatches}
                </a>
              </div>

              {upcomingMatches.length === 0 ? (
                <div className="card py-10 text-center text-sm text-gray-400">
                  {footballAvailable && upcomingR.status === "fulfilled" ? t.noUpcoming : unavailableMsg}
                </div>
              ) : (
                <div className="card divide-y divide-gray-100 overflow-hidden">
                  {upcomingMatches.map((m) => (
                    <MatchRow key={m.id} match={m} locale={loc} focusTeam={teamName} lead={<TeamMatchLead match={m} teamName={teamName} isKo={isKo} />} />
                  ))}
                </div>
              )}
            </section>

            {/* Fan Discussions */}
            <section>
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <h2 className="text-base font-bold text-gray-900">
                    {isKo ? "팬 토론" : "Fan Discussions"}
                  </h2>
                  {/* not filtered by club yet (WORKLOG #35) */}
                  <span className="text-xs text-gray-400">{isKo ? "커뮤니티 전체 최신 글" : "latest from the whole community"}</span>
                </div>
                <a href={`/${loc}/community`}
                   className="tap text-sm text-emerald-600 hover:text-emerald-700 font-medium no-underline transition-colors">
                  {isKo ? "전체 보기 →" : "View all →"}
                </a>
              </div>

              {latestFailed ? (
                <PostsLoadError isKo={isKo} retryHref={`/${loc}/team/${slug}`} />
              ) : latestPosts.posts.length === 0 ? (
                <div className="card p-10 text-center">
                  <div className="text-4xl mb-3">{entry.flag}</div>
                  <p className="text-gray-400 text-sm mb-4">
                    {isKo ? `아직 ${teamName} 관련 게시글이 없습니다.` : `No ${teamName} posts yet — be the first!`}
                  </p>
                  <a
                    href={`/${loc}/community/write?team=${internalSlug}`}
                    className="inline-block px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold rounded-lg no-underline transition-colors"
                  >
                    {isKo ? "첫 글 작성하기" : "Write the first post"}
                  </a>
                </div>
              ) : (
                <div className="card overflow-hidden divide-y divide-gray-100">
                  {latestPosts.posts.map((post) => {
                    const meta = CATEGORY_META[post.category as PostCategory] ?? CATEGORY_META["general"];
                    return (
                      <PostCard
                        key={post.id}
                        post={post}
                        href={`/${loc}/community/post/${post.id}`}
                        timeAgo={timeAgo(post.createdAt, isKo)}
                        category={meta}
                        aiSummary={isNewsBotPost(post)}
                        isKo={isKo}
                      />
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* ── Sidebar ── */}
          <div className="flex flex-col gap-6">

            {/* Form: last five results */}
            {formMatches.length > 0 && (
              <div className="card overflow-hidden">
                <div className="px-4 py-3 border-b border-gray-100">
                  <h3 className="text-sm font-bold text-gray-900">{isKo ? "최근 5경기" : "Form"}</h3>
                </div>
                <div className="grid grid-cols-5 gap-1 p-3">
                  {formMatches.map((m) => {
                    const isHome = m.homeTeam === teamName;
                    const diff = (isHome ? 1 : -1) * ((m.homeScore ?? 0) - (m.awayScore ?? 0));
                    const r = diff > 0 ? "W" : diff < 0 ? "L" : "D";
                    const opp = isHome ? m.awayTeam : m.homeTeam;
                    const tone = r === "W" ? "bg-emerald-600 text-white" : r === "L" ? "bg-red-500 text-white" : "bg-gray-400 text-white";
                    return (
                      <a key={m.id} href={`/${loc}/match/${m.id}`}
                         aria-label={`${isHome ? (isKo ? "홈" : "home") : (isKo ? "원정" : "away")} ${opp} ${m.homeScore}-${m.awayScore}`}
                         className="tap flex flex-col items-center gap-1.5 rounded-lg py-2 no-underline hover:bg-gray-50">
                        <TeamLogo logo={isHome ? m.awayLogo : m.homeLogo} name={opp} size={24} />
                        <span className={`rounded px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${tone}`}>
                          {m.homeScore}-{m.awayScore}
                        </span>
                      </a>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Standings Position */}
            {standingRow ? (
              <div className="card overflow-hidden">
                <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-gray-900">{t.standingsPosition}</h3>
                  <a href={`/${loc}/league/${canonicalLeagueUrl(entry.leagueSlug)}/standings`}
                     className="tap text-xs font-medium text-emerald-600 hover:text-emerald-700 no-underline transition-colors">
                    {t.viewFullTable}
                  </a>
                </div>
                <div className="grid grid-cols-[24px_minmax(0,1fr)_28px_32px_32px] gap-x-2 px-4 py-2 text-[10px] font-bold text-gray-400 border-b border-gray-100">
                  <span className="text-center">#</span>
                  <span>{isKo ? "클럽" : "Club"}</span>
                  <span className="text-center">{t.played}</span>
                  <span className="text-center">{isKo ? "득실" : "GD"}</span>
                  <span className="text-center">{t.pts}</span>
                </div>
                {tableSnippet.map((r) => {
                  const isTeam = r === standingRow;
                  const rowSlug = slugByTeamId.get(r.teamId);
                  const cells = (
                    <>
                      <span className="text-center text-xs font-bold tabular-nums text-gray-500">{r.pos}</span>
                      <span className="flex min-w-0 items-center gap-1.5">
                        <TeamLogo logo={r.logo} name={r.displayName} size={18} />
                        <span className={`truncate text-xs ${isTeam ? "font-bold text-gray-900" : "font-medium text-gray-700"}`}>{r.displayName}</span>
                      </span>
                      <span className="text-center text-[11px] tabular-nums text-gray-500">{r.played}</span>
                      <span className="text-center text-[11px] tabular-nums text-gray-500">{r.gd}</span>
                      <span className={`text-center text-xs tabular-nums text-gray-900 ${isTeam ? "font-black" : "font-bold"}`}>{r.pts}</span>
                    </>
                  );
                  const cls = `grid grid-cols-[24px_minmax(0,1fr)_28px_32px_32px] items-center gap-x-2 px-4 py-2.5 ${isTeam ? "bg-emerald-50/60" : ""}`;
                  return rowSlug && !isTeam ? (
                    <a key={r.teamId} href={`/${loc}/team/${canonicalTeamUrl(rowSlug)}`} className={`${cls} no-underline hover:bg-gray-50 transition-colors`}>{cells}</a>
                  ) : (
                    <div key={r.teamId} className={cls} aria-current={isTeam ? "true" : undefined}>{cells}</div>
                  );
                })}
              </div>
            ) : (
              <div className="card py-8 text-center text-sm text-gray-400">
                {t.notInStandings}
              </div>
            )}

            {/* Squad leaders (league season stats from the squad tab's data) */}
            {leaders.length > 0 && (
              <div className="card overflow-hidden">
                <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-gray-900">{isKo ? "팀 내 기록 1위" : "Team leaders"}</h3>
                  <a href={`/${loc}/team/${slug}/squad`}
                     className="tap text-xs font-medium text-emerald-600 hover:text-emerald-700 no-underline transition-colors">
                    {isKo ? "선수단 →" : "Squad →"}
                  </a>
                </div>
                <div className="divide-y divide-gray-100">
                  {leaders.map(({ label, player, value }) => (
                    <a key={label} href={`/${loc}/player/${player.id}`}
                       className="flex items-center gap-3 px-4 py-2.5 no-underline hover:bg-gray-50 transition-colors">
                      <PlayerPhoto id={player.id} size={36} />
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] text-gray-400">{label}</div>
                        <div className="truncate text-sm font-semibold text-gray-900">{isKo ? (player.nameKo ?? player.name) : player.name}</div>
                      </div>
                      <span className="text-lg font-black tabular-nums text-gray-900">{value}</span>
                    </a>
                  ))}
                </div>
              </div>
            )}

            {/* Hot Discussions */}
            <div className="card overflow-hidden">
              <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
                <h3 className="text-sm font-bold text-gray-900">
                  {isKo ? "인기 토론" : "Hot Discussions"}
                </h3>
                <a href={`/${loc}/community`}
                   className="tap text-xs font-medium text-emerald-600 hover:text-emerald-700 no-underline transition-colors">
                  {isKo ? "전체 보기 →" : "View all →"}
                </a>
              </div>

              {hotFailed ? (
                <div className="p-3"><PostsLoadError isKo={isKo} retryHref={`/${loc}/team/${slug}`} /></div>
              ) : hotPosts.posts.length === 0 ? (
                <div className="px-4 py-5 text-center">
                  <p className="text-xs text-gray-400 mb-2">{isKo ? "아직 게시글이 없습니다." : "No posts yet."}</p>
                  <a href={`/${loc}/community/write?team=${internalSlug}`}
                     className="text-xs text-emerald-600 font-medium no-underline hover:text-emerald-700 transition-colors">
                    {isKo ? "첫 글 쓰기 →" : "Write the first post →"}
                  </a>
                </div>
              ) : (
                <>
                  {hotPosts.posts.map((post, idx) => (
                    <a
                      key={post.id}
                      href={`/${loc}/community/post/${post.id}`}
                      className={`flex gap-3 px-4 py-3 no-underline hover:bg-gray-50 transition-colors ${idx < hotPosts.posts.length - 1 ? "border-b border-gray-100" : ""}`}
                    >
                      <span className={`text-sm font-black shrink-0 min-w-4 ${idx < 3 ? "text-emerald-600" : "text-gray-400"}`}>
                        {idx + 1}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium text-gray-800 leading-snug line-clamp-2 mb-1">{post.title}</div>
                        <div className="flex gap-3 text-xs text-gray-400">
                          <span>▲ {post.likeCount}</span>
                          <span>{isKo ? "댓글" : "Comments"} {post.commentCount}</span>
                          <span>{timeAgo(post.createdAt, isKo)}</span>
                        </div>
                      </div>
                    </a>
                  ))}
                  <div className="px-4 py-3 border-t border-gray-100">
                    <a
                      href={`/${loc}/community/write?team=${internalSlug}`}
                      className="block text-center py-2 rounded-xl text-xs font-bold text-gray-800 bg-gray-100 hover:bg-gray-200 no-underline transition-colors"
                    >
                      {isKo ? "글쓰기" : "Write a Post"}
                    </a>
                  </div>
                </>
              )}
            </div>

            <AdSlot slotId={`team-${slug}-sidebar`} size="rectangle" />
          </div>
        </div>
      </div>
    </main>
  );
}
