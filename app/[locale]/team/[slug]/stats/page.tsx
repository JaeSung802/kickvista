import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { isValidLocale, type Locale } from "@/lib/i18n";
import { buildMetadata, notFoundMetadata } from "@/lib/seo/metadata";
import { getFootballProvider } from "@/lib/football/provider";
import { LEAGUE_BY_SLUG } from "@/lib/football/constants";
import { queryStandings, isHomeFootballDataAvailable } from "@/lib/football/query";
import { standingsToRows } from "@/lib/football/adapters";
import { TEAM_REGISTRY } from "@/lib/football/teamRegistry";
import { TEAM_URL_REDIRECTS, resolveTeamUrlSlug, canonicalTeamUrl } from "@/lib/football/slugs";
import TeamHeader from "@/components/teams/TeamHeader";
import type { TeamStatistics } from "@/lib/football/types";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ locale: string; slug: string }> }): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isValidLocale(locale)) return {};
  const entry = TEAM_REGISTRY[resolveTeamUrlSlug(slug)];
  if (!entry) return notFoundMetadata(locale as Locale, "team");
  const loc = locale as Locale;
  const name = loc === "ko" ? entry.nameKo : entry.nameEn;
  return buildMetadata({ locale: loc, title: `${name} ${loc === "ko" ? "통계" : "Stats"}`, path: `/team/${canonicalTeamUrl(resolveTeamUrlSlug(slug))}/stats` });
}

export default async function TeamStatsPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  if (!isValidLocale(locale)) notFound();
  if (TEAM_URL_REDIRECTS[slug]) redirect(`/${locale}/team/${TEAM_URL_REDIRECTS[slug]}/stats`);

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

  const [standingsR, statsR] = await Promise.allSettled([
    queryStandings(entry.leagueSlug),
    footballAvailable ? getFootballProvider().fetchTeamStatistics(league.id, league.season, entry.id) : Promise.resolve(null),
  ]);

  const standings = standingsR.status === "fulfilled" ? standingsR.value : null;
  const stats: TeamStatistics | null = statsR.status === "fulfilled" ? statsR.value : null;
  const standingRow = standings ? standingsToRows(standings).find((r) => r.team === entry.nameEn || r.teamKo === entry.nameKo) : null;

  function StatRow({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
    return (
      <div className="flex items-center justify-between py-3 border-b border-gray-50 last:border-0">
        <div>
          <span className="text-sm text-gray-700">{label}</span>
          {sub && <span className="text-xs text-gray-400 ml-2">{sub}</span>}
        </div>
        <span className="text-sm font-bold text-gray-900 tabular-nums">{value}</span>
      </div>
    );
  }

  function SplitStat({ label, home, away, total }: { label: string; home: number; away: number; total: number }) {
    return (
      <div className="flex items-center justify-between py-3 border-b border-gray-50 last:border-0">
        <span className="text-sm text-gray-700">{label}</span>
        <div className="flex items-center gap-4 text-sm tabular-nums">
          <span className="text-gray-500">{home} <span className="text-[10px] text-gray-400">H</span></span>
          <span className="text-gray-500">{away} <span className="text-[10px] text-gray-400">A</span></span>
          <span className="font-bold text-gray-900">{total}</span>
        </div>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-gray-50">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 pt-6 pb-16 sm:px-6 lg:px-8">
        <TeamHeader
          slug={internalSlug} teamName={teamName} teamLogo={teamLogo}
          leagueSlug={entry.leagueSlug} leagueFlag={league.flag} leagueName={leagueName}
          locale={loc} position={standingRow?.pos} points={standingRow?.pts} form={standingRow?.form}
          activeTab={4}
        />

        <h2 className="text-lg font-bold text-gray-900">{isKo ? "팀 통계" : "Team Stats"}</h2>

        {!stats ? (
          <div className="bg-white rounded-xl border border-gray-200 py-16 text-center">
            <span className="text-4xl mb-3 block">📊</span>
            <p className="text-sm text-gray-400">{isKo ? "팀 통계 정보를 불러올 수 없습니다." : "Team statistics are not available."}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Results */}
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              <div className="px-4 py-3 border-b border-gray-100 bg-gray-50">
                <h3 className="text-sm font-bold text-gray-800">{isKo ? "경기 결과" : "Match Results"}</h3>
              </div>
              <div className="px-4">
                <SplitStat label={isKo ? "경기" : "Played"} home={stats.played.home} away={stats.played.away} total={stats.played.total} />
                <SplitStat label={isKo ? "승" : "Wins"} home={stats.wins.home} away={stats.wins.away} total={stats.wins.total} />
                <SplitStat label={isKo ? "무" : "Draws"} home={stats.draws.home} away={stats.draws.away} total={stats.draws.total} />
                <SplitStat label={isKo ? "패" : "Losses"} home={stats.losses.home} away={stats.losses.away} total={stats.losses.total} />
              </div>
            </div>

            {/* Goals */}
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              <div className="px-4 py-3 border-b border-gray-100 bg-gray-50">
                <h3 className="text-sm font-bold text-gray-800">{isKo ? "골" : "Goals"}</h3>
              </div>
              <div className="px-4">
                <SplitStat label={isKo ? "득점" : "Goals For"} home={stats.goalsFor.home} away={stats.goalsFor.away} total={stats.goalsFor.total} />
                <SplitStat label={isKo ? "실점" : "Goals Against"} home={stats.goalsAgainst.home} away={stats.goalsAgainst.away} total={stats.goalsAgainst.total} />
                <StatRow label={isKo ? "경기당 평균 득점" : "Avg Goals For"} value={stats.avgGoalsFor.toFixed(2)} />
                <StatRow label={isKo ? "경기당 평균 실점" : "Avg Goals Against"} value={stats.avgGoalsAgainst.toFixed(2)} />
              </div>
            </div>

            {/* Clean Sheets */}
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              <div className="px-4 py-3 border-b border-gray-100 bg-gray-50">
                <h3 className="text-sm font-bold text-gray-800">{isKo ? "무실점" : "Clean Sheets"}</h3>
              </div>
              <div className="px-4">
                <SplitStat label={isKo ? "무실점 경기" : "Clean Sheets"} home={stats.cleanSheets.home} away={stats.cleanSheets.away} total={stats.cleanSheets.total} />
                <StatRow
                  label={isKo ? "무실점 비율" : "CS Rate"}
                  value={stats.played.total > 0 ? `${((stats.cleanSheets.total / stats.played.total) * 100).toFixed(1)}%` : "0%"}
                />
              </div>
            </div>

            {/* Form */}
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              <div className="px-4 py-3 border-b border-gray-100 bg-gray-50">
                <h3 className="text-sm font-bold text-gray-800">{isKo ? "최근 폼" : "Recent Form"}</h3>
              </div>
              <div className="px-4 py-4">
                {stats.form ? (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {stats.form.split("").map((f, i) => {
                      const bg = f === "W" ? "bg-emerald-500" : f === "D" ? "bg-amber-400" : "bg-red-500";
                      return (
                        <span key={i} className={`inline-flex items-center justify-center w-8 h-8 rounded-lg text-xs font-black text-white ${bg}`}>
                          {f}
                        </span>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-sm text-gray-400">{isKo ? "폼 데이터 없음" : "No form data"}</p>
                )}
                {stats.played.total > 0 && (
                  <div className="mt-4 flex items-center gap-3">
                    <span className="text-sm text-gray-500">{isKo ? "승률" : "Win Rate"}</span>
                    <div className="flex-1 h-2.5 bg-gray-100 rounded-full overflow-hidden">
                      <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${(stats.wins.total / stats.played.total) * 100}%` }} />
                    </div>
                    <span className="text-sm font-bold text-emerald-600 tabular-nums">
                      {((stats.wins.total / stats.played.total) * 100).toFixed(1)}%
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
