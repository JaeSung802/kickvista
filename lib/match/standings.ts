import type { Locale } from "@/lib/i18n";
import type { LeagueSlug, StandingEntry, Standings } from "@/lib/football/types";
import { formatGD, sortStandingEntriesByRank } from "@/lib/football/adapters";
import { canonicalLeagueUrl, canonicalTeamUrl, CANONICAL_LEAGUE_URL_SLUGS } from "@/lib/football/slugs";
import { getTeamSlugById } from "@/lib/football/teamRegistry";

// ---------------------------------------------------------------------------
// Phase 4-D5: plain, serializable view-model for the match-detail Standings
// tab. Every value comes from the API as-is — rank, points and goal
// difference are never recomputed; a missing/non-finite number shows "-".
// ---------------------------------------------------------------------------

export type StandingFormResult = "W" | "D" | "L";

export interface StandingFormItem {
  /** The API character verbatim. */
  raw: string;
  /** Only an exact "W"/"D"/"L" maps to a result — anything else stays null. */
  result: StandingFormResult | null;
}

export interface MatchStandingRow {
  /** Unique within the whole view: group index + original position + team. */
  key: string;
  rank: string;
  teamId: number | null;
  teamName: string;
  logo: string | null;
  /** Team page URL, only when the registry knows the team. */
  teamHref: string | null;
  played: string;
  won: string;
  drawn: string;
  lost: string;
  goalDifference: string;
  points: string;
  /** Up to 5 results in API order; empty when the API sent no form. */
  form: StandingFormItem[];
  /** Decided by fixture team ID only. */
  side: "home" | "away" | null;
}

export interface MatchStandingGroupView {
  key: string;
  /** API group name, or null — never synthesized. */
  name: string | null;
  rows: MatchStandingRow[];
}

export interface MatchStandingsView {
  status: "available" | "unavailable";
  groups: MatchStandingGroupView[];
  /** True when the API returned more than one non-empty group. */
  multipleGroups: boolean;
  /** Canonical league standings URL, or null when none can be built safely. */
  fullStandingsHref: string | null;
}

const CANONICAL_LEAGUE_SLUG_SET = new Set<string>(CANONICAL_LEAGUE_URL_SLUGS);

export function formatStandingNumber(value: unknown): string {
  return typeof value === "number" && Number.isFinite(value) ? String(value) : "-";
}

export function parseStandingForm(form: unknown): StandingFormItem[] {
  if (typeof form !== "string" || form.trim() === "") return [];
  return Array.from(form.trim())
    .slice(0, 5)
    .map((raw) => ({
      raw,
      result: raw === "W" || raw === "D" || raw === "L" ? raw : null,
    }));
}

function teamIdOf(entry: StandingEntry): number | null {
  const id = entry.team?.id;
  return typeof id === "number" && Number.isFinite(id) ? id : null;
}

function isPositiveId(id: number | null | undefined): id is number {
  return typeof id === "number" && Number.isFinite(id) && id > 0;
}

export function buildFullStandingsHref(leagueSlug: LeagueSlug | null | undefined, locale: Locale): string | null {
  if (!leagueSlug) return null;
  const urlSlug = canonicalLeagueUrl(leagueSlug);
  return CANONICAL_LEAGUE_SLUG_SET.has(urlSlug) ? `/${locale}/league/${urlSlug}/standings` : null;
}

export function buildTeamHref(teamId: number | null, locale: Locale): string | null {
  if (teamId === null) return null;
  const slug = getTeamSlugById(teamId);
  return slug ? `/${locale}/team/${canonicalTeamUrl(slug)}` : null;
}

export function buildMatchStandingsView(
  standings: Standings | null,
  opts: {
    homeTeamId: number | null | undefined;
    awayTeamId: number | null | undefined;
    locale: Locale;
    leagueSlug: LeagueSlug | null | undefined;
  }
): MatchStandingsView {
  const { locale } = opts;
  const homeId = isPositiveId(opts.homeTeamId) ? opts.homeTeamId : null;
  // The same ID can never be both sides.
  const awayId = isPositiveId(opts.awayTeamId) && opts.awayTeamId !== homeId ? opts.awayTeamId : null;
  const fullStandingsHref = buildFullStandingsHref(opts.leagueSlug, locale);

  const sourceGroups = (standings?.groups ?? [])
    .map((group, groupIndex) => ({ group, groupIndex }))
    .filter(({ group }) => group.entries.length > 0);

  if (sourceGroups.length === 0) {
    return { status: "unavailable", groups: [], multipleGroups: false, fullStandingsHref };
  }

  const multipleGroups = sourceGroups.length > 1;
  const containsMatchTeam = (entries: StandingEntry[]) =>
    entries.some((e) => {
      const id = teamIdOf(e);
      return id !== null && (id === homeId || id === awayId);
    });
  // Multi-group: show the group(s) holding either fixture team (by ID); if
  // neither team is in any group, show every group in API order.
  const relevant = multipleGroups ? sourceGroups.filter(({ group }) => containsMatchTeam(group.entries)) : [];
  const shown = relevant.length > 0 ? relevant : sourceGroups;

  const groups = shown.map(({ group, groupIndex }) => {
    // Original positions are captured before sorting so keys stay unique and
    // stable even when a team or rank repeats.
    const positioned = group.entries.map((entry, position) => ({ entry, position, rank: entry.rank }));
    const rows = sortStandingEntriesByRank(positioned).map(({ entry, position }): MatchStandingRow => {
      const teamId = teamIdOf(entry);
      const name = locale === "ko" ? (entry.team?.nameKo ?? entry.team?.name) : entry.team?.name;
      return {
        key: `g${groupIndex}-p${position}-t${teamId ?? "x"}`,
        rank: formatStandingNumber(entry.rank),
        teamId,
        teamName: typeof name === "string" && name.trim() !== "" ? name : "-",
        logo: typeof entry.team?.logo === "string" && entry.team.logo !== "" ? entry.team.logo : null,
        teamHref: buildTeamHref(teamId, locale),
        played: formatStandingNumber(entry.played),
        won: formatStandingNumber(entry.won),
        drawn: formatStandingNumber(entry.drawn),
        lost: formatStandingNumber(entry.lost),
        goalDifference: formatGD(entry.goalDifference),
        points: formatStandingNumber(entry.points),
        form: parseStandingForm(entry.form),
        side: teamId !== null && teamId === homeId ? "home" : teamId !== null && teamId === awayId ? "away" : null,
      };
    });
    return { key: `g${groupIndex}`, name: group.name, rows };
  });

  return { status: "available", groups, multipleGroups, fullStandingsHref };
}
