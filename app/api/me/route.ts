import { NextResponse } from "next/server";
import { getServerUser, loadServerProfile, ensureProfile, type ProfileLoad } from "@/lib/auth";
import { getRank } from "@/lib/ranks";
import type { NavUser } from "@/components/layout/Navbar";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "private, no-store" };

/**
 * GET /api/me — the signed-in user's nav data ({ user: null } when signed out).
 * Moved out of app/[locale]/layout.tsx so public pages no longer read cookies and can be cached;
 * the Navbar calls this only when a Supabase auth cookie is present.
 */
export async function GET() {
  const supabaseUser = await getServerUser();
  if (!supabaseUser) return NextResponse.json({ user: null }, { headers: NO_STORE });

  // A signed-in user without a profile row (e.g. an e-mail sign-up whose confirmation link was opened in another
  // browser) gets one here instead of being shown as signed out.
  let load: ProfileLoad = await loadServerProfile(supabaseUser.id);
  if (load.status === "missing" && (await ensureProfile(supabaseUser)) === "created") {
    load = await loadServerProfile(supabaseUser.id);
  }

  let user: NavUser;
  if (load.status === "ok") {
    const profile = load.profile;
    user = {
      nickname: profile.nickname,
      points: profile.total_points,
      rankBadge: getRank(profile.total_points).badge,
      avatarUrl: profile.avatar_url ?? undefined,
      avatarBorderColor: profile.avatar_border_color ?? undefined,
      titleBadge: profile.title_badge ?? undefined,
      isAdmin: profile.role === "admin",
    };
  } else {
    // Still signed in: show the account menu (sign-out works) without points.
    const meta = supabaseUser.user_metadata?.nickname;
    user = {
      nickname: typeof meta === "string" && meta.trim() ? meta.trim() : (supabaseUser.email?.split("@")[0] ?? "—"),
      points: null,
      rankBadge: getRank(0).badge,
    };
  }
  return NextResponse.json({ user }, { headers: NO_STORE });
}
