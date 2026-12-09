import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { isValidLocale, type Locale } from "@/lib/i18n";
import { buildMetadata, notFoundMetadata } from "@/lib/seo/metadata";
import { getFootballProvider } from "@/lib/football/provider";
import { LEAGUE_BY_SLUG } from "@/lib/football/constants";
import { fixturesToMatches } from "@/lib/football/adapters";
import { queryStandings, isHomeFootballDataAvailable } from "@/lib/football/query";
import { standingsToRows } from "@/lib/football/adapters";
import { TEAM_REGISTRY } from "@/lib/football/teamRegistry";
import { TEAM_URL_REDIRECTS, resolveTeamUrlSlug, canonicalLeagueUrl, canonicalTeamUrl } from "@/lib/football/slugs";
import { TeamLogo } from "@/components/ui/TeamLogo";
import TeamHeader from "@/components/teams/TeamHeader";

// Rendered on the first visit, then served from cache (ISR) and re-rendered at most every 300s. The empty
// generateStaticParams means nothing is pre-built (no Football API calls at build time; 250+ team×locale pages).
export const revalidate = 300;
export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string; slug: string }> }): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isValidLocale(locale)) return {};
  const entry = TEAM_REGISTRY[resolveTeamUrlSlug(slug)];
  if (!entry) return notFoundMetadata(locale as Locale, "team");
  const loc = locale as Locale;
  const name = loc === "ko" ? entry.nameKo : entry.nameEn;
  return buildMetadata({ locale: loc, title: `${name} ${loc === "ko" ? "경기" : "Matches"}`, path: `/team/${canonicalTeamUrl(resolveTeamUrlSlug(slug))}/matches` });
}

const FORM_BG: Record<string, string> = {
  W: "bg-emerald-50 text-emerald-700",
  D: "bg-amber-100 text-amber-700",
  L: "bg-red-100 text-red-600",
};

export default async function TeamMatchesPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  if (!isValidLocale(locale)) notFound();
  if (TEAM_URL_REDIRECTS[slug]) redirect(`/${locale}/team/${TEAM_URL_REDIRECTS[slug]}/matches`);

  const internalSlug = resolveTeamUrlSlug(slug);
  const entry = TEAM_REGISTRY[internalSlug];
  if (!entry) notFound();

  const loc = locale as Locale;
  const isKo = loc === "ko";
  const league = LEAGUE_BY_SLUG[entry.leagueSlug];
  const teamName = isKo ? entry.nameKo : entry.nameEn;
  const leagueName = isKo ? league.nameKo : league.name;
  const teamLogo = `https://media.api-sports.io/football/teams/${entry.id}.png`;
  const footballAvailable = isHomeFootballDataAvailable();

  const provider = getFootballProvider();
  const [recentR, upcomingR, standingsR] = await Promise.allSettled([
    footballAvailable ? provider.fetchTeamResults(entry.id, league.id, league.season, 10) : Promise.resolve([]),
    footballAvailable ? provider.fetchTeamFixturesNext(entry.id, league.id, league.season, 10) : Promise.resolve([]),
    queryStandings(entry.leagueSlug),
  ]);

  const recentFixtures = recentR.status === "fulfilled" ? recentR.value : [];
  const upcomingFixtures = upcomingR.status === "fulfilled" ? upcomingR.value : [];
  const standings = standingsR.status === "fulfilled" ? standingsR.value : null;
  const standingRow = standings ? standingsToRows(standings).find((r) => r.team === entry.nameEn || r.teamKo === entry.nameKo) : null;

  const recentMatches = fixturesToMatches(recentFixtures, loc);
  const upcomingMatches = fixturesToMatches(upcomingFixtures, loc);

  return (
    <main className="min-h-screen bg-gray-50">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 pt-6 pb-16 sm:px-6 lg:px-8">
        <TeamHeader
          slug={internalSlug} teamName={teamName} teamLogo={teamLogo}
          leagueSlug={entry.leagueSlug} leagueFlag={league.flag} leagueName={leagueName}
          locale={loc} position={standingRow?.pos} points={standingRow?.pts} form={standingRow?.form}
          activeTab={1}
        />

        {/* Recent Results */}
        <section>
          <h2 className="text-lg font-bold text-gray-900 mb-4">{isKo ? "최근 결과" : "Recent Results"}</h2>
          {recentMatches.length === 0 ? (
            <div className="card py-10 text-center text-sm text-gray-400">
              {isKo ? "최근 결과가 없습니다." : "No recent results."}
            </div>
          ) : (
            <div className="card overflow-hidden divide-y divide-gray-100">
              {recentMatches.map((m) => {
                const isHome = m.homeTeam === teamName;
                const scored = isHome ? m.homeScore : m.awayScore;
                const conceded = isHome ? m.awayScore : m.homeScore;
                const won = (scored ?? 0) > (conceded ?? 0);
                const lost = (scored ?? 0) < (conceded ?? 0);
                const result = won ? "W" : lost ? "L" : "D";
                return (
                  <a key={m.id} href={`/${loc}/match/${m.id}`} className="flex items-center justify-between px-3 sm:px-5 py-2.5 sm:py-3 no-underline hover:bg-gray-50 transition-colors">
                    <div className="flex flex-col items-center gap-1 shrink-0 mr-3">
                      <span className={`inline-flex items-center justify-center w-6 h-6 rounded-md text-xs font-black ${FORM_BG[result] ?? "bg-gray-100 text-gray-500"}`}>{result}</span>
                      {m.date && (
                        <span className="text-[10px] text-gray-400 tabular-nums">
                          {new Date(m.date + "T12:00:00").toLocaleDateString(isKo ? "ko-KR" : "en-GB", { month: "numeric", day: "numeric" })}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      <TeamLogo logo={m.homeLogo} name={m.homeTeam} size={20} />
                      <span className={`truncate text-sm ${m.homeTeam === teamName ? "font-bold text-gray-900" : "font-medium text-gray-500"}`}>{m.homeTeam}</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0 mx-3 bg-gray-100 rounded-lg px-3 py-1">
                      <span className="text-sm font-black text-gray-900 tabular-nums">{m.homeScore}</span>
                      <span className="text-gray-400 text-xs">-</span>
                      <span className="text-sm font-black text-gray-900 tabular-nums">{m.awayScore}</span>
                    </div>
                    <div className="flex items-center gap-2 flex-1 min-w-0 justify-end">
                      <span className={`truncate text-right text-sm ${m.awayTeam === teamName ? "font-bold text-gray-900" : "font-medium text-gray-500"}`}>{m.awayTeam}</span>
                      <TeamLogo logo={m.awayLogo} name={m.awayTeam} size={20} />
                    </div>
                  </a>
                );
              })}
            </div>
          )}
        </section>

        {/* Upcoming */}
        <section>
          <h2 className="text-lg font-bold text-gray-900 mb-4">{isKo ? "다가오는 경기" : "Upcoming Fixtures"}</h2>
          {upcomingMatches.length === 0 ? (
            <div className="card py-10 text-center text-sm text-gray-400">
              {isKo ? "예정된 경기가 없습니다." : "No upcoming fixtures."}
            </div>
          ) : (
            <div className="card overflow-hidden divide-y divide-gray-100">
              {upcomingMatches.map((m) => (
                <div key={m.id} className="flex items-center justify-between px-3 sm:px-5 py-2.5 sm:py-3">
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    <TeamLogo logo={m.homeLogo} name={m.homeTeam} size={20} />
                    <span className={`truncate text-sm ${m.homeTeam === teamName ? "font-bold text-gray-900" : "font-medium text-gray-500"}`}>{m.homeTeam}</span>
                  </div>
                  <div className="flex flex-col items-center gap-0.5 shrink-0 mx-3">
                    {m.time && <span className="text-xs font-bold text-emerald-600 bg-emerald-50 border border-emerald-200 rounded-md px-2.5 py-1">{m.time}</span>}
                    {m.date && (
                      <span className="text-[10px] text-gray-400 tabular-nums">
                        {new Date(m.date + "T12:00:00").toLocaleDateString(isKo ? "ko-KR" : "en-GB", { month: "short", day: "numeric" })}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 flex-1 min-w-0 justify-end">
                    <span className={`truncate text-right text-sm ${m.awayTeam === teamName ? "font-bold text-gray-900" : "font-medium text-gray-500"}`}>{m.awayTeam}</span>
                    <TeamLogo logo={m.awayLogo} name={m.awayTeam} size={20} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
