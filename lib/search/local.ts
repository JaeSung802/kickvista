/**
 * Site search over data KickVista already ships: the supported leagues (SUPPORTED_LEAGUES) and the
 * team registry (TEAM_REGISTRY, Korean + English names). No network, no database, no provider calls —
 * so a search never spends API quota and works the same when the football API or Supabase is down.
 *
 * Matching ignores case, spaces, dots, hyphens and apostrophes, and Unicode-normalises (NFKC) both sides.
 * Ranking: exact name > name starts with the query > name contains the query; ties keep registry order.
 */
import { SUPPORTED_LEAGUES } from "@/lib/football/constants";
import { TEAM_REGISTRY } from "@/lib/football/teamRegistry";

export const SEARCH_MAX_QUERY = 40;

export interface LeagueHit { kind: "league"; slug: string; name: string; country: string; flag: string; logo: string }
export interface TeamHit { kind: "team"; slug: string; name: string; leagueSlug: string; leagueName: string; teamId: number; flag: string }
export interface SearchResult { query: string; leagues: LeagueHit[]; teams: TeamHit[] }

/** Common short names people type for leagues (matched like names). */
const LEAGUE_ALIASES: Record<string, string[]> = {
  "premier-league":   ["epl", "pl", "프리미어", "프리미어리그", "프리미어 리그", "epl리그"],
  "la-liga":          ["laliga", "라리가", "프리메라리가"],
  "bundesliga":       ["분데", "분데스", "분데스리가"],
  "serie-a":          ["세리에", "세리에a", "serie a"],
  "ligue-1":          ["리그1", "리그앙", "ligue1"],
  "champions-league": ["ucl", "챔스", "챔피언스리그"],
  "europa-league":    ["uel", "유로파", "유로파리그"],
  "k-league-1":       ["k리그", "케이리그", "kleague"],
};

export function normalizeSearch(s: string): string {
  return s.normalize("NFKC").toLowerCase().replace(/[\s.\-'’_]/g, "");
}

/** 3 = exact, 2 = prefix, 1 = contains, 0 = no match (best over all given names). */
function scoreNames(q: string, names: string[]): number {
  let best = 0;
  for (const raw of names) {
    const n = normalizeSearch(raw);
    if (!n) continue;
    const s = n === q ? 3 : n.startsWith(q) ? 2 : n.includes(q) ? 1 : 0;
    if (s > best) best = s;
  }
  return best;
}

export function searchLocal(rawQuery: string, locale: "ko" | "en", limits = { leagues: 8, teams: 20 }): SearchResult {
  const query = rawQuery.trim().slice(0, SEARCH_MAX_QUERY);
  const q = normalizeSearch(query);
  if (!q) return { query, leagues: [], teams: [] };
  const isKo = locale === "ko";
  const leagueName = new Map(SUPPORTED_LEAGUES.map((l) => [l.slug, isKo ? l.nameKo : l.name] as const));

  const leagues = SUPPORTED_LEAGUES
    .map((l, i) => ({ l, i, s: scoreNames(q, [l.name, l.nameKo, l.slug, ...(LEAGUE_ALIASES[l.slug] ?? [])]) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .slice(0, limits.leagues)
    .map(({ l }): LeagueHit => ({ kind: "league", slug: l.slug, name: isKo ? l.nameKo : l.name, country: isKo ? l.countryKo : l.country, flag: l.flag, logo: l.logo }));

  const teams = Object.values(TEAM_REGISTRY)
    .map((t, i) => ({ t, i, s: scoreNames(q, [t.nameKo, t.nameEn, t.slug]) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .slice(0, limits.teams)
    .map(({ t }): TeamHit => ({ kind: "team", slug: t.slug, name: isKo ? t.nameKo : t.nameEn, leagueSlug: t.leagueSlug, leagueName: leagueName.get(t.leagueSlug) ?? t.leagueSlug, teamId: t.id, flag: t.flag }));

  return { query, leagues, teams };
}
