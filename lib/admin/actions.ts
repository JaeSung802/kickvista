"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getServerUser } from "@/lib/auth";
import { getServerRole, canModerate, isAdmin } from "./roles";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { logSupabaseFailure } from "@/lib/supabase/errors";

// ─── Internal guards ──────────────────────────────────────────────

async function assertModerator() {
  const role = await getServerRole();
  if (!canModerate(role)) throw new Error("Unauthorized");
}

async function assertAdmin() {
  const role = await getServerRole();
  if (!isAdmin(role)) throw new Error("Unauthorized");
}

// ─── Post / comment moderation ────────────────────────────────────
// Same permission checks as before (assertModerator + RLS). Added: the update must change exactly that one row
// (checked with .select("id")), and the moderator is sent back to the list with the result in the URL
// (?result=<action>-ok | <action>-fail) so the page can say what happened. No raw database text is passed on.

type ModAction = "delete" | "hide" | "restore";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Only a list URL of this admin area may be returned to (no open redirect). */
function backTo(formData: FormData | null, fallback: string): string {
  const raw = formData?.get("back");
  return typeof raw === "string" && /^\/(ko|en)\/admin\/(posts|comments)(\?[^\s#]*)?$/.test(raw) ? raw : fallback;
}

function withResult(url: string, result: string): string {
  const u = new URL(url, "http://local");
  u.searchParams.set("result", result);
  return `${u.pathname}?${u.searchParams.toString()}`;
}

async function moderate(table: "community_posts" | "community_comments", id: string, action: ModAction, formData: FormData | null): Promise<boolean> {
  if (!UUID_RE.test(id)) return false;
  try {
    await assertModerator();
    const user = await getServerUser();
    if (!user) return false;
    const reason = ((formData?.get("reason") as string | null) ?? "").trim().slice(0, 200) || null;
    const now = new Date().toISOString();
    // Same columns as the previous per-action code; comments also carry is_deleted.
    const isComment = table === "community_comments";
    const patch: Record<string, unknown> =
      action === "delete" ? { deleted_at: now, deleted_by: user.id, delete_reason: reason, ...(isComment ? { is_deleted: true } : {}) }
      : action === "hide" ? { is_hidden: true, deleted_by: user.id, delete_reason: reason }
      : { deleted_at: null, deleted_by: null, delete_reason: null, is_hidden: false, ...(isComment ? { is_deleted: false } : {}) };
    const supabase = await createClient();
    const { data, error } = await supabase
      .from(table)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .update(patch as any)
      .eq("id", id)
      .select("id");
    if (error) { logSupabaseFailure(`admin:${table}:${action}`, error); return false; }
    if (!Array.isArray(data) || data.length !== 1) return false; // nothing (or more than one row) changed
    revalidatePath(table === "community_posts" ? "/[locale]/admin/posts" : "/[locale]/admin/comments", "page");
    revalidatePath("/[locale]/community", "page");
    return true;
  } catch {
    return false; // permission refused or request failed — reported as "fail"
  }
}

async function moderateAndReturn(table: "community_posts" | "community_comments", id: string, action: ModAction, formData: FormData | null) {
  const list = table === "community_posts" ? "posts" : "comments";
  const back = backTo(formData, `/ko/admin/${list}`);
  const ok = await moderate(table, id, action, formData);
  redirect(withResult(back, `${action}-${ok ? "ok" : "fail"}`)); // outside try: redirect() throws by design
}

/** Soft-delete a post (sets deleted_at, deleted_by, delete_reason). */
export async function deletePostAsAdmin(postId: string, formData: FormData): Promise<void> {
  await moderateAndReturn("community_posts", postId, "delete", formData);
}
/** Hide a post from public view without soft-deleting it. */
export async function hidePostAsAdmin(postId: string, formData: FormData): Promise<void> {
  await moderateAndReturn("community_posts", postId, "hide", formData);
}
/** Restore a post — clears deleted_at, is_hidden, and related fields. */
export async function restorePostAsAdmin(postId: string, formData: FormData): Promise<void> {
  await moderateAndReturn("community_posts", postId, "restore", formData);
}
/** Soft-delete a comment. */
export async function deleteCommentAsAdmin(commentId: string, formData: FormData): Promise<void> {
  await moderateAndReturn("community_comments", commentId, "delete", formData);
}
/** Hide a comment. */
export async function hideCommentAsAdmin(commentId: string, formData: FormData): Promise<void> {
  await moderateAndReturn("community_comments", commentId, "hide", formData);
}
/** Restore a comment. */
export async function restoreCommentAsAdmin(commentId: string, formData: FormData): Promise<void> {
  await moderateAndReturn("community_comments", commentId, "restore", formData);
}

// ─── User management (admin only) ────────────────────────────────
// Same admin check as before (assertAdmin) and the same columns. Added: each action checks the response (exactly one
// profile row changed / the resend request answered OK) and returns to the user list with ?result=<action>-ok|fail.

function usersBack(formData: FormData | null): string {
  const raw = formData?.get("back");
  return typeof raw === "string" && /^\/(ko|en)\/admin\/users(\?[^\s#]*)?$/.test(raw) ? raw : "/ko/admin/users";
}

async function updateProfileAsAdmin(userId: string, patch: Record<string, unknown>, where: string): Promise<boolean> {
  if (!UUID_RE.test(userId)) return false;
  try {
    await assertAdmin();
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("profiles")
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .update(patch as any)
      .eq("id", userId)
      .select("id");
    if (error) { logSupabaseFailure(where, error); return false; }
    if (!Array.isArray(data) || data.length !== 1) return false;
    revalidatePath("/[locale]/admin/users", "page");
    return true;
  } catch {
    return false;
  }
}

/** Update a user's role. Only admins can call this. */
export async function updateUserRole(userId: string, formData: FormData): Promise<void> {
  const role = formData.get("role");
  const ok = typeof role === "string" && ["user", "moderator", "admin"].includes(role)
    ? await updateProfileAsAdmin(userId, { role }, "admin:users:role")
    : false;
  redirect(withResult(usersBack(formData), `role-${ok ? "ok" : "fail"}`));
}

/** Resend the email confirmation link to an unverified user. */
export async function resendVerificationEmail(userId: string, formData: FormData): Promise<void> {
  let result = "resend-fail";
  try {
    if (UUID_RE.test(userId)) {
      await assertAdmin();
      const adminClient = createAdminClient();
      const { data, error } = await adminClient.auth.admin.getUserById(userId);
      if (error || !data?.user) {
        logSupabaseFailure("admin:users:resend:lookup", error ?? { message: "no user" });
      } else if (!data.user.email) {
        result = "resend-fail";
      } else if (data.user.email_confirmed_at) {
        result = "resend-already"; // nothing to send: the address is already confirmed
      } else {
        const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/resend`, {
          method: "POST",
          headers: { "Content-Type": "application/json", apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY! },
          body: JSON.stringify({ type: "signup", email: data.user.email }),
          signal: AbortSignal.timeout(8_000),
        });
        if (res.ok) result = "resend-ok";
        else console.warn(`[admin:users:resend] request failed status=${res.status}`);
        revalidatePath("/[locale]/admin/users", "page");
      }
    }
  } catch (err) {
    logSupabaseFailure("admin:users:resend", err);
  }
  redirect(withResult(usersBack(formData), result));
}

/** Toggle the is_banned flag on a user. Only admins can call this. */
export async function toggleUserBan(userId: string, currentlyBanned: boolean, formData: FormData): Promise<void> {
  const ok = await updateProfileAsAdmin(userId, { is_banned: !currentlyBanned }, "admin:users:ban");
  redirect(withResult(usersBack(formData), `${currentlyBanned ? "unban" : "ban"}-${ok ? "ok" : "fail"}`));
}
