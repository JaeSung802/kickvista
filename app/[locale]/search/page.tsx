import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isValidLocale, type Locale } from "@/lib/i18n";
import { buildMetadata } from "@/lib/seo/metadata";
import { searchLocal, SEARCH_MAX_QUERY } from "@/lib/search/local";
import { canonicalLeagueUrl } from "@/lib/football/slugs";
import type { LeagueSlug } from "@/lib/football/types";
import { PageHeader, StateBox, cardCls } from "@/components/ui/kv";
import { TeamLogo } from "@/components/ui/TeamLogo";
import { LeagueLogo } from "@/components/ui/LeagueLogo";
import { AI_ANALYSIS_LISTED } from "@/lib/analysis/visibility";

// ─── Metadata ─────────────────────────────────────────────────────────────────

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!isValidLocale(locale)) return {};
  const loc = locale as Locale;
  const { q } = await searchParams;
  const query = q?.trim() ?? "";
  return buildMetadata({
    locale: loc,
    title:
      loc === "ko"
        ? query
          ? `"${query}" 검색 결과`
          : "검색"
        : query
        ? `Search results for "${query}"`
        : "Search",
    description:
      loc === "ko"
        ? "킥비스타에서 리그, 팀, 경기를 검색하세요."
        : "Search for leagues, teams, and matches on KickVista.",
    path: "/search",
    noIndex: true, // search results pages should not be indexed
  });
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default async function SearchPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string }>;
}) {
  const { locale } = await params;
  if (!isValidLocale(locale)) notFound();

  const loc   = locale as Locale;
  const isKo  = loc === "ko";
  const { q } = await searchParams;
  const query = (typeof q === "string" ? q : "").trim().slice(0, SEARCH_MAX_QUERY);
  // Local data only (leagues + team registry): no provider or database call per search.
  const result = searchLocal(query, loc);
  const hitCount = result.leagues.length + result.teams.length;

  const labels = {
    ko: {
      heading:        "검색",
      placeholder:    "리그·팀 이름 (예: 아스널, 라리가)",
      searchBtn:      "검색",
      noResults:      "검색 결과가 없습니다",
      noResultsHint:  `"${query}"와 일치하는 리그나 팀을 찾지 못했습니다. 한글 또는 영문 이름으로 다시 검색해 보세요.`,
      emptyHint:      "리그 이름이나 팀 이름(한글·영문)으로 검색할 수 있습니다.",
      scopeNote:      "리그와 팀 이름을 검색합니다. 선수·경기 검색은 아직 지원하지 않습니다.",
      resultCount:    (n: number) => `"${query}" 검색 결과 ${n}건`,
      leaguesHeading: "리그",
      teamsHeading:   "팀",
      backHome:       "홈으로 돌아가기",
      suggestions:    "바로가기",
      suggestionItems: [
        { label: "프리미어리그 순위",    href: `/${loc}/league/epl/standings` },
        { label: "라리가 경기 일정",      href: `/${loc}/league/la-liga/fixtures` },
        ...(AI_ANALYSIS_LISTED ? [{ label: "AI 경기 분석",          href: `/${loc}/analysis` }] : []),
        { label: "팬 커뮤니티",           href: `/${loc}/community` },
      ],
    },
    en: {
      heading:        "Search",
      placeholder:    "League or team name (e.g. Arsenal, LaLiga)",
      searchBtn:      "Search",
      noResults:      "No results found",
      noResultsHint:  `No league or team matches "${query}". Try the English or Korean name.`,
      emptyHint:      "Search by league or team name (English or Korean).",
      scopeNote:      "Searches league and team names. Player and match search is not available yet.",
      resultCount:    (n: number) => `${n} result${n === 1 ? "" : "s"} for "${query}"`,
      leaguesHeading: "Leagues",
      teamsHeading:   "Teams",
      backHome:       "Back to Home",
      suggestions:    "Shortcuts",
      suggestionItems: [
        { label: "Premier League Standings", href: `/${loc}/league/epl/standings` },
        { label: "La Liga Fixtures",          href: `/${loc}/league/la-liga/fixtures` },
        ...(AI_ANALYSIS_LISTED ? [{ label: "AI Match Analysis",         href: `/${loc}/analysis` }] : []),
        { label: "Fan Community",             href: `/${loc}/community` },
      ],
    },
  };

  const tx = labels[loc];

  return (
    <main className="bg-gray-50 min-h-screen">
      {/* ── Search header ──────────────────────────────────────────────────── */}
      <div>
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <PageHeader title={tx.heading} description={tx.scopeNote} />

          {/* Search bar */}
          <form action={`/${loc}/search`} method="GET">
            <div className="flex gap-2">
              <label htmlFor="site-search" className="sr-only">{tx.heading}</label>
              <input
                id="site-search"
                name="q"
                type="search"
                defaultValue={query}
                placeholder={tx.placeholder}
                maxLength={SEARCH_MAX_QUERY}
                autoFocus={!query}
                className="flex-1 h-11 px-4 text-sm text-gray-900 bg-white border border-gray-300 rounded-xl placeholder-gray-400 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition-colors"
              />
              <button
                type="submit"
                className="h-11 px-4 sm:px-5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold rounded-xl transition-colors shrink-0"
              >
                {tx.searchBtn}
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* ── Body ────────────────────────────────────────────────────────────── */}
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-16">

        {hitCount > 0 ? (
          <div data-search-state="results" className="flex flex-col gap-6">
            <p className="text-sm text-gray-500" role="status">{tx.resultCount(hitCount)}</p>
            {result.leagues.length > 0 && (
              <section aria-labelledby="search-leagues">
                <h2 id="search-leagues" className="text-xs font-bold text-gray-500 mb-2">{tx.leaguesHeading}</h2>
                <ul className="card divide-y divide-gray-100 overflow-hidden">
                  {result.leagues.map((l) => (
                    <li key={l.slug}>
                      <a href={`/${loc}/league/${canonicalLeagueUrl(l.slug as LeagueSlug)}`} data-search-hit="league" className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600">
                        <LeagueLogo logo={l.logo} name={l.name} flag={l.flag} size={28} />
                        <div className="min-w-0 flex-1">
                          <span className="font-semibold text-gray-900 truncate block">{l.name}</span>
                          <span className="text-xs text-gray-400">{l.flag} {l.country}</span>
                        </div>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#d1d5db" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="shrink-0"><path d="M9 18l6-6-6-6" /></svg>
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {result.teams.length > 0 && (
              <section aria-labelledby="search-teams">
                <h2 id="search-teams" className="text-xs font-bold text-gray-500 mb-2">{tx.teamsHeading}</h2>
                <ul className="card divide-y divide-gray-100 overflow-hidden">
                  {result.teams.map((t) => (
                    <li key={t.slug}>
                      <a href={`/${loc}/team/${t.slug}`} data-search-hit="team" className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600">
                        <TeamLogo logo={`https://media.api-sports.io/football/teams/${t.teamId}.png`} name={t.name} size={28} />
                        <div className="min-w-0 flex-1">
                          <span className="font-semibold text-gray-900 truncate block">{t.name}</span>
                          <span className="text-xs text-gray-400">{t.leagueName}</span>
                        </div>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#d1d5db" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="shrink-0"><path d="M9 18l6-6-6-6" /></svg>
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        ) : (
        /* Before searching: a hint + shortcuts. No match: say so + the same shortcuts (no "back home" detour). */
        <div data-search-state={query ? "no-results" : "empty"} className="flex flex-col gap-6">
          {query ? (
            <StateBox kind="empty" title={tx.noResults}>{tx.noResultsHint}</StateBox>
          ) : (
            <p className="text-sm text-gray-500">{tx.emptyHint}</p>
          )}
          <section aria-labelledby="search-shortcuts">
            <h2 id="search-shortcuts" className="mb-2 text-xs font-bold text-gray-500">{tx.suggestions}</h2>
            <ul className={`${cardCls} divide-y divide-gray-100 overflow-hidden`}>
              {tx.suggestionItems.map((item) => (
                <li key={item.href}>
                  <a href={item.href} className="flex items-center justify-between px-4 py-3 text-sm font-medium text-gray-700 hover:bg-gray-50 hover:text-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600">
                    <span>{item.label}</span>
                    <span aria-hidden="true" className="text-gray-300">→</span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        </div>
        )}
      </div>
    </main>
  );
}
