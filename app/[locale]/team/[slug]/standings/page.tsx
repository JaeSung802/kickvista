import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { isValidLocale, type Locale } from "@/lib/i18n";
import { buildMetadata, notFoundMetadata } from "@/lib/seo/metadata";
import { LEAGUE_BY_SLUG } from "@/lib/football/constants";
import { queryStandings } from "@/lib/football/query";
import { standingsToRows } from "@/lib/football/adapters";
import { TEAM_REGISTRY } from "@/lib/football/teamRegistry";
import { TEAM_URL_REDIRECTS, resolveTeamUrlSlug, canonicalLeagueUrl, canonicalTeamUrl } from "@/lib/football/slugs";
import { TeamLogo } from "@/components/ui/TeamLogo";
import TeamHeader from "@/components/teams/TeamHeader";
import { descriptionToZone, zonesPresent, ZONE_COLOR } from "@/lib/football/standingZones";
import ZoneLegend from "@/components/standings/ZoneLegend";

// Rendered on the first visit, then served from cache (ISR) and re-rendered at most every 3600s. The empty
// generateStaticParams means nothing is pre-built (no Football API calls at build time; 250+ team×locale pages).
export const revalidate = 3600;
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
  return buildMetadata({ locale: loc, title: `${name} ${loc === "ko" ? "순위" : "Standings"}`, path: `/team/${canonicalTeamUrl(resolveTeamUrlSlug(slug))}/standings` });
}

export default async function TeamStandingsPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  if (!isValidLocale(locale)) notFound();
  if (TEAM_URL_REDIRECTS[slug]) redirect(`/${locale}/team/${TEAM_URL_REDIRECTS[slug]}/standings`);

  const internalSlug = resolveTeamUrlSlug(slug);
  const entry = TEAM_REGISTRY[internalSlug];
  if (!entry) notFound();

  const loc = locale as Locale;
  const isKo = loc === "ko";
  const league = LEAGUE_BY_SLUG[entry.leagueSlug];
  const teamName = isKo ? entry.nameKo : entry.nameEn;
  const leagueName = isKo ? league.nameKo : league.name;
  const teamLogo = `https://media.api-sports.io/football/teams/${entry.id}.png`;

  const standings = await queryStandings(entry.leagueSlug);
  const rows = standings ? [...standings.table].sort((a, b) => a.rank - b.rank) : [];
  const standingRow = standings ? standingsToRows(standings).find((r) => r.team === entry.nameEn || r.teamKo === entry.nameKo) : null;

  return (
    <main className="min-h-screen bg-gray-50">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 pt-6 pb-16 sm:px-6 lg:px-8">
        <TeamHeader
          slug={internalSlug} teamName={teamName} teamLogo={teamLogo}
          leagueSlug={entry.leagueSlug} leagueFlag={league.flag} leagueName={leagueName}
          locale={loc} position={standingRow?.pos} points={standingRow?.pts} form={standingRow?.form}
          activeTab={3}
        />

        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-gray-900">{isKo ? `${leagueName} 순위` : `${leagueName} Standings`}</h2>
          <a href={`/${loc}/league/${canonicalLeagueUrl(entry.leagueSlug)}/standings`} className="text-sm font-semibold text-emerald-600 hover:text-emerald-700">
            {isKo ? "전체 순위 →" : "Full table →"}
          </a>
        </div>

        {rows.length === 0 ? (
          <div className="card py-16 text-center">
            <p className="text-sm text-gray-400">{isKo ? "순위 정보가 없습니다." : "Standings not available."}</p>
          </div>
        ) : (
          <div className="card overflow-hidden">
            {/* Header */}
            <div className="grid items-center grid-cols-[28px_minmax(0,1fr)_32px_32px_32px_32px_36px_36px] sm:grid-cols-[32px_minmax(0,1fr)_36px_32px_32px_32px_36px_36px_40px] px-3 sm:px-4 py-2 border-b border-gray-100 bg-gray-50">
              <span className="text-[10px] font-bold text-gray-400 text-center">#</span>
              <span className="text-[10px] font-bold text-gray-400">{isKo ? "클럽" : "Club"}</span>
              <span className="text-[10px] font-bold text-gray-400 text-center">{isKo ? "경기" : "MP"}</span>
              <span className="text-[10px] font-bold text-gray-400 text-center">{isKo ? "승" : "W"}</span>
              <span className="text-[10px] font-bold text-gray-400 text-center">{isKo ? "무" : "D"}</span>
              <span className="text-[10px] font-bold text-gray-400 text-center">{isKo ? "패" : "L"}</span>
              <span className="text-[10px] font-bold text-gray-400 text-center">{isKo ? "득실" : "GD"}</span>
              <span className="text-[10px] font-bold text-gray-400 text-center">{isKo ? "승점" : "Pts"}</span>
              <span className="hidden sm:block text-[10px] font-bold text-gray-400 text-center">{isKo ? "최근" : "Form"}</span>
            </div>

            <div className="divide-y divide-gray-50">
              {rows.map((e) => {
                const isTeam = e.team.id === entry.id;
                const zone = descriptionToZone(e.description);
                const zoneColor = zone ? ZONE_COLOR[zone] : undefined;
                const name = isKo ? (e.team.nameKo ?? e.team.name) : e.team.name;
                const gd = e.goalDifference;
                const gdStr = gd > 0 ? `+${gd}` : String(gd);
                const formChars = e.form ? e.form.slice(0, 5).split("") : [];

                return (
                  <div
                    key={e.team.id}
                    className={`grid items-center grid-cols-[28px_minmax(0,1fr)_32px_32px_32px_32px_36px_36px] sm:grid-cols-[32px_minmax(0,1fr)_36px_32px_32px_32px_36px_36px_40px] px-3 sm:px-4 py-2.5 transition-colors ${isTeam ? "bg-emerald-50/60" : "hover:bg-gray-50"}`}
                    style={{ borderLeft: zoneColor ? `3px solid ${zoneColor}` : "3px solid transparent" }}
                  >
                    <span className="text-xs font-bold text-center tabular-nums" style={{ color: zoneColor ?? "var(--text-dim)" }}>{e.rank}</span>
                    <div className="flex items-center gap-1.5 min-w-0">
                      <TeamLogo logo={e.team.logo} name={name} size={18} />
                      <span className={`text-xs truncate ${isTeam ? "font-bold text-gray-900" : "font-medium text-gray-700"}`}>{name}</span>
                    </div>
                    <span className="text-[11px] text-gray-500 text-center tabular-nums">{e.played}</span>
                    <span className="text-[11px] text-gray-700 text-center tabular-nums font-medium">{e.won}</span>
                    <span className="text-[11px] text-gray-500 text-center tabular-nums">{e.drawn}</span>
                    <span className="text-[11px] text-gray-500 text-center tabular-nums">{e.lost}</span>
                    <span className="text-[11px] text-center tabular-nums font-semibold" style={{ color: gd > 0 ? "var(--accent)" : gd < 0 ? "#ef4444" : "var(--text-secondary)" }}>{gdStr}</span>
                    <span className={`text-xs text-center tabular-nums ${isTeam ? "font-black" : "font-bold"} text-gray-900`}>{e.points}</span>
                    <div className="hidden sm:flex items-center justify-center gap-0.5">
                      {formChars.map((f, i) => {
                        const bg = f === "W" ? "#05966922" : f === "D" ? "#f59e0b22" : "#ef444422";
                        const color = f === "W" ? "#059669" : f === "D" ? "#f59e0b" : "#ef4444";
                        return <span key={i} className="inline-flex items-center justify-center rounded" style={{ width: 16, height: 16, fontSize: 9, fontWeight: 700, backgroundColor: bg, color }}>{f}</span>;
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            <ZoneLegend zones={zonesPresent(rows)} locale={loc} className="px-4 py-2.5 border-t border-gray-100" />
          </div>
        )}
      </div>
    </main>
  );
}
