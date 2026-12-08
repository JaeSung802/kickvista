import { currentFootballSeason } from "@/lib/football/constants";
import { getFootballProvider } from "@/lib/football/provider";
import { isHomeFootballDataAvailable } from "@/lib/football/query";

/**
 * GET /api/player-stats?id={playerId}&season={year}
 *
 * Season stats for the squad's player modal, through the configured football provider (FOOTBALL_API_HOST,
 * strict path: no automatic retry, a failure is not cached and the URL is not asked again for 30 s+).
 * Returns the first response entry (player + statistics array), or null — the modal then keeps what it has.
 * The API key stays server-side; no upstream detail is passed to the client.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const id     = searchParams.get("id") ?? "";
  const season = searchParams.get("season") ?? String(currentFootballSeason());

  if (!/^\d{1,10}$/.test(id) || !/^\d{4}$/.test(season)) {
    return Response.json({ error: "Invalid player id or season" }, { status: 400 });
  }
  if (!isHomeFootballDataAvailable()) return Response.json(null); // no real data source

  try {
    return Response.json(await getFootballProvider().fetchPlayerSeason(Number(id), Number(season)));
  } catch (err) {
    console.error("[player-stats] request failed:", err instanceof Error ? err.message : "error");
    return Response.json(null);
  }
}
