import { MOCK_SQUADS, type MockPlayer } from "./mock-data";
import { TEAM_REGISTRY } from "./teamRegistry";
import { CACHE_TTL } from "./cache";
import { currentFootballSeason } from "./constants";

export type { MockPlayer };

// ─── API response shapes ───────────────────────────────────────────────────────

interface ApfSquadsResponse {
  response: Array<{
    team: { id: number; name: string; logo: string };
    players: Array<{
      id: number;
      name: string;
      age: number;
      number: number;
      position: string; // "Goalkeeper" | "Defender" | "Midfielder" | "Attacker"
      photo: string;
    }>;
  }>;
}

interface ApfPlayersStatsResponse {
  response: Array<{
    player: {
      id: number;
      name: string;
      age: number;
      nationality: string;
      height: string | null;
      weight: string | null;
      photo?: string;
      injured?: boolean | null;
    };
    statistics: Array<{
      // Present on every entry — needed to tell apart this player's OTHER
      // competitions (e.g. their national team) from the requested club's
      // own competitions when summing appearances/goals/assists (Phase 4-C3).
      team: { id: number };
      games: {
        appearences: number | null; // note: API typo
        minutes: number | null;
      };
      goals: {
        total: number | null;
        assists: number | null;
      };
    }>;
  }>;
  paging: { current: number; total: number };
}

/** Sums only the non-null values; null if every value is null (never coerces an all-null set to 0, real 0s preserved via `!== null`). */
function sumOrNull(values: Array<number | null>): number | null {
  const nums = values.filter((v): v is number => v !== null);
  if (nums.length === 0) return null;
  return nums.reduce((a, b) => a + b, 0);
}

// ─── Helpers ───────────────────────────────────────────────────────────────────

function mapPosition(apiPos: string): "GK" | "DEF" | "MID" | "FWD" {
  const p = apiPos.toLowerCase();
  if (p === "goalkeeper") return "GK";
  if (p === "defender")   return "DEF";
  if (p === "midfielder") return "MID";
  return "FWD";
}

/**
 * Fetch all pages of /players?team=&season= and return a Map keyed by player ID.
 * Accumulates stats across pages (typically 2 pages for a 25-player squad).
 */
async function fetchSeasonStats(
  teamId: number,
  apiKey: string,
): Promise<Map<number, ApfPlayersStatsResponse["response"][0]>> {
  const statsMap = new Map<number, ApfPlayersStatsResponse["response"][0]>();
  const season = currentFootballSeason();

  for (let page = 1; page <= 3; page++) {
    const url = `https://v3.football.api-sports.io/players?team=${teamId}&season=${season}&page=${page}`;
    const res = await fetch(url, {
      headers: { "x-apisports-key": apiKey },
      next: { revalidate: CACHE_TTL.SQUAD, tags: [`squad:${teamId}`] },
    });

    if (!res.ok) break;

    const json: ApfPlayersStatsResponse = await res.json();
    for (const item of json.response ?? []) {
      statsMap.set(item.player.id, item);
    }

    // Stop when we've fetched all pages
    if (json.paging.current >= json.paging.total) break;
  }

  return statsMap;
}

// ─── Main export ───────────────────────────────────────────────────────────────

/**
 * Returns the squad for a team with real season statistics.
 *
 * Strategy:
 *  1. No API key → return MOCK_SQUADS immediately (full stats available).
 *  2. With API key:
 *     a. Fetch /players/squads  → current squad membership + jersey numbers + photo
 *     b. Fetch /players?team=&season= (all pages) → goals, assists, appearances,
 *        nationality, height, weight, photo (secondary, if the squads photo is absent)
 *     c. Merge: squad list × season stats × mock data (for nameKo, marketValue)
 *  3. Any fetch failure → fall back to MOCK_SQUADS.
 */
export async function getLiveSquad(teamSlug: string): Promise<MockPlayer[]> {
  const entry = TEAM_REGISTRY[teamSlug];
  if (!entry) return [];

  const mockFallback = MOCK_SQUADS[teamSlug] ?? [];
  const apiKey = process.env.API_FOOTBALL_KEY;

  // Skip real API in mock mode or when no key is configured
  if (!apiKey || process.env.FOOTBALL_MOCK_MODE === "true") return mockFallback;

  try {
    // ── 1. Squad list (membership + jersey numbers) ──────────────────────────
    const squadRes = await fetch(
      `https://v3.football.api-sports.io/players/squads?team=${entry.id}`,
      {
        headers: { "x-apisports-key": apiKey },
        next: { revalidate: CACHE_TTL.SQUAD, tags: [`squad:${entry.id}`] },
      },
    );

    if (!squadRes.ok) {
      console.warn(`[squads] HTTP ${squadRes.status} for team ${entry.id} — using mock`);
      return mockFallback;
    }

    const squadJson: ApfSquadsResponse = await squadRes.json();
    const apiPlayers = squadJson.response?.[0]?.players ?? [];

    if (apiPlayers.length === 0) return mockFallback;

    // ── 2. Season statistics (goals, assists, appearances) ───────────────────
    const statsMap = await fetchSeasonStats(entry.id, apiKey);

    // ── 3. Mock lookup (Korean name, market value — not in API) ─────────────
    const mockById   = new Map(mockFallback.map((p) => [p.id, p]));
    // Name-based fallback: normalise to lowercase for fuzzy match
    const mockByName = new Map(mockFallback.map((p) => [p.name.toLowerCase(), p]));

    // ── 4. Merge ─────────────────────────────────────────────────────────────
    return apiPlayers
      .filter((p) => p.number > 0)
      .map((p): MockPlayer => {
        // Try ID first, then name (API sometimes uses different numeric IDs)
        const mock  = mockById.get(p.id) ?? mockByName.get(p.name.toLowerCase());
        const stats = statsMap.get(p.id);

        // Only this REQUESTED team's own competition entries — a player's
        // /players?team=&season= record can also carry entries for other
        // competitions (e.g. their national team), which must never be
        // summed into or mistaken for this club's appearances/goals/assists
        // (Phase 4-C3). If a player has multiple competitions for the SAME
        // club (league + cup + continental), all of them are summed.
        const teamStats = stats?.statistics?.filter((s) => s.team.id === entry.id) ?? [];

        // Three explicit states — never inferred from goals/assists being
        // falsy: "unavailable" means no stats record exists for THIS team
        // this season (either the player has no stats entry at all, or none
        // of their statistics entries belong to this team); "zero-appearances"
        // means a real stats record exists and appearances is confirmed 0;
        // "available" means a real, positive appearance count exists.
        let seasonStatsStatus: NonNullable<MockPlayer["seasonStatsStatus"]>;
        let appearances: number | null = null;
        let goals: number | null = null;
        let assists: number | null = null;

        if (!stats || teamStats.length === 0) {
          seasonStatsStatus = "unavailable";
        } else {
          appearances = sumOrNull(teamStats.map((s) => s.games.appearences));
          goals       = sumOrNull(teamStats.map((s) => s.goals.total));
          assists     = sumOrNull(teamStats.map((s) => s.goals.assists));
          seasonStatsStatus = appearances === null ? "unavailable" : appearances === 0 ? "zero-appearances" : "available";
        }

        // Photo priority: /players/squads (primary) -> /players?team=&season= (secondary)
        // -> null. Never synthesized from the ID — a numeric ID existing is
        // not evidence that a real photo exists at that URL.
        const squadPhoto  = typeof p.photo === "string" && p.photo.trim().length > 0 ? p.photo : null;
        const statsPhoto  = typeof stats?.player.photo === "string" && stats.player.photo.trim().length > 0 ? stats.player.photo : null;
        const photo       = squadPhoto ?? statsPhoto;

        return {
          id:          p.id,
          name:        p.name,
          nameKo:      mock?.nameKo,
          position:    mapPosition(p.position),
          number:      p.number,
          // Prefer live API data; fall back to mock
          nationality: stats?.player.nationality ?? mock?.nationality ?? "",
          height:      stats?.player.height     ?? mock?.height,
          weight:      stats?.player.weight     ?? mock?.weight,
          age:         stats?.player.age        ?? p.age ?? mock?.age,
          // Season stats are genuine current-season performance data: never
          // silently backfilled from a static mock number when unavailable —
          // that would misrepresent stale demo data as real. Mock is only
          // used for fields the API categorically never provides (below).
          goals,
          assists,
          appearances,
          seasonStatsStatus,
          // Tri-state, preserved as-is: true/false are real API values;
          // undefined→null means "no stats record for this team" (unknown),
          // never guessed from age/photo/squad membership.
          injured: stats ? (stats.player.injured ?? null) : null,
          // Not available from API — use mock value
          marketValue: mock?.marketValue,
          photo,
        };
      })
      .sort((a, b) => {
        const order = { GK: 0, DEF: 1, MID: 2, FWD: 3 };
        return order[a.position] - order[b.position] || a.number - b.number;
      });
  } catch (err) {
    console.error(`[squads] Fetch failed for ${teamSlug}:`, err);
    return mockFallback;
  }
}

/** Synchronous fallback — used where async is not possible */
export function getSquad(teamSlug: string): MockPlayer[] {
  return MOCK_SQUADS[teamSlug] ?? [];
}
