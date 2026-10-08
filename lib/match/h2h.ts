import type { Locale } from "@/lib/i18n";
import type { H2HData, H2HRecord, Team } from "@/lib/football/types";
import { resolveH2HOutcome } from "@/lib/football/types";
import { LEAGUE_IDS, SUPPORTED_LEAGUES } from "@/lib/football/constants";

// ---------------------------------------------------------------------------
// Phase 4-D6: plain, serializable view-model for the match-detail H2H tab.
// Outcomes come only from `resolveH2HOutcome` (explicit winner → shoot-out →
// score) — never re-derived here from scores. Summary counts come only from
// the query's `data.summary`. Pure module: no React, DOM, env or fetch.
// ---------------------------------------------------------------------------

export type H2HStatusKind = "FT" | "AET" | "PEN";
/** Result from the CURRENT fixture's home team perspective. */
export type H2HPerspectiveResult = "win" | "draw" | "loss";

export interface H2HTeamView {
  id: number;
  name: string;
  logo: string | null;
}

export interface H2HRowView {
  key: string;
  fixtureId: number;
  /** Canonical match URL — supported leagues with a valid fixture ID only. */
  href: string | null;
  /** KST calendar date ("2026. 10. 8." / "8 Oct 2026"), or "-" when invalid. */
  dateText: string;
  leagueNameRaw: string;
  leagueName: string;
  round: string | null;
  home: H2HTeamView;
  away: H2HTeamView;
  /** Main score (full time, incl. extra time); "-" when missing, real 0 kept. */
  homeScoreText: string;
  awayScoreText: string;
  /** Shoot-out score — only when both sides are valid numbers. */
  penaltyScore: { home: number; away: number } | null;
  statusKind: H2HStatusKind | null;
  /** "연장 종료" / "After extra time", "승부차기" / "After penalties"; null for FT. */
  statusLabel: string | null;
  winnerTeamId: number | null;
  homeWon: boolean;
  awayWon: boolean;
  isDraw: boolean;
  perspectiveResult: H2HPerspectiveResult | null;
  ariaLabel: string;
}

export interface MatchH2HView {
  matchCount: number;
  homeWins: number;
  draws: number;
  awayWins: number;
  /** 0–100 each; all 0 when there are no matches. */
  ratios: { homeWins: number; draws: number; awayWins: number };
  summaryTitle: string;
  summaryText: string;
  homeTeam: H2HTeamView;
  awayTeam: H2HTeamView;
  rows: H2HRowView[];
}

const SUPPORTED_LEAGUE_IDS = new Set<number>(LEAGUE_IDS);
const LEAGUE_BY_ID = new Map(SUPPORTED_LEAGUES.map((l) => [l.id, l]));
const EN_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const KST_PARTS = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Seoul", year: "numeric", month: "numeric", day: "numeric" });

const isPositiveInt = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n > 0;
const isScore = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** ISO instant → KST calendar date. Runtime-timezone independent; "-" if invalid. */
export function formatH2HDate(iso: string, locale: Locale): string {
  const t = typeof iso === "string" ? Date.parse(iso) : NaN;
  if (!Number.isFinite(t)) return "-";
  const parts = KST_PARTS.formatToParts(new Date(t));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const y = get("year"), m = get("month"), d = get("day");
  if (![y, m, d].every(Number.isInteger) || m < 1 || m > 12) return "-";
  return locale === "ko" ? `${y}. ${m}. ${d}.` : `${d} ${EN_MONTHS[m - 1]} ${y}`;
}

export function buildH2HMatchHref(fixtureId: number, leagueId: number, locale: Locale): string | null {
  return isPositiveInt(fixtureId) && SUPPORTED_LEAGUE_IDS.has(leagueId) ? `/${locale}/match/${fixtureId}` : null;
}

/** Exact league-ID match only; unknown leagues keep the API name. */
export function localizeH2HLeagueName(leagueId: number, rawName: string, locale: Locale): string {
  const league = LEAGUE_BY_ID.get(leagueId);
  if (!league) return rawName;
  return locale === "ko" ? league.nameKo : league.name;
}

export function computeH2HRatios(homeWins: number, draws: number, awayWins: number, total: number) {
  const pct = (n: number) => (total > 0 && Number.isFinite(n) && n > 0 ? Math.min(100, Math.max(0, (n / total) * 100)) : 0);
  return { homeWins: pct(homeWins), draws: pct(draws), awayWins: pct(awayWins) };
}

const teamName = (t: Team, locale: Locale) => (locale === "ko" ? (t.nameKo ?? t.name) : t.name);

export function buildMatchH2HView({
  data,
  currentHomeTeam,
  currentAwayTeam,
  locale,
}: {
  data: H2HData;
  currentHomeTeam: Team;
  currentAwayTeam: Team;
  locale: Locale;
}): MatchH2HView {
  const ko = locale === "ko";
  const homeName = teamName(currentHomeTeam, locale), awayName = teamName(currentAwayTeam, locale);
  // Resolve a historical side: the current two teams by ID only, otherwise the record's own name.
  const side = (id: number, rawName: string, rawLogo: string | null): H2HTeamView => {
    if (id === currentHomeTeam.id) return { id, name: homeName, logo: currentHomeTeam.logo ?? rawLogo };
    if (id === currentAwayTeam.id) return { id, name: awayName, logo: currentAwayTeam.logo ?? rawLogo };
    return { id, name: rawName, logo: rawLogo };
  };

  const usedKeys = new Set<string>();
  const rows = data.matches.map((m: H2HRecord, index): H2HRowView => {
    const outcome = resolveH2HOutcome(m);
    const home = side(m.homeTeamId, m.homeTeam, m.homeTeamLogoUrl);
    const away = side(m.awayTeamId, m.awayTeam, m.awayTeamLogoUrl);
    const statusKind = m.status === "FT" || m.status === "AET" || m.status === "PEN" ? m.status : null;
    const statusLabel = statusKind === "AET" ? (ko ? "연장 종료" : "After extra time") : statusKind === "PEN" ? (ko ? "승부차기" : "After penalties") : null;
    const penaltyScore = statusKind === "PEN" && isScore(m.penaltyHome) && isScore(m.penaltyAway) ? { home: m.penaltyHome, away: m.penaltyAway } : null;
    const winnerTeamId = outcome ? outcome.winnerTeamId : null;
    const isDraw = outcome?.result === "draw";
    const perspectiveResult: H2HPerspectiveResult | null = !outcome
      ? null
      : isDraw
        ? "draw"
        : winnerTeamId === currentHomeTeam.id
          ? "win"
          : winnerTeamId === currentAwayTeam.id
            ? "loss"
            : null;
    const homeScoreText = isScore(m.homeScore) ? String(m.homeScore) : "-";
    const awayScoreText = isScore(m.awayScore) ? String(m.awayScore) : "-";
    const dateText = formatH2HDate(m.date, locale);
    const leagueName = localizeH2HLeagueName(m.leagueId, m.leagueName, locale);
    const round = typeof m.round === "string" && m.round.trim() !== "" ? m.round : null;

    // Accessible sentence — built only from the fields above (same outcome as the visuals).
    const sep = ko ? " 대 " : " to ";
    const parts: string[] = [];
    if (dateText !== "-") parts.push(dateText);
    if (leagueName.trim() !== "") parts.push(leagueName);
    parts.push(isScore(m.homeScore) && isScore(m.awayScore)
      ? `${home.name} ${homeScoreText}${sep}${awayScoreText} ${away.name}`
      : `${home.name}${ko ? " 대 " : " vs "}${away.name}`);
    if (statusKind === "AET") parts.push(ko ? "연장 종료" : "after extra time");
    if (statusKind === "PEN") parts.push(penaltyScore ? `${ko ? "승부차기" : "penalties"} ${penaltyScore.home}${sep}${penaltyScore.away}` : ko ? "승부차기" : "after penalties");
    if (isDraw) parts.push(ko ? "무승부" : "draw");
    else if (winnerTeamId !== null && (winnerTeamId === home.id || winnerTeamId === away.id)) {
      const winnerName = winnerTeamId === home.id ? home.name : away.name;
      parts.push(ko ? `${winnerName} 승리` : `${winnerName} won`);
    }

    let key = isPositiveInt(m.fixtureId) ? `fx-${m.fixtureId}` : `row-${index}`;
    if (usedKeys.has(key)) key = `${key}-${index}`;
    usedKeys.add(key);

    return {
      key, fixtureId: m.fixtureId, href: buildH2HMatchHref(m.fixtureId, m.leagueId, locale), dateText,
      leagueNameRaw: m.leagueName, leagueName, round, home, away, homeScoreText, awayScoreText, penaltyScore,
      statusKind, statusLabel, winnerTeamId, homeWon: winnerTeamId !== null && winnerTeamId === home.id,
      awayWon: winnerTeamId !== null && winnerTeamId === away.id, isDraw, perspectiveResult, ariaLabel: parts.join(", "),
    };
  });

  // Summary counts come from the query's summary (team1/team2), oriented to the current fixture by ID.
  const s = data.summary;
  const flipped = data.team1Id !== currentHomeTeam.id && data.team2Id === currentHomeTeam.id;
  const homeWins = flipped ? s.team2Wins : s.team1Wins;
  const awayWins = flipped ? s.team1Wins : s.team2Wins;
  const draws = s.draws;
  const matchCount = rows.length;

  return {
    matchCount, homeWins, draws, awayWins,
    ratios: computeH2HRatios(homeWins, draws, awayWins, matchCount),
    summaryTitle: ko ? `최근 ${matchCount}경기 맞대결` : matchCount === 1 ? "Last meeting" : `Last ${matchCount} meetings`,
    summaryText: ko
      ? `${homeName} ${homeWins}승, 무승부 ${draws}, ${awayName} ${awayWins}승`
      : `${homeName} ${homeWins} ${homeWins === 1 ? "win" : "wins"}, ${draws} ${draws === 1 ? "draw" : "draws"}, ${awayName} ${awayWins} ${awayWins === 1 ? "win" : "wins"}`,
    homeTeam: { id: currentHomeTeam.id, name: homeName, logo: currentHomeTeam.logo ?? null },
    awayTeam: { id: currentAwayTeam.id, name: awayName, logo: currentAwayTeam.logo ?? null },
    rows,
  };
}
