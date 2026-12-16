import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getServerProfile } from "@/lib/auth";
import { queryMatchDetailResult } from "@/lib/football/query";

/**
 * Fan vote (no points). match_votes is closed to clients (RLS, no policies), so this route is the only way in:
 * GET  ?matchId=  → { stats, myPick }   counts are public; myPick only for the signed-in user
 * POST { matchId, pick } → sets or changes the user's pick while the match has not started
 */
const PICKS = ["HOME", "DRAW", "AWAY"] as const;
type Pick = (typeof PICKS)[number];
const noStore = { "Cache-Control": "private, no-store" };

async function voteStats(matchId: number) {
  const db = createAdminClient();
  const counts = await Promise.all(
    PICKS.map(async (p) => {
      const { count, error } = await db.from("match_votes").select("*", { count: "exact", head: true }).eq("match_id", matchId).eq("pick", p);
      // A HEAD count on a missing table returns null without an error; that is a failure, not 0 votes.
      if (error || count === null) throw error ?? new Error("match_votes count unavailable");
      return count;
    }),
  );
  const [HOME, DRAW, AWAY] = counts;
  return { HOME, DRAW, AWAY, total: HOME + DRAW + AWAY };
}

async function myPickOf(matchId: number, userId: string): Promise<Pick | null> {
  const { data, error } = await createAdminClient()
    .from("match_votes").select("pick").eq("match_id", matchId).eq("user_id", userId).maybeSingle();
  if (error) throw error;
  return (data?.pick as Pick | undefined) ?? null;
}

function parseMatchId(v: unknown): number | null {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 && n <= 2_147_483_647 ? n : null; // the column is int4
}

export async function GET(req: NextRequest) {
  const matchId = parseMatchId(req.nextUrl.searchParams.get("matchId"));
  if (!matchId) return NextResponse.json({ error: "matchId required" }, { status: 400 });
  try {
    const { data: { user } } = await (await createClient()).auth.getUser();
    const [stats, myPick] = await Promise.all([voteStats(matchId), user ? myPickOf(matchId, user.id) : null]);
    return NextResponse.json({ stats, myPick, signedIn: !!user }, { headers: noStore });
  } catch (error) {
    console.error("[match-votes GET]", error);
    return NextResponse.json({ error: "Failed to load votes" }, { status: 500, headers: noStore });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { data: { user } } = await (await createClient()).auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized", code: "login_required" }, { status: 401 });

    const body = (await req.json().catch(() => null)) as { matchId?: unknown; pick?: unknown } | null;
    const matchId = parseMatchId(body?.matchId);
    const pick = PICKS.find((p) => p === body?.pick);
    if (!matchId || !pick) return NextResponse.json({ error: "matchId and pick required" }, { status: 400 });

    const profile = await getServerProfile(user.id);
    if (!profile) return NextResponse.json({ error: "Profile missing" }, { status: 403 });
    if (profile.is_banned) return NextResponse.json({ error: "Banned", code: "banned" }, { status: 403 });

    // The match must exist and not have started: the provider's status and kick-off time, never the client's word.
    const detail = await queryMatchDetailResult(matchId);
    if (detail.status !== "ok") return NextResponse.json({ error: "Match unavailable" }, { status: 404 });
    // statusRaw first: `status` maps unknown provider codes (TBD, PST …) to "NS".
    if ((detail.match.statusRaw ?? detail.match.status) !== "NS" || new Date(detail.match.date).getTime() <= Date.now()) {
      return NextResponse.json({ error: "Voting closed", code: "closed" }, { status: 409 });
    }

    const { error } = await createAdminClient().from("match_votes").upsert(
      { match_id: matchId, user_id: user.id, pick, updated_at: new Date().toISOString() },
      { onConflict: "match_id,user_id" },
    );
    if (error) throw error;

    return NextResponse.json({ stats: await voteStats(matchId), myPick: pick }, { headers: noStore });
  } catch (error) {
    console.error("[match-votes POST]", error);
    return NextResponse.json({ error: "Failed to save vote" }, { status: 500, headers: noStore });
  }
}
