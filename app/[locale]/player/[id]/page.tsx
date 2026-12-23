import { notFound } from "next/navigation";
import Image from "next/image";
import type { Metadata } from "next";
import { isValidLocale, type Locale } from "@/lib/i18n";
import { buildMetadata } from "@/lib/seo/metadata";
import { getFootballProvider } from "@/lib/football/provider";
import { currentFootballSeason, SUPPORTED_LEAGUES } from "@/lib/football/constants";
import { isHomeFootballDataAvailable } from "@/lib/football/query";
import { TEAM_REGISTRY } from "@/lib/football/teamRegistry";
import { canonicalTeamUrl } from "@/lib/football/slugs";
import { nationalityFlag } from "@/lib/football/nationality-flags";
import { PitchLines } from "@/components/ui/PitchLines";
import { recentMatches, transferRows, trophyGroups, FINISHED_SHORT } from "@/lib/football/playerExtras";
import type { FixturePlayerStats } from "@/lib/football/types";
import { parseTransferType } from "@/lib/football/transfers";
import { KIND, teamName as displayTeamName } from "@/components/transfers/TransferResults";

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
const LEAGUE_BY_ID = new Map(SUPPORTED_LEAGUES.map((l) => [l.id, l]));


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

  // Extras: a failed request hides only its own section (shortcut: that page then stays cached without it for up to an hour).
  const provider = getFootballProvider();
  const [lastFixtures, transfersRaw, trophiesRaw] = await Promise.all([
    teamId ? provider.fetchTeamLastFixtures(teamId, 5).catch(() => null) : null,
    provider.fetchPlayerTransfers(player.id).catch(() => null),
    provider.fetchPlayerTrophies(player.id).catch(() => null),
  ]);
  const finishedIds = (lastFixtures ?? [])
    .map((f) => f as { fixture?: { id?: number; status?: { short?: string } } })
    .filter((f) => f.fixture?.id && FINISHED_SHORT.has(f.fixture.status?.short ?? ""))
    .map((f) => f.fixture!.id!);
  // One request per match serves every player of both teams (shared cache).
  const playersByFixture = new Map<number, FixturePlayerStats[]>(
    await Promise.all(finishedIds.map(async (fid) => [fid, await provider.fetchFixturePlayers(fid).catch(() => [])] as const)),
  );
  const recent = lastFixtures && teamId ? recentMatches(lastFixtures, teamId, player.id, playersByFixture) : [];
  const transfers = transfersRaw ? transferRows(transfersRaw) : [];
  const trophies = trophiesRaw ? trophyGroups(trophiesRaw) : [];
  const clubName = (t: { id?: number; name?: string }) => displayTeamName({ id: t.id ?? 0, name: t.name ?? "" }, isKo);
  const teamLogoOf = (t: { id?: number; logo?: string }) => t.logo ?? (t.id ? `https://media.api-sports.io/football/teams/${t.id}.png` : undefined);

  // Season totals across every competition; the rating is minutes-weighted over the competitions that report one.
  const totalApps = stats.reduce((s, e) => s + safe(e.games?.appearences), 0);
  const totalGoals = stats.reduce((s, e) => s + safe(e.goals?.total), 0);
  const totalAssists = stats.reduce((s, e) => s + safe(e.goals?.assists), 0);
  const totalMinutes = stats.reduce((s, e) => s + safe(e.games?.minutes), 0);
  const rated = stats.filter((e) => e.games?.rating && safe(e.games?.minutes) > 0);
  const ratedMinutes = rated.reduce((s, e) => s + safe(e.games?.minutes), 0);
  const avgRating = ratedMinutes > 0
    ? rated.reduce((s, e) => s + parseFloat(e.games!.rating!) * safe(e.games?.minutes), 0) / ratedMinutes
    : null;

  const seasonLabel = `${season}/${String(season + 1).slice(2)}`;
  const height = player.height ? (player.height.includes("cm") ? player.height : `${player.height} cm`) : null;
  const weight = player.weight ? (player.weight.includes("kg") ? player.weight : `${player.weight} kg`) : null;
  const bio = [
    { label: isKo ? "나이" : "Age", value: player.age ? (isKo ? `${player.age}세` : String(player.age)) : null },
    { label: isKo ? "키" : "Height", value: height },
    { label: isKo ? "몸무게" : "Weight", value: weight },
    { label: isKo ? "생년월일" : "Born", value: player.birth?.date ?? null },
  ].filter((b) => b.value);

  const totals = [
    { label: isKo ? "출전" : "Apps", value: String(totalApps) },
    { label: isKo ? "골" : "Goals", value: String(totalGoals) },
    { label: isKo ? "도움" : "Assists", value: String(totalAssists) },
    { label: isKo ? "출전 시간" : "Minutes", value: totalMinutes.toLocaleString() },
    { label: isKo ? "평균 평점" : "Rating", value: avgRating !== null ? avgRating.toFixed(2) : "—" },
  ];

  const th = "px-3 py-2.5 text-right text-[11px] font-semibold text-gray-400 whitespace-nowrap";
  const td = "px-3 py-3 text-right text-sm tabular-nums text-gray-700 whitespace-nowrap";
  const compCell = (e: RawStatEntry) => (
    <th scope="row" className="sticky left-0 z-[1] bg-white px-4 py-3 text-left font-normal">
      <span className="flex items-center gap-2">
        {e.league?.logo && <Image src={e.league.logo} alt="" width={18} height={18} className="h-[18px] w-[18px] object-contain" unoptimized />}
        <span className="max-w-[9.5rem] truncate text-[13px] font-semibold text-gray-900 sm:max-w-none">{e.league?.name ?? (isKo ? "알 수 없음" : "Unknown")}</span>
      </span>
    </th>
  );
  const compHead = <th scope="col" className="sticky left-0 z-[1] bg-white px-4 py-2.5 text-left text-[11px] font-semibold text-gray-400">{isKo ? "대회" : "Competition"}</th>;

  return (
    <main className="min-h-screen bg-gray-50">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 pt-6 pb-16 sm:px-6">
        {/* Profile — the page's one bold surface, same scoreboard as the match header */}
        <section className="scoreboard rounded-3xl px-5 py-6 sm:px-8 sm:py-8">
          <PitchLines className="text-white/[0.06]" />
          <div className="relative flex items-center gap-5 sm:gap-7">
            <div className="h-24 w-24 shrink-0 overflow-hidden rounded-full bg-white ring-4 ring-white/10">
              {/* Source photos are 150px: 96 CSS px is the largest size that stays sharp on retina screens */}
              <Image src={photo} alt={player.name} width={96} height={96} className="h-full w-full object-cover" unoptimized />
            </div>
            <div className="min-w-0">
              {teamLogo && (
                <div className="mb-2 flex items-center gap-2">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white p-0.5">
                    <Image src={teamLogo} alt="" width={20} height={20} className="h-5 w-5 object-contain" unoptimized />
                  </span>
                  {teamEntry ? (
                    <a href={`/${loc}/team/${canonicalTeamUrl(teamEntry.slug)}`} className="tap truncate text-sm font-semibold text-emerald-300 no-underline hover:text-emerald-200">
                      {teamName}
                    </a>
                  ) : (
                    <span className="truncate text-sm font-semibold text-white/80">{teamName}</span>
                  )}
                </div>
              )}
              <h1 className="text-2xl font-black leading-tight text-white break-keep wrap-break-word sm:text-4xl">{player.name}</h1>
              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-full bg-white/10 px-2.5 py-1 font-semibold text-white/90">{positionLabel(position, isKo)}</span>
                <span className="text-white/60"><span aria-hidden="true">{nationalityFlag(player.nationality)}</span> {player.nationality}</span>
              </div>
            </div>
          </div>
          {bio.length > 0 && (
            <dl className="relative mt-6 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-white/10 pt-5 sm:grid-cols-4">
              {bio.map((b) => (
                <div key={b.label}>
                  <dt className="text-[11px] text-white/50">{b.label}</dt>
                  <dd className="mt-0.5 text-sm font-semibold text-white tabular-nums">{b.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </section>

        {stats.length === 0 ? (
          <div className="card py-16 text-center text-sm text-gray-400">
            {isKo ? "이번 시즌 통계가 없습니다." : "No statistics available for this season."}
          </div>
        ) : (
          <>
            {/* Season totals */}
            <section>
              <h2 className="mb-3 flex items-baseline gap-2 text-base font-bold text-gray-900">
                {isKo ? "시즌 기록" : "Season"}
                <span className="text-xs font-medium text-gray-400">{seasonLabel} · {isKo ? "전체 대회" : "all competitions"}</span>
              </h2>
              <div className="card grid grid-cols-6 divide-gray-100 sm:grid-cols-5 sm:divide-x">
                {totals.map((t, i) => (
                  <div key={t.label} className={`px-3 py-4 text-center sm:col-span-1 ${i < 3 ? "col-span-2" : "col-span-3 border-t border-gray-100 sm:border-t-0"}`}>
                    <div className="font-score text-3xl font-bold leading-none text-gray-900 tabular-nums">{t.value}</div>
                    <div className="mt-1.5 text-[11px] font-medium text-gray-500">{t.label}</div>
                  </div>
                ))}
              </div>
            </section>

            {recent.length > 0 && (
              <section>
                <h2 className="mb-3 text-base font-bold text-gray-900">{isKo ? "최근 경기" : "Recent matches"}</h2>
                <ul className="card divide-y divide-gray-100">
                  {recent.map((m) => {
                    const league = LEAGUE_BY_ID.get(m.leagueId);
                    const opp = clubName(m.opponent);
                    const oppLogo = teamLogoOf(m.opponent);
                    const resultLabel = m.result ? (isKo ? { W: "승", D: "무", L: "패" }[m.result] : m.result) : "";
                    const resultTone = m.result === "W" ? "bg-emerald-600 text-white" : m.result === "L" ? "bg-red-500 text-white" : "bg-gray-200 text-gray-700";
                    const minutesText =
                      m.state === "played" ? `${m.minutes}'` :
                      m.state === "bench" ? (isKo ? "벤치" : "Bench") :
                      m.state === "out" ? (isKo ? "명단 제외" : "Not in squad") : "";
                    const leagueLabel = league ? (isKo ? league.nameKo : league.name) : m.leagueName;
                    const contrib = m.state === "played"
                      ? [m.goals > 0 ? (isKo ? `${m.goals}골` : `${m.goals}G`) : "", m.assists > 0 ? (isKo ? `${m.assists}도움` : `${m.assists}A`) : ""].filter(Boolean).join(" ")
                      : "";
                    // Two lines so the opponent's name keeps its width on a 375px screen.
                    const body = (
                      <>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1.5">
                            <span className="shrink-0 text-[11px] text-gray-400">{m.isHome ? "vs" : "@"}</span>
                            {oppLogo && <Image src={oppLogo} alt="" width={18} height={18} className="h-[18px] w-[18px] shrink-0 object-contain" unoptimized />}
                            <span className="truncate text-sm font-semibold text-gray-900">{opp}</span>
                          </span>
                          <span className="mt-0.5 flex items-center gap-1.5 text-xs text-gray-400">
                            <span className="tabular-nums">{m.date.slice(5, 10).replace("-", ".")}</span>
                            {m.leagueLogo && <Image src={m.leagueLogo} alt="" width={14} height={14} className="h-3.5 w-3.5 shrink-0 object-contain" unoptimized />}
                            <span className="truncate">{leagueLabel}</span>
                            {minutesText && <span className="shrink-0 text-gray-500">· {minutesText}</span>}
                            {contrib && <span className="shrink-0 font-semibold text-gray-700">· {contrib}</span>}
                          </span>
                        </span>
                        {m.result && (
                          <span className="flex shrink-0 items-center gap-1.5 text-sm font-bold tabular-nums text-gray-900">
                            {m.teamScore}-{m.opponentScore}
                            <span className={`rounded px-1.5 py-0.5 text-[11px] font-bold ${resultTone}`}>{resultLabel}</span>
                          </span>
                        )}
                        <span className="w-11 shrink-0 text-right">
                          {m.rating !== null ? (
                            <span className={`inline-block min-w-[2.5rem] rounded-md px-1.5 py-0.5 text-center text-xs font-bold tabular-nums ${m.rating >= 7 ? "bg-emerald-600 text-white" : "bg-gray-100 text-gray-700"}`}>{m.rating.toFixed(1)}</span>
                          ) : <span className="text-xs text-gray-300">—</span>}
                        </span>
                      </>
                    );
                    return (
                      <li key={m.fixtureId}>
                        {league ? (
                          <a href={`/${loc}/match/${m.fixtureId}`} className="tap flex items-center gap-2.5 px-4 py-3 no-underline hover:bg-gray-50">{body}</a>
                        ) : (
                          <div className="flex items-center gap-2.5 px-4 py-3">{body}</div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            {/* Per competition — one row each, so competitions compare at a glance */}
            <section>
              <h2 className="mb-3 text-base font-bold text-gray-900">{isKo ? "대회별 기록" : "By competition"}</h2>
              <div className="card overflow-x-auto">
                <table className="w-full min-w-[520px] border-collapse">
                  <thead className="border-b border-gray-100">
                    <tr>
                      {compHead}
                      <th scope="col" className={th}>{isKo ? "출전" : "Apps"}</th>
                      <th scope="col" className={th}>{isKo ? "선발" : "Starts"}</th>
                      <th scope="col" className={th}>{isKo ? "분" : "Min"}</th>
                      <th scope="col" className={th}>{isKo ? "골" : "G"}</th>
                      <th scope="col" className={th}>{isKo ? "도움" : "A"}</th>
                      <th scope="col" className={`${th} pr-4`}>{isKo ? "평점" : "Rating"}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {stats.map((e, idx) => {
                      const r = e.games?.rating ? parseFloat(e.games.rating) : null;
                      return (
                        <tr key={idx}>
                          {compCell(e)}
                          <td className={`${td} font-semibold text-gray-900`}>{safe(e.games?.appearences)}</td>
                          <td className={td}>{safe(e.games?.lineups)}</td>
                          <td className={td}>{safe(e.games?.minutes).toLocaleString()}</td>
                          <td className={`${td} font-semibold text-gray-900`}>{safe(e.goals?.total)}</td>
                          <td className={`${td} font-semibold text-gray-900`}>{safe(e.goals?.assists)}</td>
                          <td className={`${td} pr-4`}>
                            {r !== null ? (
                              <span className={`inline-block min-w-[2.75rem] rounded-md px-1.5 py-0.5 text-center text-xs font-bold ${r >= 7 ? "bg-emerald-600 text-white" : "bg-gray-100 text-gray-700"}`}>{r.toFixed(2)}</span>
                            ) : "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Detail — attacking, passing and defending numbers per competition */}
            <section>
              <h2 className="mb-3 text-base font-bold text-gray-900">{isKo ? "세부 기록" : "Details"}</h2>
              <div className="card overflow-x-auto">
                <table className="w-full min-w-[600px] border-collapse">
                  <thead className="border-b border-gray-100">
                    <tr>
                      {compHead}
                      <th scope="col" className={th}>{isKo ? "슈팅(유효)" : "Shots (on)"}</th>
                      <th scope="col" className={th}>{isKo ? "패스(정확도)" : "Passes (acc.)"}</th>
                      <th scope="col" className={th}>{isKo ? "키패스" : "Key passes"}</th>
                      <th scope="col" className={th}>{isKo ? "드리블" : "Dribbles"}</th>
                      <th scope="col" className={th}>{isKo ? "태클" : "Tackles"}</th>
                      <th scope="col" className={th}>{isKo ? "가로채기" : "Int."}</th>
                      <th scope="col" className={`${th} pr-4`}>{isKo ? "경고/퇴장" : "Cards"}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {stats.map((e, idx) => (
                      <tr key={idx}>
                        {compCell(e)}
                        <td className={td}>{safe(e.shots?.total)} <span className="text-xs text-gray-400">({safe(e.shots?.on)})</span></td>
                        <td className={td}>{safe(e.passes?.total).toLocaleString()} {e.passes?.accuracy ? <span className="text-xs text-gray-400">({e.passes.accuracy}%)</span> : null}</td>
                        <td className={td}>{safe(e.passes?.key)}</td>
                        <td className={td}>{safe(e.dribbles?.success)}/{safe(e.dribbles?.attempts)}</td>
                        <td className={td}>{safe(e.tackles?.total)}</td>
                        <td className={td}>{safe(e.tackles?.interceptions)}</td>
                        <td className={`${td} pr-4`}>
                          <span className="text-amber-600">{safe(e.cards?.yellow)}</span>
                          <span className="text-gray-300"> / </span>
                          <span className="text-red-600">{safe(e.cards?.red) + safe(e.cards?.yellowred)}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}

        {transfers.length > 0 && (
          <section>
            <h2 className="mb-3 text-base font-bold text-gray-900">{isKo ? "이적 기록" : "Transfers"}</h2>
            <ul className="card divide-y divide-gray-100">
              {transfers.map((t) => {
                // Same reading and badge as the Transfer Center: a fee shows its amount, an unknown type no badge.
                const kind = parseTransferType(t.type);
                const badge = kind.kind === "unknown" ? null
                  : kind.kind === "fee" ? { text: kind.fee?.label ?? t.type, cls: KIND.fee.cls }
                  : kind.kind === "other" ? { text: t.type, cls: KIND.other.cls }
                  : { text: isKo ? KIND[kind.kind].ko : KIND[kind.kind].en, cls: KIND[kind.kind].cls };
                const fromLogo = teamLogoOf(t.from), toLogo = teamLogoOf(t.to);
                return (
                  // Phone: date + badge on the first line, the clubs on a full-width second line.
                  <li key={`${t.date}-${t.from.id}-${t.to.id}`} className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 px-4 py-3">
                    <span className="w-20 shrink-0 text-xs tabular-nums text-gray-400">{t.date.replaceAll("-", ".")}</span>
                    <span className="order-last flex w-full min-w-0 items-center gap-1.5 text-sm sm:order-none sm:w-auto sm:flex-1">
                      {fromLogo && <Image src={fromLogo} alt="" width={18} height={18} className="h-[18px] w-[18px] shrink-0 object-contain" unoptimized />}
                      <span className="truncate text-gray-600">{clubName(t.from) || "—"}</span>
                      <span className="shrink-0 text-gray-300" aria-hidden="true">→</span><span className="sr-only">{isKo ? "에서" : "to"}</span>
                      {toLogo && <Image src={toLogo} alt="" width={18} height={18} className="h-[18px] w-[18px] shrink-0 object-contain" unoptimized />}
                      <span className="truncate font-semibold text-gray-900">{clubName(t.to)}</span>
                    </span>
                    {badge && <span className={`ml-auto shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold sm:ml-0 ${badge.cls}`}>{badge.text}</span>}
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {trophies.length > 0 && (
          <section>
            <h2 className="mb-3 flex items-baseline gap-2 text-base font-bold text-gray-900">
              {isKo ? "우승 기록" : "Trophies"}
              <span className="text-xs font-medium text-gray-400">{isKo ? `총 ${trophies.reduce((s, g) => s + g.seasons.length, 0)}회` : `${trophies.reduce((s, g) => s + g.seasons.length, 0)} titles`}</span>
            </h2>
            <ul className="card divide-y divide-gray-100">
              {trophies.map((g) => (
                <li key={`${g.league}-${g.country}`} className="flex items-start gap-3 px-4 py-3">
                  <span className="font-score w-8 shrink-0 text-xl font-bold leading-6 text-gray-900 tabular-nums">{g.seasons.length}</span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-gray-900">{g.league} <span className="text-xs font-normal text-gray-400">{g.country}</span></span>
                    <span className="mt-0.5 block text-xs leading-5 text-gray-500 tabular-nums">{g.seasons.join(" · ")}</span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[11px] text-gray-400">
              {isKo ? "API-Football 자료 기준이며, 최근 시즌 우승은 늦게 반영될 수 있습니다." : "Based on API-Football data; recent titles may be added late."}
            </p>
          </section>
        )}
      </div>
    </main>
  );
}
