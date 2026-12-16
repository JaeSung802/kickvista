"use server";

import { getServerUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

/** What the member must type to confirm (KO / EN). Same words as components/settings/DeleteAccount.tsx. */
const DELETE_CONFIRM_WORDS = ["탈퇴", "DELETE"];

export type DeleteAccountError = "confirm" | "unauthenticated" | "admin" | "unavailable" | "failed";
export type DeleteAccountResult = { ok: true; error?: never } | { error: DeleteAccountError; ok?: never };

/**
 * Deletes the signed-in member's account. The user id comes from the session cookie, never from the caller.
 * Deleting the auth user cascades to the profile and everything it owns, except community posts and comments,
 * which keep their text with an empty author (supabase/account-delete-keep-posts.sql).
 */
export async function deleteMyAccount(confirmation: string): Promise<DeleteAccountResult> {
  if (!DELETE_CONFIRM_WORDS.includes(confirmation.trim())) return { error: "confirm" };

  const user = await getServerUser();
  if (!user) return { error: "unauthenticated" };

  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return { error: "unavailable" };
  }

  const { data: profile, error: profileError } = await admin.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profileError) return { error: "failed" };
  // The site must keep an admin; an admin account is removed by hand.
  if (profile?.role === "admin") return { error: "admin" };

  // Without the SET NULL foreign keys this delete would also delete every post and comment the member wrote.
  const { data: ready, error: readyError } = await admin.rpc("kv_account_delete_ready");
  if (readyError || ready !== true) return { error: "unavailable" };

  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) {
    console.error("[account] delete failed:", error.message);
    return { error: "failed" };
  }

  // The account is gone; drop this browser's session cookies without calling the auth server.
  try {
    await (await createClient()).auth.signOut({ scope: "local" });
  } catch {
    /* cookies are also cleared by the client after success */
  }
  return { ok: true };
}
