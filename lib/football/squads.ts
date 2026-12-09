import { MOCK_SQUADS, type MockPlayer } from "./mock-data";
import { TEAM_REGISTRY } from "./teamRegistry";
import { currentFootballSeason } from "./constants";
import { getFootballProvider } from "./provider";
import { isHomeFootballDataAvailable } from "./query";

/** A squad row. Same shape the squad UI already uses; every value comes from the API except the Korean name label. */
export type SquadPlayer = MockPlayer;
export type { MockPlayer };

/**
 * Team page squad (redesign #27):
 *  - ok          — the current squad from the API (/players/squads), with season stats when they could be read
 *  - empty       — the API answered with no squad
 *  - unavailable — no real football data source (API key missing, mock not allowed)
 *  - error       — the squad request failed (network, timeout, HTTP, API error, unexpected shape)
 * The fixed MOCK_SQUADS lists are never shown as the squad. They are only used to label a player who IS in the
 * API squad with a Korean name (a translation, not data). Requests go through the configured provider
 * (FOOTBALL_API_HOST) and its strict path: no automatic retry, failures are not cached, concurrent views share one request.
 */
export type SquadResult =
  | { status: "ok"; players: SquadPlayer[]; statsComplete: boolean }
  | { status: "empty" }
  | { status: "unavailable" }
  | { status: "error" };

/** Season stats pages read at most (a 25–35 player squad is 2 pages of 20; same limit as before). */
export const SQUAD_STATS_MAX_PAGES = 3;

interface ApfSquadPlayer { id: number; name: string; age?: number; number?: number | null; position?: string }
interface ApfPlayerStats {
  player: { id: number; nationality?: string | null; height?: string | null; weight?: string | null; age?: number | null };
  statistics?: Array<{ games?: { appearences?: number | null }; goals?: { total?: number | null; assists?: number | null } }>;
}

function mapPosition(apiPos: string | undefined): "GK" | "DEF" | "MID" | "FWD" {
  const p = (apiPos ?? "").toLowerCase();
  if (p === "goalkeeper") return "GK";
  if (p === "defender")   return "DEF";
  if (p === "midfielder") return "MID";
  return "FWD";
}

/**
 * Raw /players/squads response → its player list, or null when the shape is not the documented one.
 *  - []                                  → [] (the API has no squad for this team: a normal empty answer)
 *  - [{ team, players: [] }]             → [] (normal: no players listed)
 *  - [{ team, players: [ … ] }]          → the entries with a numeric id and a name
 *  - anything else (no players array, players not objects, every entry malformed) → null = unexpected shape → error state
 */
export function squadPlayersOf(raw: unknown[]): ApfSquadPlayer[] | null {
  if (!Array.isArray(raw)) return null;
  if (raw.length === 0) return [];
  const first = raw[0];
  if (!first || typeof first !== "object") return null;
  const players = (first as { players?: unknown }).players;
  if (!Array.isArray(players)) return null;
  if (players.length === 0) return [];
  const valid = players.filter((p): p is ApfSquadPlayer =>
    !!p && typeof p === "object" && typeof (p as ApfSquadPlayer).id === "number" && typeof (p as ApfSquadPlayer).name === "string");
  return valid.length > 0 ? valid : null;
}

/** Merge the API squad with API season stats. Only the Korean name label may come from the fixed lists. */
export function mergeSquad(teamSlug: string, squad: ApfSquadPlayer[], stats: Map<number, ApfPlayerStats>): SquadPlayer[] {
  const fixed = MOCK_SQUADS[teamSlug] ?? [];
  const koById = new Map(fixed.map((p) => [p.id, p.nameKo]));
  const koByName = new Map(fixed.map((p) => [p.name.toLowerCase(), p.nameKo]));
  return squad
    .filter((p) => typeof p.number === "number" && p.number > 0)
    .map((p): SquadPlayer => {
      const s = stats.get(p.id);
      // the competition with the most appearances (not a cup) when there are several
      const st = s?.statistics?.reduce((best, cur) => ((cur.games?.appearences ?? 0) > (best.games?.appearences ?? 0) ? cur : best), s.statistics[0]);
      return {
        id: p.id,
        name: p.name,
        nameKo: koById.get(p.id) ?? koByName.get(p.name.toLowerCase()),
        position: mapPosition(p.position),
        number: p.number as number,
        nationality: s?.player.nationality ?? "",
        height: s?.player.height ?? undefined,
        weight: s?.player.weight ?? undefined,
        age: s?.player.age ?? p.age ?? undefined,
        goals: st?.goals?.total ?? undefined,
        assists: st?.goals?.assists ?? undefined,
        appearances: st?.games?.appearences ?? undefined,
        marketValue: undefined, // not in the API; the fixed lists' values are not current
      };
    })
    .sort((a, b) => {
      const order = { GK: 0, DEF: 1, MID: 2, FWD: 3 };
      return order[a.position] - order[b.position] || a.number - b.number;
    });
}

export async function getLiveSquad(teamSlug: string): Promise<SquadResult> {
  const entry = TEAM_REGISTRY[teamSlug];
  if (!entry) return { status: "empty" };
  if (!isHomeFootballDataAvailable()) return { status: "unavailable" };

  const provider = getFootballProvider();
  let squad: ApfSquadPlayer[] | null;
  try {
    squad = squadPlayersOf(await provider.fetchTeamSquad(entry.id));
  } catch (err) {
    console.error(`[squads] squad request failed for ${teamSlug}:`, err instanceof Error ? err.message : "error");
    return { status: "error" };
  }
  // An answer we cannot read is a failure (error state), not "no squad" — and never a fixed list. No extra request.
  if (squad === null) {
    console.error(`[squads] unexpected squad response shape for ${teamSlug}`);
    return { status: "error" };
  }
  if (squad.length === 0) return { status: "empty" };

  // Season stats: optional. A failed page stops the walk (no retry); the squad is shown without the missing stats.
  const stats = new Map<number, ApfPlayerStats>();
  let statsComplete = true;
  const season = currentFootballSeason();
  for (let page = 1; page <= SQUAD_STATS_MAX_PAGES; page++) {
    try {
      const r = await provider.fetchTeamPlayersPage(entry.id, season, page);
      for (const item of r.response as ApfPlayerStats[]) if (item?.player && typeof item.player.id === "number") stats.set(item.player.id, item);
      if (r.paging.current >= r.paging.total) break;
    } catch (err) {
      console.warn(`[squads] stats page ${page} failed for ${teamSlug}:`, err instanceof Error ? err.message : "error");
      statsComplete = false;
      break;
    }
  }
  const players = mergeSquad(teamSlug, squad, stats);
  return players.length > 0 ? { status: "ok", players, statsComplete } : { status: "empty" };
}
