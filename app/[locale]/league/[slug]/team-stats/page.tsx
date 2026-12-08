import { notFound, redirect } from "next/navigation";
import { isValidLocale, type Locale } from "@/lib/i18n";
import { buildLeagueMetadata, notFoundMetadata } from "@/lib/seo/metadata";
import type { LeagueSlug } from "@/lib/football/types";
import { LEAGUE_BY_SLUG } from "@/lib/football/constants";
import { queryStandings } from "@/lib/football/query";
import LeagueHeader from "@/components/league/LeagueHeader";
import { TeamLogo } from "@/components/ui/TeamLogo";
import {
  ALL_VALID_LEAGUE_URL_SLUGS,
  LEAGUE_URL_REDIRECTS,
  resolveLeagueUrlSlug,
} from "@/lib/football/slugs";

export const revalidate = 3600;

function isValidLeagueUrlSlug(value: string): boolean {
  return ALL_VALID_LEAGUE_URL_SLUGS.includes(value);
}

export async function generateStaticParams() {
  const locales = ["ko", "en"];
  return locales.flatMap((locale) =>
    ALL_VALID_LEAGUE_URL_SLUGS.map((slug) => ({ locale, slug }))
  );
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  if (!isValidLocale(locale)) return {};
  if (!isValidLeagueUrlSlug(slug)) return notFoundMetadata(locale as Locale, "league");
  const internalSlug = resolveLeagueUrlSlug(slug) as LeagueSlug;
  return buildLeagueMetadata(locale as Locale, internalSlug, "team-stats");
}

const labels = {
  en: {
    title: "Team Stats",
    attack: "Attack",
    defense: "Defense",
    overview: "Overview",
    team: "Team",
    goalsFor: "GF",
    goalsAgainst: "GA",
    gd: "GD",
    avgGF: "GF/Game",
    avgGA: "GA/Game",
    wins: "W",
    draws: "D",
    losses: "L",
    played: "MP",
    winRate: "Win%",
    cleanSheets: "CS",
    noData: "Team stats are not available for this league.",
    mostGoals: "Most Goals",
    bestDefense: "Best Defense",
    bestGD: "Best Goal Difference",
    highestWinRate: "Highest Win Rate",
  },
  ko: {
    title: "팀 통계",
    attack: "공격",
    defense: "수비",
    overview: "개요",
    team: "팀",
    goalsFor: "득점",
    goalsAgainst: "실점",
    gd: "득실",
    avgGF: "경기당 득점",
    avgGA: "경기당 실점",
    wins: "승",
    draws: "무",
    losses: "패",
    played: "경기",
    winRate: "승률",
    cleanSheets: "CS",
    noData: "이 리그의 팀 통계를 불러올 수 없습니다.",
    mostGoals: "최다 득점",
    bestDefense: "최소 실점",
    bestGD: "최고 골득실",
    highestWinRate: "최고 승률",
  },
};

interface TeamRow {
  pos: number;
  teamId: number;
  team: string;
  displayName: string;
  logo: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd: number;
  pts: number;
  avgGF: string;
  avgGA: string;
  winPct: string;
}

function StatHighlight({
  label,
  teamName,
  teamLogo,
  value,
  color,
}: {
  label: string;
  teamName: string;
  teamLogo: string;
  value: string;
  color: string;
}) {
  return (
    <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
      <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-2">{label}</div>
      <div className="flex items-center gap-2">
        <TeamLogo logo={teamLogo} name={teamName} size={24} />
        <span className="text-sm font-bold text-gray-900 truncate flex-1">{teamName}</span>
        <span className="text-lg font-black tabular-nums" style={{ color }}>{value}</span>
      </div>
    </div>
  );
}

function StatsTable({
  rows,
  sortKey,
  title,
  locale,
}: {
  rows: TeamRow[];
  sortKey: "gf" | "ga" | "gd" | "winPct";
  title: string;
  locale: Locale;
}) {
  const t = labels[locale];
  const sorted = [...rows].sort((a, b) => {
    if (sortKey === "ga") return a.ga - b.ga; // ascending for best defense
    if (sortKey === "gf") return b.gf - a.gf;
    if (sortKey === "gd") return b.gd - a.gd;
    return parseFloat(b.winPct) - parseFloat(a.winPct);
  });

  const maxVal = sortKey === "ga"
    ? Math.max(...rows.map((r) => r.ga))
    : sortKey === "gf"
    ? Math.max(...rows.map((r) => r.gf))
    : sortKey === "gd"
    ? Math.max(...rows.map((r) => Math.abs(r.gd)))
    : 100;

  return (
    <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
      <div className="px-4 py-3 border-b border-gray-100 bg-gray-50">
        <h3 className="text-sm font-bold text-gray-800">{title}</h3>
      </div>

      {/* Header */}
      <div className="grid items-center grid-cols-[24px_minmax(0,1fr)_48px_minmax(60px,1fr)] px-3 sm:px-4 py-2 border-b border-gray-100 bg-gray-50/50">
        <span className="text-[10px] font-bold text-gray-400 text-center">#</span>
        <span className="text-[10px] font-bold text-gray-400">{t.team}</span>
        <span className="text-[10px] font-bold text-gray-400 text-center">
          {sortKey === "gf" ? t.goalsFor : sortKey === "ga" ? t.goalsAgainst : sortKey === "gd" ? t.gd : t.winRate}
        </span>
        <span />
      </div>

      <div className="divide-y divide-gray-50">
        {sorted.map((row, idx) => {
          const val = sortKey === "gf" ? row.gf : sortKey === "ga" ? row.ga : sortKey === "gd" ? row.gd : parseFloat(row.winPct);
          const barWidth = sortKey === "ga"
            ? maxVal > 0 ? ((maxVal - row.ga) / maxVal) * 100 : 0
            : sortKey === "gd"
            ? maxVal > 0 ? ((row.gd + maxVal) / (maxVal * 2)) * 100 : 50
            : maxVal > 0 ? (val / maxVal) * 100 : 0;
          const barColor = sortKey === "ga"
            ? idx < 3 ? "#059669" : "#6b7280"
            : sortKey === "gd"
            ? row.gd > 0 ? "#059669" : row.gd < 0 ? "#ef4444" : "#6b7280"
            : idx < 3 ? "#059669" : "#6b7280";

          return (
            <div
              key={row.teamId}
              className="grid items-center grid-cols-[24px_minmax(0,1fr)_48px_minmax(60px,1fr)] px-3 sm:px-4 py-2 hover:bg-gray-50 transition-colors"
            >
              <span className="text-xs font-bold text-gray-400 text-center tabular-nums">{idx + 1}</span>
              <div className="flex items-center gap-2 min-w-0">
                <TeamLogo logo={row.logo} name={row.team} size={18} />
                <span className="text-xs font-semibold text-gray-800 truncate">{row.displayName}</span>
              </div>
              <span className="text-xs font-bold text-center tabular-nums" style={{ color: barColor }}>
                {sortKey === "winPct" ? `${row.winPct}%` : sortKey === "gd" ? (row.gd > 0 ? `+${row.gd}` : String(row.gd)) : val}
              </span>
              <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{ width: `${Math.max(barWidth, 2)}%`, backgroundColor: barColor }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default async function LeagueTeamStatsPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;

  if (!isValidLocale(locale) || !isValidLeagueUrlSlug(slug)) notFound();

  if (LEAGUE_URL_REDIRECTS[slug]) {
    redirect(`/${locale}/league/${LEAGUE_URL_REDIRECTS[slug]}/team-stats`);
  }

  const loc = locale as Locale;
  const internalSlug = resolveLeagueUrlSlug(slug) as LeagueSlug;
  const league = LEAGUE_BY_SLUG[internalSlug];
  if (!league) notFound();

  const t = labels[loc];

  const standings = await queryStandings(internalSlug);
  const entries = standings ? [...standings.table].sort((a, b) => a.rank - b.rank) : [];
  const isKo = loc === "ko";

  if (entries.length === 0) {
    return (
      <main className="min-h-screen bg-gray-50">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 pt-6 pb-16 sm:px-6 lg:px-8">
          <LeagueHeader slug={internalSlug} locale={loc} activeTab={5} />
          <div className="flex flex-col items-center justify-center py-16 rounded-xl bg-white border border-gray-200">
            <span className="text-4xl mb-3">📊</span>
            <p className="text-sm text-gray-400">{t.noData}</p>
          </div>
        </div>
      </main>
    );
  }

  const rows: TeamRow[] = entries.map((e) => ({
    pos: e.rank,
    teamId: e.team.id,
    team: e.team.name,
    displayName: isKo ? (e.team.nameKo ?? e.team.name) : e.team.name,
    logo: e.team.logo ?? `https://media.api-sports.io/football/teams/${e.team.id}.png`,
    played: e.played,
    won: e.won,
    drawn: e.drawn,
    lost: e.lost,
    gf: e.goalsFor,
    ga: e.goalsAgainst,
    gd: e.goalDifference,
    pts: e.points,
    avgGF: e.played > 0 ? (e.goalsFor / e.played).toFixed(2) : "0.00",
    avgGA: e.played > 0 ? (e.goalsAgainst / e.played).toFixed(2) : "0.00",
    winPct: e.played > 0 ? ((e.won / e.played) * 100).toFixed(1) : "0.0",
  }));

  const topAttack = [...rows].sort((a, b) => b.gf - a.gf)[0];
  const topDefense = [...rows].sort((a, b) => a.ga - b.ga)[0];
  const topGD = [...rows].sort((a, b) => b.gd - a.gd)[0];
  const topWinRate = [...rows].sort((a, b) => parseFloat(b.winPct) - parseFloat(a.winPct))[0];

  return (
    <main className="min-h-screen bg-gray-50">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 pt-6 pb-16 sm:px-6 lg:px-8">
        <LeagueHeader slug={internalSlug} locale={loc} activeTab={5} />

        <h2 className="text-lg font-bold text-gray-900">{t.title}</h2>

        {/* Stat highlights */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {topAttack && (
            <StatHighlight label={t.mostGoals} teamName={topAttack.displayName} teamLogo={topAttack.logo} value={String(topAttack.gf)} color="#059669" />
          )}
          {topDefense && (
            <StatHighlight label={t.bestDefense} teamName={topDefense.displayName} teamLogo={topDefense.logo} value={String(topDefense.ga)} color="#2563eb" />
          )}
          {topGD && (
            <StatHighlight label={t.bestGD} teamName={topGD.displayName} teamLogo={topGD.logo} value={`+${topGD.gd}`} color="#059669" />
          )}
          {topWinRate && (
            <StatHighlight label={t.highestWinRate} teamName={topWinRate.displayName} teamLogo={topWinRate.logo} value={`${topWinRate.winPct}%`} color="#7c3aed" />
          )}
        </div>

        {/* Detail tables */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <StatsTable rows={rows} sortKey="gf" title={`${t.attack} - ${t.goalsFor}`} locale={loc} />
          <StatsTable rows={rows} sortKey="ga" title={`${t.defense} - ${t.goalsAgainst}`} locale={loc} />
          <StatsTable rows={rows} sortKey="gd" title={t.gd} locale={loc} />
          <StatsTable rows={rows} sortKey="winPct" title={t.winRate} locale={loc} />
        </div>
      </div>
    </main>
  );
}
