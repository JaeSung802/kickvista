import { notFound } from "next/navigation";
import Image from "next/image";
import type { Metadata } from "next";
import { isValidLocale, type Locale } from "@/lib/i18n";
import { buildMetadata } from "@/lib/seo/metadata";
import { getFootballProvider } from "@/lib/football/provider";
import { currentFootballSeason } from "@/lib/football/constants";
import { isHomeFootballDataAvailable } from "@/lib/football/query";
import { TEAM_REGISTRY } from "@/lib/football/teamRegistry";
import { canonicalTeamUrl } from "@/lib/football/slugs";

// Rendered on the first visit, then served from cache (ISR) and re-rendered at most every 3600s. The empty
// generateStaticParams means nothing is pre-built (no Football API calls at build time; 250+ team×locale pages).
export const revalidate = 3600;
export async function generateStaticParams() {
  return [];
}

// ---------------------------------------------------------------------------
// Types for the raw API-Football /players response
// ---------------------------------------------------------------------------

interface RawPlayer {
  id: number;
  name: string;
  firstname: string;
  lastname: string;
  age: number;
  birth?: { date?: string; place?: string; country?: string };
  nationality: string;
  height?: string;
  weight?: string;
  photo?: string;
}

interface RawStatEntry {
  team?: { id?: number; name?: string; logo?: string };
  league?: { id?: number; name?: string; country?: string; logo?: string; season?: number };
  games?: {
    appearences?: number;
    lineups?: number;
    minutes?: number;
    position?: string;
    rating?: string;
  };
  goals?: { total?: number; conceded?: number; assists?: number };
  shots?: { total?: number; on?: number };
  passes?: { total?: number; key?: number; accuracy?: number };
  tackles?: { total?: number; blocks?: number; interceptions?: number };
  duels?: { total?: number; won?: number };
  dribbles?: { attempts?: number; success?: number };
  fouls?: { drawn?: number; committed?: number };
  cards?: { yellow?: number; yellowred?: number; red?: number };
  penalty?: { scored?: number; missed?: number };
}

interface RawPlayerResponse {
  player: RawPlayer;
  statistics: RawStatEntry[];
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const REGISTRY_BY_ID = new Map(
  Object.values(TEAM_REGISTRY).map((t) => [t.id, t])
);

function positionLabel(pos: string | undefined, isKo: boolean): string {
  if (!pos) return isKo ? "미정" : "N/A";
  const map: Record<string, { ko: string; en: string }> = {
    Attacker: { ko: "공격수", en: "Forward" },
    Midfielder: { ko: "미드필더", en: "Midfielder" },
    Defender: { ko: "수비수", en: "Defender" },
    Goalkeeper: { ko: "골키퍼", en: "Goalkeeper" },
  };
  return map[pos] ? (isKo ? map[pos].ko : map[pos].en) : pos;
}

function safe(v: number | null | undefined): number {
  return v ?? 0;
}

// ---------------------------------------------------------------------------
// Metadata
// ---------------------------------------------------------------------------

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}): Promise<Metadata> {
  const { locale, id } = await params;
  if (!isValidLocale(locale) || !/^\d+$/.test(id)) return {};
  if (!isHomeFootballDataAvailable()) return {};

  try {
    const raw = (await getFootballProvider().fetchPlayerSeason(
      Number(id),
      currentFootballSeason()
    )) as RawPlayerResponse | null;
    if (!raw?.player) return {};
    const name = raw.player.name;
    return buildMetadata({
      locale: locale as Locale,
      title: name,
      description:
        locale === "ko"
          ? `${name} 선수의 프로필과 시즌 통계를 확인하세요.`
          : `View ${name}'s profile and season statistics.`,
      path: `/player/${id}`,
    });
  } catch {
    return {};
  }
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default async function PlayerDetailPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  if (!isValidLocale(locale) || !/^\d+$/.test(id)) notFound();
  if (!isHomeFootballDataAvailable()) notFound();

  const loc = locale as Locale;
  const isKo = loc === "ko";
  const season = currentFootballSeason();

  // A failed fetch throws → error page, which ISR does not cache (a revalidation failure keeps the last good page).
  // Only "no such player" (null) is a 404 — swallowing errors here would cache a false 404 for `revalidate` seconds.
  const raw = (await getFootballProvider().fetchPlayerSeason(Number(id), season)) as RawPlayerResponse | null;

  if (!raw?.player) notFound();

  const player = raw.player;
  const statsRaw = raw.statistics ?? [];
  // Sort: registered club first, then domestic leagues, then international ("World")
  const stats = [...statsRaw].sort((a, b) => {
    const aClub = a.team?.id && REGISTRY_BY_ID.has(a.team.id) ? 0 : 1;
    const bClub = b.team?.id && REGISTRY_BY_ID.has(b.team.id) ? 0 : 1;
    if (aClub !== bClub) return aClub - bClub;
    const aWorld = a.league?.country === "World" ? 1 : 0;
    const bWorld = b.league?.country === "World" ? 1 : 0;
    return aWorld - bWorld;
  });
  // Primary = first after sorting (club stats)
  const primary = stats[0];
  const position = primary?.games?.position;
  const teamId = primary?.team?.id;
  const teamEntry = teamId ? REGISTRY_BY_ID.get(teamId) : undefined;
  const teamName = teamEntry
    ? isKo
      ? teamEntry.nameKo
      : teamEntry.nameEn
    : primary?.team?.name ?? (isKo ? "미정" : "N/A");
  const teamLogo =
    primary?.team?.logo ??
    (teamId
      ? `https://media.api-sports.io/football/teams/${teamId}.png`
      : undefined);
  const photo =
    player.photo ?? `https://media.api-sports.io/football/players/${player.id}.png`;

  // Aggregate stats across all leagues this season
  const totalApps = stats.reduce((s, e) => s + safe(e.games?.appearences), 0);
  const totalGoals = stats.reduce((s, e) => s + safe(e.goals?.total), 0);
  const totalAssists = stats.reduce((s, e) => s + safe(e.goals?.assists), 0);
  const totalMinutes = stats.reduce((s, e) => s + safe(e.games?.minutes), 0);

  function StatCard({
    label,
    value,
    accent,
  }: {
    label: string;
    value: string | number;
    accent?: boolean;
  }) {
    return (
      <div className="card p-3 sm:p-4 text-center">
        <div
          className={`text-xl sm:text-2xl font-black tabular-nums ${accent ? "text-emerald-600" : "text-gray-900"}`}
        >
          {value}
        </div>
        <div className="text-[11px] sm:text-xs text-gray-500 mt-1 font-medium">{label}</div>
      </div>
    );
  }

  function DetailRow({
    label,
    value,
    sub,
  }: {
    label: string;
    value: string | number;
    sub?: string;
  }) {
    return (
      <div className="flex items-center justify-between py-2.5 border-b border-gray-50 last:border-0">
        <span className="text-sm text-gray-600">{label}</span>
        <div className="text-right">
          <span className="text-sm font-bold text-gray-900 tabular-nums">
            {value}
          </span>
          {sub && (
            <span className="text-xs text-gray-400 ml-1.5">{sub}</span>
          )}
        </div>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-gray-50">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 pt-6 pb-16 sm:px-6">
        {/* Profile card */}
        <div className="card overflow-hidden">
          <div className="h-1 bg-emerald-600" />
          <div className="px-5 py-6 sm:px-6">
            <div className="flex items-start gap-5">
              {/* Photo */}
              <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full overflow-hidden border-2 border-gray-100 bg-gray-50 shrink-0">
                <Image
                  src={photo}
                  alt={player.name}
                  width={112}
                  height={112}
                  className="w-full h-full object-cover"
                  unoptimized
                />
              </div>

              {/* Info */}
              <div className="flex-1 min-w-0">
                <h1 className="text-xl sm:text-2xl font-black text-gray-900 leading-tight">
                  {player.name}
                </h1>
                <div className="flex items-center gap-2 mt-2 flex-wrap">
                  <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-2.5 py-0.5">
                    {positionLabel(position, isKo)}
                  </span>
                  <span className="text-xs text-gray-500">
                    {player.nationality}
                  </span>
                </div>

                {/* Team link */}
                {teamLogo && (
                  <div className="flex items-center gap-2 mt-3">
                    <Image
                      src={teamLogo}
                      alt={teamName}
                      width={20}
                      height={20}
                      className="rounded-full object-contain"
                      unoptimized
                    />
                    {teamEntry ? (
                      <a
                        href={`/${loc}/team/${canonicalTeamUrl(teamEntry.slug)}`}
                        className="text-sm font-semibold text-emerald-700 hover:text-emerald-800 no-underline"
                      >
                        {teamName}
                      </a>
                    ) : (
                      <span className="text-sm font-medium text-gray-700">
                        {teamName}
                      </span>
                    )}
                  </div>
                )}

                {/* Bio details */}
                <div className="flex items-center gap-3 mt-3 text-xs text-gray-500 flex-wrap">
                  {player.age && (
                    <span>
                      {isKo ? `${player.age}세` : `Age ${player.age}`}
                    </span>
                  )}
                  {player.height && (
                    <span>{player.height.includes("cm") ? player.height : `${player.height} cm`}</span>
                  )}
                  {player.weight && (
                    <span>{player.weight.includes("kg") ? player.weight : `${player.weight} kg`}</span>
                  )}
                  {player.birth?.date && (
                    <span>
                      {isKo ? "생년월일" : "Born"}: {player.birth.date}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Key stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <StatCard
            label={isKo ? "출전" : "Apps"}
            value={totalApps}
          />
          <StatCard
            label={isKo ? "골" : "Goals"}
            value={totalGoals}
            accent={totalGoals > 0}
          />
          <StatCard
            label={isKo ? "도움" : "Assists"}
            value={totalAssists}
            accent={totalAssists > 0}
          />
          <StatCard
            label={isKo ? "출전시간" : "Minutes"}
            value={totalMinutes.toLocaleString()}
          />
        </div>

        {/* Per-league stats */}
        {stats.map((entry, idx) => {
          const lg = entry.league;
          const g = entry.games;
          const goals = entry.goals;
          const ratingNum = g?.rating ? parseFloat(g.rating) : null;

          return (
            <div
              key={idx}
              className="card overflow-hidden"
            >
              {/* League header */}
              <div className="px-4 py-3 border-b border-gray-100 flex items-center gap-2">
                {lg?.logo && (
                  <Image
                    src={lg.logo}
                    alt={lg.name ?? ""}
                    width={20}
                    height={20}
                    className="rounded object-contain"
                    unoptimized
                  />
                )}
                <h3 className="text-sm font-bold text-gray-800">
                  {lg?.name ?? (isKo ? "알 수 없음" : "Unknown")}
                </h3>
                {lg?.season && (
                  <span className="text-xs text-gray-400 ml-auto">
                    {lg.season}/{((lg.season ?? 0) + 1).toString().slice(2)}
                  </span>
                )}
              </div>

              <div className="px-4">
                <DetailRow
                  label={isKo ? "출전" : "Appearances"}
                  value={safe(g?.appearences)}
                  sub={
                    g?.lineups
                      ? isKo
                        ? `선발 ${g.lineups}`
                        : `${g.lineups} starts`
                      : undefined
                  }
                />
                <DetailRow
                  label={isKo ? "출전 시간" : "Minutes"}
                  value={safe(g?.minutes).toLocaleString()}
                />
                <DetailRow
                  label={isKo ? "골" : "Goals"}
                  value={safe(goals?.total)}
                />
                <DetailRow
                  label={isKo ? "도움" : "Assists"}
                  value={safe(goals?.assists)}
                />
                {ratingNum !== null && (
                  <DetailRow
                    label={isKo ? "평균 평점" : "Avg Rating"}
                    value={ratingNum.toFixed(2)}
                  />
                )}
                {entry.shots && (
                  <DetailRow
                    label={isKo ? "슈팅" : "Shots"}
                    value={safe(entry.shots.total)}
                    sub={
                      isKo
                        ? `유효 ${safe(entry.shots.on)}`
                        : `${safe(entry.shots.on)} on target`
                    }
                  />
                )}
                {entry.passes && (
                  <DetailRow
                    label={isKo ? "패스" : "Passes"}
                    value={safe(entry.passes.total)}
                    sub={
                      entry.passes.accuracy
                        ? `${entry.passes.accuracy}%`
                        : undefined
                    }
                  />
                )}
                {entry.dribbles && safe(entry.dribbles.attempts) > 0 && (
                  <DetailRow
                    label={isKo ? "드리블" : "Dribbles"}
                    value={`${safe(entry.dribbles.success)}/${safe(entry.dribbles.attempts)}`}
                  />
                )}
                {entry.tackles && (
                  <DetailRow
                    label={isKo ? "태클" : "Tackles"}
                    value={safe(entry.tackles.total)}
                    sub={
                      isKo
                        ? `차단 ${safe(entry.tackles.interceptions)}`
                        : `${safe(entry.tackles.interceptions)} int.`
                    }
                  />
                )}
                {entry.cards && (safe(entry.cards.yellow) > 0 || safe(entry.cards.red) > 0) && (
                  <DetailRow
                    label={isKo ? "경고/퇴장" : "Cards"}
                    value={`${safe(entry.cards.yellow)}Y / ${safe(entry.cards.red)}R`}
                  />
                )}
              </div>
            </div>
          );
        })}

        {stats.length === 0 && (
          <div className="card py-16 text-center">
            <p className="text-sm text-gray-400">
              {isKo
                ? "이번 시즌 통계가 없습니다."
                : "No statistics available for this season."}
            </p>
          </div>
        )}
      </div>
    </main>
  );
}
