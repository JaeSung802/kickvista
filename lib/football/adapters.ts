/**
 * Football Data Adapters
 *
 * Bridges domain types (Fixture, Standings, StandingEntry) to the
 * view-model types consumed by UI components (MatchCard, StandingsPreview,
 * LeagueCards).
 *
 * Components receive plain view-model objects so they stay decoupled from
 * the data-fetching layer. Swap providers freely — components never change.
 */

import type { Fixture, Standings, StandingEntry, LeagueSlug } from "./types";
import type { Locale } from "@/lib/i18n";
import { LEAGUE_BY_SLUG, LIVE_STATUSES, FINISHED_STATUSES } from "./constants";
import { fixtureDateKey, fixtureTimeKST } from "./date-helpers";

const LIVE_SET       = new Set(LIVE_STATUSES);
const FINISHED_SET   = new Set(FINISHED_STATUSES);
const POSTPONED_SET  = new Set(["PST"]);
const CANCELLED_SET  = new Set(["CANC", "ABD"]);

// ---------------------------------------------------------------------------
// Match view-model (mirrors MatchCard's Match interface)
// ---------------------------------------------------------------------------

export interface MatchViewModel {
  id: string;
  homeTeam: string;
  awayTeam: string;
  homeFlag: string;
  awayFlag: string;
  homeLogo?: string;   // API logo URL for home team
  awayLogo?: string;   // API logo URL for away team
  homeScore?: number;
  awayScore?: number;
  status: "live" | "upcoming" | "finished" | "postponed" | "cancelled";
  time?: string;       // "HH:MM" local kick-off time for upcoming matches
  minute?: number;     // elapsed minute for live matches
  leagueId: number;    // numeric league ID (always present, even for unsupported leagues)
  league: string;      // display name
  leagueSlug: LeagueSlug | null; // null = unsupported (no KickVista league page)
  leagueFlag: string;  // flag emoji
  venue?: string;
  date?: string;       // ISO date string (YYYY-MM-DD) for grouping by date
}

/**
 * Convert a domain Fixture to the MatchViewModel expected by MatchCard.
 * Pass `locale` to get the localised league name.
 */
export function fixtureToMatch(
  fixture: Fixture,
  locale: "ko" | "en" = "en"
): MatchViewModel {
  const league = fixture.leagueSlug ? LEAGUE_BY_SLUG[fixture.leagueSlug] : undefined;

  const status: MatchViewModel["status"] = LIVE_SET.has(fixture.status)
    ? "live"
    : FINISHED_SET.has(fixture.status)
    ? "finished"
    : POSTPONED_SET.has(fixture.status)
    ? "postponed"
    : CANCELLED_SET.has(fixture.status)
    ? "cancelled"
    : "upcoming";

  // Extract KST kick-off time ("HH:mm") — timezone-independent
  const kickOffTime = fixture.date ? fixtureTimeKST(fixture.date) : undefined;

  return {
    id: String(fixture.id),
    homeTeam: locale === "ko" ? (fixture.homeTeam.nameKo ?? fixture.homeTeam.name) : fixture.homeTeam.name,
    awayTeam: locale === "ko" ? (fixture.awayTeam.nameKo ?? fixture.awayTeam.name) : fixture.awayTeam.name,
    homeFlag: fixture.homeTeam.flag,
    awayFlag: fixture.awayTeam.flag,
    homeLogo: fixture.homeTeam.logo,
    awayLogo: fixture.awayTeam.logo,
    homeScore: fixture.homeScore,
    awayScore: fixture.awayScore,
    status,
    time: status === "upcoming" ? kickOffTime : undefined,
    minute: fixture.minute,
    leagueId: fixture.leagueId,
    league: league
      ? locale === "ko" ? league.nameKo : league.name
      : (fixture.leagueName ?? "Unknown competition"),
    leagueSlug: fixture.leagueSlug,
    leagueFlag: league?.flag ?? "⚽",
    venue: fixture.venue,
    date: fixture.date ? fixtureDateKey(fixture.date) : undefined,
  };
}

/**
 * Convert an array of domain Fixtures to MatchViewModels.
 */
export function fixturesToMatches(
  fixtures: Fixture[],
  locale: "ko" | "en" = "en"
): MatchViewModel[] {
  return fixtures.map((f) => fixtureToMatch(f, locale));
}

// ---------------------------------------------------------------------------
// Standings view-model (mirrors StandingsPreview's row format)
// ---------------------------------------------------------------------------

export interface StandingRowViewModel {
  pos: number;
  teamId: number;      // API team ID (for CDN logo URL and slug lookup)
  team: string;
  teamKo?: string;
  displayName: string;  // locale-resolved: nameKo for "ko", name for "en"
  flag: string;
  logo?: string;       // API logo URL
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gd: string;   // formatted: "+5", "-3", "0"
  pts: number;
  form: string[];     // ["W", "D", "L", ...]
  description?: string;
}

/**
 * Format goal difference as a signed string: "+5", "0", "-3". A missing or
 * non-finite value (null/undefined/NaN/Infinity, or a non-number) is "-",
 * never "null"/"NaN" and never parsed out of a string.
 */
export function formatGD(gd: unknown): string {
  if (typeof gd !== "number" || !Number.isFinite(gd)) return "-";
  if (gd > 0) return `+${gd}`;
  return String(gd);
}

/**
 * Convert a domain StandingEntry to the view-model row.
 */
export function standingEntryToRow(
  entry: StandingEntry,
  locale: Locale
): StandingRowViewModel {
  return {
    pos: entry.rank,
    teamId: entry.team.id,
    team: entry.team.name,
    teamKo: entry.team.nameKo,
    displayName: locale === "ko" ? (entry.team.nameKo ?? entry.team.name) : entry.team.name,
    flag: entry.team.flag,
    logo: entry.team.logo,
    played: entry.played,
    won: entry.won,
    drawn: entry.drawn,
    lost: entry.lost,
    gd: formatGD(entry.goalDifference),
    pts: entry.points,
    form: entry.form ? entry.form.slice(0, 5).split("") : [],
    description: entry.description,
  };
}

/**
 * Compatibility adapter for flat, single-table consumers (home, league,
 * team pages): returns ONLY the first group's entries, exactly what those
 * pages showed before groups were preserved. Correct for every single-table
 * league; for a multi-group competition it deliberately ignores the other
 * groups — use `standings.groups` directly when every group matters.
 */
export function firstGroupStandingsTable(standings: Standings): StandingEntry[] {
  return standings.groups[0]?.entries ?? [];
}

function isValidRank(rank: unknown): rank is number {
  return typeof rank === "number" && Number.isInteger(rank) && rank > 0;
}

/**
 * Returns a NEW array sorted by valid `rank` ascending (positive integers);
 * ties keep their original order, and entries with a missing/invalid rank
 * follow in their original order. The input array is never mutated.
 */
export function sortStandingEntriesByRank<T extends { rank: unknown }>(entries: readonly T[]): T[] {
  return entries
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => {
      const aValid = isValidRank(a.entry.rank);
      const bValid = isValidRank(b.entry.rank);
      if (aValid && bValid && a.entry.rank !== b.entry.rank) {
        return (a.entry.rank as number) - (b.entry.rank as number);
      }
      if (aValid !== bValid) return aValid ? -1 : 1;
      return a.index - b.index;
    })
    .map(({ entry }) => entry);
}

/**
 * Convert one table's entries to view-model rows, rank-sorted (stable,
 * non-mutating). Optionally limit to the top N entries.
 */
export function standingsToRows(
  entries: readonly StandingEntry[],
  locale: Locale,
  limit?: number
): StandingRowViewModel[] {
  const rows = sortStandingEntriesByRank(entries)
    .map((entry) => standingEntryToRow(entry, locale));

  return limit !== undefined ? rows.slice(0, limit) : rows;
}

// ---------------------------------------------------------------------------
// League card view-model
// ---------------------------------------------------------------------------

export interface LeagueCardViewModel {
  slug: LeagueSlug;
  name: string;
  nameKo: string;
  country: string;
  countryKo: string;
  flag: string;
  liveCount: number;   // number of currently live matches
  totalCount: number;  // total fixtures today
}

/**
 * Build league card view-models from the live and total fixture counts.
 * Falls back to 0 for leagues with no fixtures today.
 */
export function buildLeagueCards(
  liveCounts: Partial<Record<LeagueSlug, number>>,
  totalCounts: Partial<Record<LeagueSlug, number>>
): LeagueCardViewModel[] {
  return Object.values(LEAGUE_BY_SLUG).map((league) => ({
    slug: league.slug,
    name: league.name,
    nameKo: league.nameKo,
    country: league.country,
    countryKo: league.countryKo,
    flag: league.flag,
    liveCount: liveCounts[league.slug] ?? 0,
    totalCount: totalCounts[league.slug] ?? 0,
  }));
}
