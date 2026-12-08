import { notFound, redirect } from "next/navigation";
import { isValidLocale, type Locale } from "@/lib/i18n";
import { buildMetadata, notFoundMetadata } from "@/lib/seo/metadata";
import type { LeagueSlug } from "@/lib/football/types";
import { LEAGUE_BY_SLUG } from "@/lib/football/constants";
import { queryRecentResults, isHomeFootballDataAvailable } from "@/lib/football/query";
import { fixturesToMatches } from "@/lib/football/adapters";
import { finishLabel } from "@/lib/match/finish";
import LeagueHeader from "@/components/league/LeagueHeader";
import AdSlot from "@/components/ads/AdSlot";
import { TeamLogo } from "@/components/ui/TeamLogo";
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

export async function generateStaticParams() {
  const locales = ["ko", "en"];
  return ALL_VALID_LEAGUE_URL_SLUGS.flatMap((slug) =>
    locales.map((locale) => ({ locale, slug }))
  );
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

/** Parse round string like "Regular Season - 15" to a short label. */
function formatRound(round: string, locale: Locale): string {
  const m = round.match(/(\d+)\s*$/);
  if (m) return locale === "ko" ? `${m[1]}R` : `MD ${m[1]}`;
  return round;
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
          <div className="flex flex-col items-center justify-center py-16 bg-white rounded-xl border border-gray-200">
            <span className="text-4xl mb-3">📋</span>
            <p className="text-sm text-gray-400">{noResults}</p>
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            {sortedDates.map((dateKey) => (
              <div key={dateKey}>
                {/* Date header */}
                <div className="flex items-center gap-3 mb-2.5 px-1">
                  <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">
                    {dateKey !== "unknown" ? formatDateLabel(dateKey, loc) : (isKo ? "날짜 미정" : "Date unknown")}
                  </span>
                  <div className="flex-1 h-px bg-gray-200" />
                  <span className="text-xs text-gray-400">{grouped[dateKey].length}</span>
                </div>

                {/* Match rows for this date */}
                <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden divide-y divide-gray-50">
                  {grouped[dateKey].map((m) => {
                    const homeWin = (m.homeScore ?? 0) > (m.awayScore ?? 0);
                    const awayWin = (m.awayScore ?? 0) > (m.homeScore ?? 0);

                    return (
                      <a
                        key={m.id}
                        href={`/${loc}/match/${m.id}`}
                        className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50 transition-colors no-underline"
                      >
                        {/* Round badge */}
                        {m.round && (
                          <span className="hidden sm:inline-flex text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-100 rounded px-1.5 py-0.5 shrink-0">
                            {formatRound(m.round, loc)}
                          </span>
                        )}

                        {/* Home team */}
                        <div className="flex items-center gap-2 justify-end flex-1 min-w-0">
                          <span
                            className="truncate text-sm"
                            style={{
                              fontWeight: homeWin ? 700 : 500,
                              color: homeWin ? "#111827" : "#6b7280",
                              textAlign: "right",
                            }}
                          >
                            {m.homeTeam}
                          </span>
                          <TeamLogo logo={m.homeLogo} name={m.homeTeam} size={22} />
                        </div>

                        {/* Score */}
                        <div className="flex items-center shrink-0">
                          <div className="flex items-center bg-gray-50 border border-gray-200 rounded-lg overflow-hidden">
                            <span
                              className="tabular-nums text-sm font-black px-2.5 py-1 min-w-[1.75rem] text-center"
                              style={{ color: homeWin ? "#059669" : "#111827" }}
                            >
                              {m.homeScore ?? "–"}
                            </span>
                            <span className="text-gray-300 text-xs">:</span>
                            <span
                              className="tabular-nums text-sm font-black px-2.5 py-1 min-w-[1.75rem] text-center"
                              style={{ color: awayWin ? "#059669" : "#111827" }}
                            >
                              {m.awayScore ?? "–"}
                            </span>
                          </div>
                          <span className="text-[10px] text-gray-400 font-semibold ml-1.5 shrink-0" data-result-kind={m.finishKind ?? m.status}>
                            {finishLabel(m, loc)}
                          </span>
                        </div>

                        {/* Away team */}
                        <div className="flex items-center gap-2 flex-1 min-w-0">
                          <TeamLogo logo={m.awayLogo} name={m.awayTeam} size={22} />
                          <span
                            className="truncate text-sm"
                            style={{
                              fontWeight: awayWin ? 700 : 500,
                              color: awayWin ? "#111827" : "#6b7280",
                            }}
                          >
                            {m.awayTeam}
                          </span>
                        </div>

                        {/* Chevron */}
                        <svg
                          width="14" height="14" viewBox="0 0 24 24"
                          fill="none" stroke="#d1d5db" strokeWidth="2.5"
                          strokeLinecap="round" strokeLinejoin="round"
                          className="shrink-0 hidden sm:block"
                        >
                          <path d="M9 18l6-6-6-6" />
                        </svg>
                      </a>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        <AdSlot slotId="results-bottom" size="leaderboard" />
      </div>
    </main>
  );
}
