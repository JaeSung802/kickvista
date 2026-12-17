import { notFound, redirect } from "next/navigation";
import { isValidLocale, type Locale } from "@/lib/i18n";
import { buildMetadata, notFoundMetadata } from "@/lib/seo/metadata";
import type { LeagueSlug } from "@/lib/football/types";
import { LEAGUE_BY_SLUG } from "@/lib/football/constants";
import { queryRecentResults, isHomeFootballDataAvailable } from "@/lib/football/query";
import { fixturesToMatches } from "@/lib/football/adapters";
import LeagueHeader from "@/components/league/LeagueHeader";
import AdSlot from "@/components/ads/AdSlot";
import { MatchRow } from "@/components/match/MatchRow";
import type { Metadata } from "next";
import {
  ALL_VALID_LEAGUE_URL_SLUGS,
  LEAGUE_URL_REDIRECTS,
  resolveLeagueUrlSlug,
  canonicalLeagueUrl,
} from "@/lib/football/slugs";

export const revalidate = 3600; // 1h ISR

function isValidLeagueUrlSlug(value: string): boolean {
  return ALL_VALID_LEAGUE_URL_SLUGS.includes(value);
}

// Empty: league pages are rendered on the first visit and then cached (ISR, `revalidate` above) — pre-building
// every slug×locale×tab at deploy would call the Football API at build time.
export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isValidLocale(locale)) return {};
  if (!isValidLeagueUrlSlug(slug)) return notFoundMetadata(locale as Locale, "league");
  const loc          = locale as Locale;
  const internalSlug = resolveLeagueUrlSlug(slug) as LeagueSlug;
  const league       = LEAGUE_BY_SLUG[internalSlug];
  const name         = league ? (loc === "ko" ? league.nameKo : league.name) : slug;
  const urlSlug      = canonicalLeagueUrl(internalSlug);

  return buildMetadata({
    locale: loc,
    title:       loc === "ko" ? `${name} 경기 결과` : `${name} Results`,
    description: loc === "ko"
      ? `${name} 최신 경기 결과와 스코어를 KickVista에서 확인하세요.`
      : `Check the latest ${name} match results and scores on KickVista.`,
    path: `/league/${urlSlug}/results`,
  });
}

function formatDateLabel(dateStr: string, locale: Locale): string {
  const d = new Date(dateStr + "T12:00:00Z");
  if (locale === "ko") {
    return d.toLocaleDateString("ko-KR", { month: "long", day: "numeric", weekday: "short" });
  }
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "long" });
}

export default async function LeagueResultsPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  if (!isValidLocale(locale) || !isValidLeagueUrlSlug(slug)) notFound();

  if (LEAGUE_URL_REDIRECTS[slug]) {
    redirect(`/${locale}/league/${LEAGUE_URL_REDIRECTS[slug]}/results`);
  }

  const loc          = locale as Locale;
  const internalSlug = resolveLeagueUrlSlug(slug) as LeagueSlug;
  const isKo         = loc === "ko";

  // A failed request throws: the error boundary (not cached) instead of "no results yet"; on revalidation the last good page stays.
  const fixtures = await queryRecentResults(internalSlug, 30);
  const matches  = fixturesToMatches(fixtures, loc);

  // Group by date (most recent first)
  const grouped = matches.reduce<Record<string, typeof matches>>((acc, m) => {
    const key = m.date ?? "unknown";
    (acc[key] ??= []).push(m);
    return acc;
  }, {});
  const sortedDates = Object.keys(grouped).sort((a, b) => b.localeCompare(a));

  const noResults = !isHomeFootballDataAvailable()
    ? (isKo ? "지금은 경기 정보를 제공할 수 없습니다." : "Match data is not available right now.")
    : (isKo ? "이 리그의 결과가 아직 없습니다." : "No results yet for this league.");

  return (
    <main className="min-h-screen bg-gray-50">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 pt-6 pb-16 sm:px-6 lg:px-8">
        <LeagueHeader slug={internalSlug} locale={loc} activeTab={2} />

        <div>
          <h2 className="text-lg font-bold text-gray-900">{isKo ? "경기 결과" : "Results"}</h2>
          <p className="mt-0.5 text-sm text-gray-500">
            {isKo ? "최근 완료된 경기" : "Latest finished matches"}
          </p>
        </div>

        {matches.length === 0 ? (
          <div className="card flex flex-col items-center justify-center py-16">
            <p className="text-sm text-gray-400">{noResults}</p>
          </div>
        ) : (
          <div className="flex max-w-3xl flex-col gap-4">
            {sortedDates.map((dateKey) => (
              <section key={dateKey} className="card overflow-hidden">
                <h3 className="flex items-center gap-2 border-b border-gray-100 px-4 py-2.5 text-[13px] font-semibold text-gray-700">
                  {dateKey !== "unknown" ? formatDateLabel(dateKey, loc) : (isKo ? "날짜 미정" : "Date unknown")}
                  <span className="ml-auto text-xs font-normal text-gray-400">{grouped[dateKey].length}</span>
                </h3>
                <div className="divide-y divide-gray-100">
                  {grouped[dateKey].map((m) => <MatchRow key={m.id} match={m} locale={loc} />)}
                </div>
              </section>
            ))}
          </div>
        )}

        <AdSlot slotId="results-bottom" size="leaderboard" />
      </div>
    </main>
  );
}
