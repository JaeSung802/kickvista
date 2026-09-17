import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isValidLocale, type Locale } from "@/lib/i18n";
import { buildMetadata } from "@/lib/seo/metadata";
import { personJsonLd } from "@/lib/seo/jsonld";
import { queryPlayerDetail, queryTeamSquadMembership } from "@/lib/football/query";
import { currentFootballSeason, formatSeasonLabel, SUPPORTED_LEAGUES, LEAGUE_BY_SLUG } from "@/lib/football/constants";
import { getPlayerPhotoUrl, groupSeasonStatsForDisplay, resolveCurrentTeamBanner, hasRealTeamMatch, type PlayerSeasonStat, type CurrentTeamContext, type SquadMembershipStatus } from "@/lib/football/player";
import { nationalityFlag } from "@/lib/football/nationality-flags";
import { TEAM_REGISTRY } from "@/lib/football/teamRegistry";
import { PlayerPhoto } from "@/components/players/PlayerPhoto";
import { PlayerSeasonStats } from "@/components/players/PlayerSeasonStats";
import type { LeagueSlug } from "@/lib/football/types";

// Player profiles + season stats change infrequently (bio never; stats only
// after each match) — a 24h ISR window matches CACHE_TTL.PLAYER at the
// provider layer, so the page and the underlying fetch stay in sync.
export const revalidate = 86_400;

// ─── Helpers ────────────────────────────────────────────────────────────────

function parsePlayerId(raw: string): number | null {
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) return null;
  return n;
}

/** Formats a height/weight string for display: adds the metric unit only
 *  when the raw value is a bare number — a value that already carries a unit
 *  (K League 2 sometimes returns "190 cm") is passed through unchanged, never
 *  duplicated. Unparseable/empty values return null so the caller's existing
 *  "hide the row" behavior still applies — never a guessed value. */
function formatHeightCm(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (/cm/i.test(trimmed)) return trimmed;
  const n = parseFloat(trimmed);
  return Number.isFinite(n) ? `${n} cm` : null;
}
function formatWeightKg(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (/kg/i.test(trimmed)) return trimmed;
  const n = parseFloat(trimmed);
  return Number.isFinite(n) ? `${n} kg` : null;
}

/**
 * Season label for the page-level fallback banner. Reuses formatSeasonLabel
 * (Euro "2025/26 시즌" vs calendar "2025 시즌") only when every stat entry in
 * the resolved season maps to the SAME known SUPPORTED_LEAGUES slug — if the
 * competitions are mixed or unregistered, guessing a single format could
 * misrepresent one of them, so this falls back to the bare season number
 * with the generic "시즌"/"season" suffix instead of assuming a format.
 */
function resolvedSeasonBannerLabel(seasonStats: PlayerSeasonStat[], resolvedSeason: number, locale: Locale): string {
  const knownSlugs = new Set(
    seasonStats
      .map((s) => SUPPORTED_LEAGUES.find((l) => l.id === s.leagueId)?.slug)
      .filter((slug): slug is LeagueSlug => Boolean(slug))
  );
  if (knownSlugs.size === 1) {
    const [slug] = knownSlugs;
    return formatSeasonLabel(slug, resolvedSeason, locale);
  }
  return locale === "ko" ? `${resolvedSeason} 시즌` : `${resolvedSeason} season`;
}

export interface PlayerLabels {
  title: (name: string) => string;
  description: (name: string) => string;
  notFoundTitle: string;
  notFoundBody: string;
  backHome: string;
  profile: string;
  nationality: string;
  birthDate: string;
  birthPlace: string;
  age: string;
  height: string;
  weight: string;
  position: string;
  injured: string;
  seasonStats: string;
  noStats: string;
  fallbackNotice: (seasonLabel: string) => string;
  apps: string; starts: string; subIn: string; subOut: string;
  minutes: string; rating: string; goals: string; assists: string;
  yellow: string; red: string;
  saves: string; conceded: string;
  detailStats: string;
  shots: string; shotsOn: string; passes: string; keyPasses: string;
  passAcc: string; tackles: string; interceptions: string;
  dribbles: string; dribbleSuccess: string;
  duels: string; duelsWon: string; penScored: string; penMissed: string; penSaved: string;
  foulsDrawn: string; foulsCommitted: string;
  years: string;
  international: string;
  competitionsLabel: string;
  noAppearances: string;
  /** Rendered server-side, ABOVE the competition selector, only when the
   *  requested `?team=` context is a confirmed squad member with no matching
   *  season record (Phase 4-C4.4) — never inside the selector/card array
   *  itself, so it can never be mistaken for or displace a real record. */
  currentTeamNoStatsTitle: (teamName: string) => string;
  currentTeamNoStatsBody: string;
  /** Shown as an explicit "-" (never a fabricated 0.0) on the rating tile
   *  when a real record has appearances > 0 but no rating value (Phase
   *  4-C4.4 §3) — the visible tile text is "-"; this is the accessible
   *  (aria-label) explanation of what that dash means. */
  ratingUnavailable: string;
}

/**
 * Client-safe subset of PlayerLabels for `<PlayerSeasonStats>` (a "use
 * client" component). Every field is explicitly re-declared as `string` here
 * — deliberately NOT `Omit<PlayerLabels, "title" | "description" |
 * "fallbackNotice">`, because Omit only removes keys; it would silently let
 * a *future* function-typed field added to PlayerLabels flow through
 * unchanged and reintroduce this exact bug. `title`/`description`/
 * `fallbackNotice` are functions (React Server Components cannot pass
 * functions to Client Components — that was the exact "Functions cannot be
 * passed directly to Client Components" runtime error) and PlayerSeasonStats
 * never used them anyway.
 */
export interface PlayerSeasonStatsLabels {
  apps: string; starts: string; subIn: string; subOut: string;
  minutes: string; rating: string; goals: string; assists: string;
  yellow: string; red: string;
  saves: string; conceded: string;
  detailStats: string;
  shots: string; shotsOn: string; passes: string; keyPasses: string;
  passAcc: string; tackles: string; interceptions: string;
  dribbles: string; dribbleSuccess: string;
  duels: string; duelsWon: string; penScored: string; penMissed: string; penSaved: string;
  foulsDrawn: string; foulsCommitted: string;
  international: string;
  competitionsLabel: string;
  noAppearances: string;
  ratingUnavailable: string;
}

/** Picks exactly the fields PlayerSeasonStatsLabels declares — a fresh
 *  object literal, never a spread of `t`, so no other (possibly
 *  function-typed) field can accidentally tag along. */
export function toClientStatsLabels(t: PlayerLabels): PlayerSeasonStatsLabels {
  return {
    apps: t.apps, starts: t.starts, subIn: t.subIn, subOut: t.subOut,
    minutes: t.minutes, rating: t.rating, goals: t.goals, assists: t.assists,
    yellow: t.yellow, red: t.red,
    saves: t.saves, conceded: t.conceded,
    detailStats: t.detailStats,
    shots: t.shots, shotsOn: t.shotsOn, passes: t.passes, keyPasses: t.keyPasses,
    passAcc: t.passAcc, tackles: t.tackles, interceptions: t.interceptions,
    dribbles: t.dribbles, dribbleSuccess: t.dribbleSuccess,
    duels: t.duels, duelsWon: t.duelsWon, penScored: t.penScored, penMissed: t.penMissed, penSaved: t.penSaved,
    foulsDrawn: t.foulsDrawn, foulsCommitted: t.foulsCommitted,
    international: t.international,
    competitionsLabel: t.competitionsLabel,
    noAppearances: t.noAppearances,
    ratingUnavailable: t.ratingUnavailable,
  };
}

export const labels: Record<Locale, PlayerLabels> = {
  ko: {
    title: (name: string) => `${name} — 선수 프로필 & 시즌 기록`,
    description: (name: string) => `${name}의 프로필, 국적, 시즌별 출전·득점·도움 기록을 확인하세요.`,
    notFoundTitle: "선수 정보를 불러올 수 없습니다",
    notFoundBody: "요청하신 선수 정보를 찾을 수 없습니다. 잠시 후 다시 시도해 주세요.",
    backHome: "← 홈으로 돌아가기",
    profile: "프로필",
    nationality: "국적",
    birthDate: "생년월일",
    birthPlace: "출생지",
    age: "나이",
    height: "키",
    weight: "몸무게",
    position: "포지션",
    injured: "부상 중",
    seasonStats: "시즌 기록",
    noStats: "이번 시즌 기록이 없습니다.",
    fallbackNotice: (seasonLabel: string) => `현재 시즌 기록이 없어 ${seasonLabel} 기록을 표시합니다.`,
    apps: "출전", starts: "선발", subIn: "교체 IN", subOut: "교체 OUT",
    minutes: "출장시간", rating: "평점", goals: "득점", assists: "도움",
    yellow: "경고", red: "퇴장",
    saves: "선방", conceded: "실점",
    detailStats: "상세 기록",
    shots: "슈팅", shotsOn: "유효슈팅", passes: "패스", keyPasses: "키패스",
    passAcc: "패스 성공률", tackles: "태클", interceptions: "인터셉트",
    dribbles: "드리블 시도", dribbleSuccess: "드리블 성공",
    duels: "경합", duelsWon: "경합 승리", penScored: "페널티 득점", penMissed: "페널티 실축", penSaved: "페널티 선방",
    foulsDrawn: "파울 유도", foulsCommitted: "파울",
    years: "세",
    international: "A매치",
    competitionsLabel: "포함 대회",
    noAppearances: "0경기 · 이번 시즌 출전 기록 없음",
    currentTeamNoStatsTitle: (teamName: string) => `${teamName} 현재 팀 기록 없음`,
    currentTeamNoStatsBody: "현재 시즌에 이 팀으로 등록된 경기 기록이 없습니다.",
    ratingUnavailable: "평점 데이터 없음",
  },
  en: {
    title: (name: string) => `${name} — Player Profile & Season Stats`,
    description: (name: string) => `${name}'s profile, nationality, and season-by-season appearances, goals and assists.`,
    notFoundTitle: "Player data unavailable",
    notFoundBody: "We couldn't find this player right now. Please try again in a moment.",
    backHome: "← Back to home",
    profile: "Profile",
    nationality: "Nationality",
    birthDate: "Date of Birth",
    birthPlace: "Birthplace",
    age: "Age",
    height: "Height",
    weight: "Weight",
    position: "Position",
    injured: "Injured",
    seasonStats: "Season Stats",
    noStats: "No stats available for this season.",
    fallbackNotice: (seasonLabel: string) => `Current-season data is unavailable, so ${seasonLabel} statistics are shown.`,
    apps: "Apps", starts: "Starts", subIn: "Sub In", subOut: "Sub Out",
    minutes: "Minutes", rating: "Rating", goals: "Goals", assists: "Assists",
    yellow: "Yellow", red: "Red",
    saves: "Saves", conceded: "Conceded",
    detailStats: "Detailed Stats",
    shots: "Shots", shotsOn: "Shots on Target", passes: "Passes", keyPasses: "Key Passes",
    passAcc: "Pass Accuracy", tackles: "Tackles", interceptions: "Interceptions",
    dribbles: "Dribble Attempts", dribbleSuccess: "Successful Dribbles",
    duels: "Duels", duelsWon: "Duels Won", penScored: "Penalties Scored", penMissed: "Penalties Missed", penSaved: "Penalties Saved",
    foulsDrawn: "Fouls Drawn", foulsCommitted: "Fouls Committed",
    years: "y",
    international: "International",
    competitionsLabel: "Competitions",
    noAppearances: "0 apps · No appearances this season",
    currentTeamNoStatsTitle: (teamName: string) => `No stats for ${teamName}`,
    currentTeamNoStatsBody: "No match records are available for this team in the current season.",
    ratingUnavailable: "Rating unavailable",
  },
} as const;

// ─── Metadata ───────────────────────────────────────────────────────────────

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}): Promise<Metadata> {
  const { locale, id } = await params;
  if (!isValidLocale(locale)) return {};
  const playerId = parsePlayerId(id);
  if (!playerId) return {};

  const loc = locale as Locale;
  const season = currentFootballSeason();
  const result = await queryPlayerDetail(playerId, season);
  if (!result) return {};

  const t = labels[loc];
  const name = result.detail.profile.name;
  return buildMetadata({
    locale: loc,
    title: t.title(name),
    description: t.description(name),
    path: `/player/${playerId}`,
  });
}

// ─── Small presentational helpers ──────────────────────────────────────────

function ProfileRow({ label, value }: { label: string; value: string | null }) {
  if (value === null || value === "") return null;
  return (
    <div className="flex items-center justify-between px-4 py-2.5 bg-gray-50 rounded-xl border border-gray-100">
      <span className="text-xs text-gray-400">{label}</span>
      <span className="text-xs font-bold text-gray-900">{value}</span>
    </div>
  );
}

// ─── Page ───────────────────────────────────────────────────────────────────

/**
 * Normalizes and verifies a `?team=` query value against TEAM_REGISTRY.
 * Only a single non-empty string is ever accepted — an array (repeated
 * query key), empty string, or any slug not present in TEAM_REGISTRY is
 * silently ignored (treated as "no context"), never guessed or coerced.
 */
export function resolveTeamContextSlug(raw: string | string[] | undefined): string | null {
  if (typeof raw !== "string" || raw.length === 0) return null;
  return raw in TEAM_REGISTRY ? raw : null;
}

export default async function PlayerPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{ team?: string | string[] }>;
}) {
  const { locale, id } = await params;
  if (!isValidLocale(locale)) notFound();

  const playerId = parsePlayerId(id);
  if (!playerId) notFound();

  const loc = locale as Locale;
  const isKo = loc === "ko";
  const t = labels[loc];
  const season = currentFootballSeason();

  const teamSlug = resolveTeamContextSlug((await searchParams).team);

  const result = await queryPlayerDetail(playerId, season);

  if (!result) {
    return (
      <main className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-10 max-w-md w-full text-center">
          <span className="text-5xl mb-4 block">👤</span>
          <h1 className="text-lg font-black text-gray-900 mb-2">{t.notFoundTitle}</h1>
          <p className="text-sm text-gray-500 mb-6">{t.notFoundBody}</p>
          <a href={`/${loc}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-600 hover:text-emerald-700 transition-colors">
            {t.backHome}
          </a>
        </div>
      </main>
    );
  }

  const { detail, usedFallback, resolvedSeason, requestedSeason } = result;
  const { profile, seasonStats } = detail;
  const photoUrl = getPlayerPhotoUrl(profile.photo);

  // Current-team context (Phase 4-C4.2 §4-5, tightened in 4-C4.3): only
  // built from a verified TEAM_REGISTRY entry, never from an arbitrary/
  // unverified query value. Always describes the REQUESTED season (not a
  // resolved-fallback season — see CurrentTeamContext's own doc comment for
  // why that distinction matters when the two happen to differ).
  const teamEntry = teamSlug ? TEAM_REGISTRY[teamSlug] : null;
  const teamLeague = teamEntry ? LEAGUE_BY_SLUG[teamEntry.leagueSlug] : undefined;
  const groupedCards = groupSeasonStatsForDisplay(seasonStats);

  // The `team=` query is only a navigation hint — a registered slug alone is
  // never proof the player belongs to that team (Phase 4-C4.3). A real
  // matching card already answers the question without any lookup; only
  // when one is absent do we spend a squad-membership call, and only a
  // confirmed "member" result is allowed to produce a synthetic card.
  let membershipStatus: SquadMembershipStatus = "unknown";
  if (teamEntry && !hasRealTeamMatch(groupedCards, teamEntry.id, teamLeague?.id ?? null, requestedSeason)) {
    membershipStatus = await queryTeamSquadMembership(teamEntry.id, playerId);
  }

  const currentTeamContext: CurrentTeamContext | null = teamEntry
    ? {
        teamId: teamEntry.id,
        teamName: isKo ? teamEntry.nameKo : teamEntry.nameEn,
        leagueId: teamLeague?.id ?? null,
        season: requestedSeason,
        membershipStatus,
      }
    : null;
  // Real records are never displaced: `displayCards` is exactly what
  // groupSeasonStatsForDisplay produced, with no synthetic card ever
  // inserted (Phase 4-C4.4). The "no stats for this team" note is resolved
  // separately and rendered as its own banner above the selector.
  const displayCards = groupedCards;
  const currentTeamBanner = resolveCurrentTeamBanner(groupedCards, currentTeamContext);

  const jsonLd = personJsonLd({
    name: profile.name,
    nationality: profile.nationality,
    birthDate: profile.birthDate,
    playerId: profile.id,
    locale: loc,
  });

  return (
    <main className="bg-gray-50 min-h-screen">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      {/* ── Profile header ── */}
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="flex items-center gap-5">
            <PlayerPhoto photoUrl={photoUrl} name={profile.name} size={72} eager />
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-black text-gray-900 truncate">{profile.name}</h1>
              <div className="flex items-center gap-2 mt-2 flex-wrap">
                {profile.nationality && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-gray-600 bg-gray-100 px-2.5 py-1 rounded-full">
                    {nationalityFlag(profile.nationality)} {profile.nationality}
                  </span>
                )}
                {profile.age !== null && (
                  <span className="text-xs font-semibold text-gray-600 bg-gray-100 px-2.5 py-1 rounded-full">
                    {profile.age}{t.years}
                  </span>
                )}
                {profile.injured === true && (
                  <span className="text-xs font-bold text-red-700 bg-red-50 border border-red-200 px-2.5 py-1 rounded-full">
                    {t.injured}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col gap-6">

        {/* ── Basic profile ── */}
        <section>
          <div className="flex items-center gap-3 mb-4">
            <span className="w-1 h-5 rounded-full bg-emerald-600 shrink-0" />
            <h2 className="text-base font-bold text-gray-900">{t.profile}</h2>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <ProfileRow label={t.birthDate} value={profile.birthDate} />
            <ProfileRow label={t.birthPlace} value={profile.birthPlace} />
            <ProfileRow label={t.height} value={formatHeightCm(profile.height)} />
            <ProfileRow label={t.weight} value={formatWeightKg(profile.weight)} />
          </div>
        </section>

        {/* ── Season stats, one card per team+competition ── */}
        <section>
          <div className="flex items-center gap-3 mb-4">
            <span className="w-1 h-5 rounded-full bg-emerald-600 shrink-0" />
            <h2 className="text-base font-bold text-gray-900">{t.seasonStats}</h2>
          </div>
          {usedFallback && (
            <div className="flex items-start gap-2 mb-4 px-4 py-3 bg-amber-50 border border-amber-200 rounded-xl">
              <span className="shrink-0 text-base leading-none" aria-hidden>ℹ️</span>
              <p className="text-xs text-amber-800 leading-relaxed wrap-break-word">
                {t.fallbackNotice(resolvedSeasonBannerLabel(seasonStats, resolvedSeason, loc))}
              </p>
            </div>
          )}
          {currentTeamBanner && (
            <div className="mb-4 px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl">
              <p className="text-xs font-bold text-gray-700">{t.currentTeamNoStatsTitle(currentTeamBanner.teamName)}</p>
              <p className="text-xs text-gray-400 mt-0.5">{t.currentTeamNoStatsBody}</p>
            </div>
          )}
          {displayCards.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-8 text-center text-sm text-gray-400">
              {t.noStats}
            </div>
          ) : (
            <PlayerSeasonStats cards={displayCards} isKo={isKo} locale={loc} t={toClientStatsLabels(t)} teamContextId={teamEntry?.id ?? null} />
          )}
        </section>
      </div>
    </main>
  );
}
