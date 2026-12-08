import { notFound, redirect } from "next/navigation";
import { isValidLocale, type Locale } from "@/lib/i18n";
import { buildLeagueMetadata, notFoundMetadata } from "@/lib/seo/metadata";
import type { LeagueSlug, TopPlayerEntry } from "@/lib/football/types";
import { LEAGUE_BY_SLUG } from "@/lib/football/constants";
import { queryTopScorers, queryTopAssists } from "@/lib/football/query";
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
  return buildLeagueMetadata(locale as Locale, internalSlug, "player-stats");
}

const labels = {
  en: {
    title: "Player Stats",
    topScorers: "Top Scorers",
    topAssists: "Top Assists",
    player: "Player",
    team: "Team",
    goals: "G",
    assists: "A",
    apps: "Apps",
    rating: "Rating",
    noData: "Player stats are not available for this league.",
  },
  ko: {
    title: "선수 통계",
    topScorers: "득점 순위",
    topAssists: "어시스트 순위",
    player: "선수",
    team: "팀",
    goals: "골",
    assists: "도움",
    apps: "출장",
    rating: "평점",
    noData: "이 리그의 선수 통계를 불러올 수 없습니다.",
  },
};

function PlayerTable({
  entries,
  mode,
  locale,
}: {
  entries: TopPlayerEntry[];
  mode: "goals" | "assists";
  locale: Locale;
}) {
  const t = labels[locale];
  const isKo = locale === "ko";

  return (
    <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
      <div className="px-4 py-3 border-b border-gray-100 bg-gray-50">
        <h3 className="text-sm font-bold text-gray-800">
          {mode === "goals" ? t.topScorers : t.topAssists}
        </h3>
      </div>

      {/* Header */}
      <div className="grid items-center grid-cols-[32px_minmax(0,1fr)_minmax(0,0.7fr)_40px_40px_48px] sm:grid-cols-[32px_minmax(0,1fr)_minmax(0,0.7fr)_48px_48px_48px_56px] px-3 sm:px-4 py-2 border-b border-gray-100 bg-gray-50/50">
        <span className="text-[10px] font-bold text-gray-400 text-center">#</span>
        <span className="text-[10px] font-bold text-gray-400">{t.player}</span>
        <span className="text-[10px] font-bold text-gray-400">{t.team}</span>
        <span className="text-[10px] font-bold text-gray-400 text-center">{t.goals}</span>
        <span className="text-[10px] font-bold text-gray-400 text-center">{t.assists}</span>
        <span className="hidden sm:block text-[10px] font-bold text-gray-400 text-center">{t.apps}</span>
        <span className="text-[10px] font-bold text-gray-400 text-center">{t.rating}</span>
      </div>

      {/* Rows */}
      <div className="divide-y divide-gray-50">
        {entries.map((entry, idx) => (
          <div
            key={entry.playerId}
            className="grid items-center grid-cols-[32px_minmax(0,1fr)_minmax(0,0.7fr)_40px_40px_48px] sm:grid-cols-[32px_minmax(0,1fr)_minmax(0,0.7fr)_48px_48px_48px_56px] px-3 sm:px-4 py-2.5 hover:bg-gray-50 transition-colors"
          >
            <span className="text-xs font-bold text-gray-400 text-center tabular-nums">
              {idx + 1}
            </span>

            <div className="flex items-center gap-2 min-w-0">
              {entry.playerPhoto && (
                <img
                  src={entry.playerPhoto}
                  alt=""
                  width={28}
                  height={28}
                  className="rounded-full shrink-0 bg-gray-100"
                  loading="lazy"
                />
              )}
              <div className="min-w-0">
                <a
                  href={`/${locale}/player/${entry.playerId}`}
                  className="text-[13px] font-semibold text-gray-900 truncate block hover:text-emerald-700 no-underline transition-colors"
                >
                  {entry.playerName}
                </a>
                <div className="text-[10px] text-gray-400 truncate">
                  {entry.nationality} · {entry.position}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 min-w-0">
              <TeamLogo logo={entry.teamLogo} name={entry.teamName} size={16} />
              <span className="text-xs text-gray-600 truncate">{entry.teamName}</span>
            </div>

            <span className={`text-sm font-bold text-center tabular-nums ${
              mode === "goals" ? "text-emerald-600" : "text-gray-900"
            }`}>
              {entry.goals}
            </span>

            <span className={`text-sm font-bold text-center tabular-nums ${
              mode === "assists" ? "text-emerald-600" : "text-gray-900"
            }`}>
              {entry.assists}
            </span>

            <span className="hidden sm:block text-xs text-gray-500 text-center tabular-nums">
              {entry.appearances}
            </span>

            <span className="text-xs font-semibold text-center tabular-nums text-gray-700">
              {entry.rating ? entry.rating.toFixed(2) : "-"}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default async function LeaguePlayerStatsPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;

  if (!isValidLocale(locale) || !isValidLeagueUrlSlug(slug)) notFound();

  if (LEAGUE_URL_REDIRECTS[slug]) {
    redirect(`/${locale}/league/${LEAGUE_URL_REDIRECTS[slug]}/player-stats`);
  }

  const loc = locale as Locale;
  const internalSlug = resolveLeagueUrlSlug(slug) as LeagueSlug;
  const league = LEAGUE_BY_SLUG[internalSlug];
  if (!league) notFound();

  const t = labels[loc];

  const [scorers, assisters] = await Promise.all([
    queryTopScorers(internalSlug),
    queryTopAssists(internalSlug),
  ]);

  const hasData = scorers.length > 0 || assisters.length > 0;

  return (
    <main className="min-h-screen bg-gray-50">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 pt-6 pb-16 sm:px-6 lg:px-8">
        <LeagueHeader slug={internalSlug} locale={loc} activeTab={4} />

        <h2 className="text-lg font-bold text-gray-900">{t.title}</h2>

        {!hasData ? (
          <div className="flex flex-col items-center justify-center py-16 rounded-xl bg-white border border-gray-200">
            <span className="text-4xl mb-3">📊</span>
            <p className="text-sm text-gray-400">{t.noData}</p>
          </div>
        ) : (
          <div className="flex flex-col gap-8">
            {scorers.length > 0 && (
              <PlayerTable entries={scorers} mode="goals" locale={loc} />
            )}
            {assisters.length > 0 && (
              <PlayerTable entries={assisters} mode="assists" locale={loc} />
            )}
          </div>
        )}
      </div>
    </main>
  );
}
