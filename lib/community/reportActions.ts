"use server";

import { createClient } from "@/lib/supabase/server";
import { getServerUser } from "@/lib/auth";
import { getServerRole, canModerate } from "@/lib/admin/roles";
import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";

export type ReportReason =
  | "spam"
  | "harassment"
  | "misinformation"
  | "hate_speech"
  | "illegal"
  | "other";

export type ReportStatus = "open" | "reviewed" | "dismissed" | "actioned";

/** Stable error codes — never raw database messages. */
export type ReportErrorCode =
  | "unauthenticated"
  | "invalid_input"
  | "own_content"
  | "already_reported"
  | "failed";

export type CreateReportResult =
  | { success: true; error?: never }
  | { error: ReportErrorCode; success?: never };

export type UpdateReportStatusResult =
  | { success: true; error?: never }
  | { error: "forbidden" | "invalid_input" | "failed"; success?: never };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const REPORT_REASONS: readonly ReportReason[] = [
  "spam", "harassment", "misinformation", "hate_speech", "illegal", "other",
];

const REPORT_STATUSES: readonly ReportStatus[] = ["open", "reviewed", "dismissed", "actioned"];

const MAX_DETAILS_LENGTH = 500;

/** Trimmed details, null when empty, or undefined when invalid. */
function normalizeDetails(details: unknown): string | null | undefined {
  if (details === null || details === undefined) return null;
  if (typeof details !== "string") return undefined;
  const trimmed = details.trim();
  if (!trimmed) return null;
  // Count code points to match the DB's char_length() CHECK.
  return [...trimmed].length <= MAX_DETAILS_LENGTH ? trimmed : undefined;
}

// ─── createPostReport / createCommentReport ───────────────────────

// Looks the target up first so own content is refused before any INSERT;
// RLS enforces the same rules again. Hidden/deleted targets are invisible
// to the lookup and end as "failed".
async function createReport(
  target: "post" | "comment",
  targetId: string,
  reason: ReportReason,
  details: string | null
): Promise<CreateReportResult> {
  try {
    const user = await getServerUser();
    if (!user) return { error: "unauthenticated" };

    const cleanDetails = normalizeDetails(details);
    if (
      typeof targetId !== "string" ||
      !UUID_RE.test(targetId) ||
      !REPORT_REASONS.includes(reason) ||
      cleanDetails === undefined
    ) {
      return { error: "invalid_input" };
    }

    const supabase = await createClient();

    const { data: targetRow, error: lookupError } = await supabase
      .from(target === "post" ? "community_posts" : "community_comments")
      .select("author_id")
      .eq("id", targetId)
      .maybeSingle();

    if (lookupError || !targetRow) return { error: "failed" };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    if ((targetRow as any).author_id === user.id) return { error: "own_content" };

    const row =
      target === "post"
        ? { reporter_id: user.id, post_id: targetId, reason, details: cleanDetails }
        : { reporter_id: user.id, comment_id: targetId, reason, details: cleanDetails };

    const { error } = await supabase
      .from(target === "post" ? "community_post_reports" : "community_comment_reports")
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .insert(row as any);

    if (error) {
      // Unique constraint: user already reported this target
      return { error: error.code === "23505" ? "already_reported" : "failed" };
    }

    return { success: true };
  } catch (err) {
    unstable_rethrow(err);
    return { error: "failed" };
  }
}

export async function createPostReport(
  postId: string,
  reason: ReportReason,
  details: string | null
): Promise<CreateReportResult> {
  return createReport("post", postId, reason, details);
}

export async function createCommentReport(
  commentId: string,
  reason: ReportReason,
  details: string | null
): Promise<CreateReportResult> {
  return createReport("comment", commentId, reason, details);
}

// ─── updateReportStatus ───────────────────────────────────────────

export async function updateReportStatus(
  reportId: string,
  reportType: "post" | "comment",
  status: ReportStatus
): Promise<UpdateReportStatusResult> {
  try {
    const role = await getServerRole();
    if (!canModerate(role)) return { error: "forbidden" };

    const user = await getServerUser();
    if (!user) return { error: "forbidden" };

    if (
      (reportType !== "post" && reportType !== "comment") ||
      !REPORT_STATUSES.includes(status) ||
      typeof reportId !== "string" ||
      !UUID_RE.test(reportId)
    ) {
      return { error: "invalid_input" };
    }

    const table =
      reportType === "post"
        ? "community_post_reports"
        : "community_comment_reports";

    // Reopening clears the review stamp; any other status is stamped here.
    const review =
      status === "open"
        ? { reviewed_at: null, reviewed_by: null }
        : { reviewed_at: new Date().toISOString(), reviewed_by: user.id };

    const supabase = await createClient();

    const { data, error } = await supabase
      .from(table)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .update({ status, ...review } as any)
      .eq("id", reportId)
      .select("id");

    // Exactly one row must change; zero rows (missing or RLS-filtered) is a failure.
    if (error || !Array.isArray(data) || data.length !== 1) return { error: "failed" };
  } catch (err) {
    unstable_rethrow(err);
    return { error: "failed" };
  }

  revalidatePath("/[locale]/admin/reports", "page");
  return { success: true };
}
