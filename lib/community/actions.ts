"use server";

import { logSupabaseFailure, readFailure } from "@/lib/supabase/errors";
import { createClient, createPublicClient } from "@/lib/supabase/server";
import { getServerUser } from "@/lib/auth";
import { revalidatePath } from "next/cache";
import { getServerRole, isAdmin, canModerate } from "@/lib/admin/roles";
import { USER_POST_CATEGORIES, type PostCategory } from "./types";
import type { AvatarLook } from "@/lib/cosmetics";
import { collectedPoints } from "@/lib/ranks";
import { teamTag, type TeamTagData } from "@/lib/football/teamTag";

// ─── Shared row types for query results ───────────────────────────

interface AuthorJoin {
  id: string;
  nickname: string;
  total_points: number;
  avatar_border_color?: string | null;
  title_badge?: string | null;
  name_style?: string | null;
  profile_card?: string | null;
  avatar?: AvatarLook | null;
  points_spent?: number | null;
  favorite_team?: string | null;
  role?: string | null;
}

/** The author columns every community read asks for (LOOK_COLUMNS: what the point shop sells, and the points spent there, which still count for the rank; shop-cosmetics.sql). */
const LOOK_COLUMNS = "avatar_border_color, title_badge, name_style, profile_card, avatar, points_spent, favorite_team, role";
const AUTHOR_SELECT = `author:profiles!author_id(id, nickname, total_points, ${LOOK_COLUMNS})`;

function extractAuthor(raw: AuthorJoin | AuthorJoin[] | null): AuthorJoin {
  const a = Array.isArray(raw) ? raw[0] : raw;
  return a ?? { id: "", nickname: "", total_points: 0 }; // no author: account deleted (authorLabel)
}

// ─── listPosts ────────────────────────────────────────────────────

export interface ListPostsParams {
  category?: PostCategory | null;
  sort?: "hot" | "latest" | "trending";
  page?: number;
  limit?: number;
  excludeId?: string;
  excludeNotice?: boolean;
  /** "only" = pinned posts only; omitted = pinned and regular posts (unchanged behaviour). */
  pinned?: "only";
  /** Post ids to leave out (e.g. the pinned posts already shown above the list). */
  excludeIds?: string[];
}

export interface PostListItem {
  id: string;
  category: PostCategory;
  title: string;
  preview: string;
  tags: string[];
  authorId: string;
  authorName: string;
  authorPoints: number;
  authorBorder: string | null;
  authorTitle: string | null;
  authorNameStyle: string | null;
  authorAvatar: AvatarLook | null;
  authorTeam: TeamTagData | null;
  likeCount: number;
  commentCount: number;
  viewCount: number;
  isPinned: boolean;
  isHot: boolean;
  createdAt: string;
  imageUrl: string | null;
  teamSlug: string | null;
  leagueSlug: string | null;
}

export interface ListPostsResult {
  posts: PostListItem[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
  /** true when the query failed (posts is then empty, not "no posts") */
  failed?: boolean;
}

export async function listPosts({
  category,
  sort = "hot",
  page = 1,
  limit = 20,
  excludeId,
  excludeNotice = false,
  pinned,
  excludeIds,
}: ListPostsParams = {}): Promise<ListPostsResult> {
  // Public read (visibility filtered below), cookie-free so team/league pages can be cached.
  const supabase = createPublicClient();
  const offset = (page - 1) * limit;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let query: any = supabase
    .from("community_posts")
    .select(
      `id, category, title, content, tags, image_url,
       view_count, like_count, comment_count, is_pinned, is_hot, created_at,
       ${AUTHOR_SELECT}`,
      { count: "exact" }
    );

  // RLS 우회 보조 필터 — admin.sql의 visible-read 정책이 적용 안 될 경우 대비
  query = query.eq("is_hidden", false).is("deleted_at", null);

  if (category)                  query = query.eq("category", category);
  else if (excludeNotice)        query = query.neq("category", "notice");
  if (excludeId)                 query = query.neq("id", excludeId);
  if (pinned === "only")         query = query.eq("is_pinned", true);
  if (excludeIds?.length)        query = query.not("id", "in", `(${excludeIds.join(",")})`);
  // team_slug / league_slug 컬럼 없음 — 필터 제거

  switch (sort) {
    case "latest":
      query = query.order("created_at", { ascending: false });
      break;
    case "trending":
      query = query.order("view_count", { ascending: false })
                   .order("like_count", { ascending: false });
      break;
    default: // hot
      query = query.order("like_count", { ascending: false })
                   .order("created_at", { ascending: false });
  }

  // Pinned posts: id as a tie-breaker so posts with the same created_at are always
  // picked and ordered the same way (the list leaves out exactly the ones shown).
  if (pinned === "only") query = query.order("id", { ascending: false });

  query = query.range(offset, offset + limit - 1);

  const { data, count, error } = await query;

  if (error || !data) {
    // Bounded log (kind + short code, no host / raw message); the page shows its own "could not load" state.
    logSupabaseFailure("listPosts", error ?? { message: "no data" });
    return { posts: [], total: 0, page, pageSize: limit, hasMore: false, failed: true };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const posts: PostListItem[] = (data as any[]).map((row) => {
    const author = extractAuthor(row.author);
    return {
      id:           row.id,
      category:     row.category as PostCategory,
      title:        row.title,
      preview:      (row.content as string).slice(0, 200).replace(/\n+/g, " "),
      tags:         (row.tags as string[]) ?? [],
      authorId:     author.id,
      authorName:   author.nickname,
      authorPoints: collectedPoints(author),
      authorBorder: author.avatar_border_color ?? null,
      authorTitle:  author.title_badge ?? null,
      authorNameStyle: author.name_style ?? null,
      authorAvatar: author.avatar ?? null,
      authorTeam: teamTag(author.favorite_team),
      likeCount:    row.like_count    ?? 0,
      commentCount: row.comment_count ?? 0,
      viewCount:    row.view_count    ?? 0,
      isPinned:     row.is_pinned     ?? false,
      isHot:        row.is_hot        ?? false,
      createdAt:    row.created_at,
      imageUrl:     row.image_url     ?? null,
      teamSlug:     row.team_slug     ?? null,
      leagueSlug:   row.league_slug   ?? null,
    };
  });

  return {
    posts,
    total:    count ?? 0,
    page,
    pageSize: limit,
    hasMore:  (count ?? 0) > offset + limit,
  };
}

// ─── listNotices ──────────────────────────────────────────────────
// Fetches notice-category posts ordered by pinned-first, then newest.
// No auth required — SELECT is open to all via public read RLS policy.

export interface NoticeItem {
  id: string;
  title: string;
  createdAt: string;
  isPinned: boolean;
  viewCount: number;
  likeCount: number;
}

/**
 * Notices, pinned first. A failed read THROWS (bounded log, no raw text) — callers show "could not load" for their
 * area; it is never returned as [] (= "no notices"). An empty board returns [].
 */
export async function listNotices(limit = 50): Promise<NoticeItem[]> {
  // Public read, cookie-free so the home page (notice widget) can be cached.
  const supabase = createPublicClient();

  // Use ilike for case-insensitive match in case of capitalisation drift
  const { data, error } = await supabase
    .from("community_posts")
    .select("id, title, created_at, is_pinned, view_count, like_count")
    .ilike("category", "notice")
    .order("is_pinned", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error || !Array.isArray(data)) {
    throw readFailure("listNotices", error ?? { message: "no data" });
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (data as any[]).map((row) => ({
    id:        row.id as string,
    title:     row.title as string,
    createdAt: row.created_at as string,
    isPinned:  (row.is_pinned as boolean) ?? false,
    viewCount: (row.view_count as number) ?? 0,
    likeCount: (row.like_count as number) ?? 0,
  }));
}

// ─── getPost ──────────────────────────────────────────────────────

export interface PostDetail {
  id: string;
  category: PostCategory;
  title: string;
  content: string;
  tags: string[];
  authorId: string;
  authorName: string;
  authorPoints: number;
  authorBorder: string | null;
  authorTitle: string | null;
  authorNameStyle: string | null;
  authorAvatar: AvatarLook | null;
  authorTeam: TeamTagData | null;
  authorCard: string | null;
  /** Site admin: shown as "운영자" instead of a points rank. */
  authorStaff: boolean;
  likeCount: number;
  commentCount: number;
  viewCount: number;
  isPinned: boolean;
  isHot: boolean;
  createdAt: string;
  isLikedByUser: boolean;
  imageUrl: string | null;
  /** Soft-deleted or hidden (only moderators can still open it). */
  isRemoved: boolean;
}

export async function getPost(id: string): Promise<PostDetail | null> {
  const supabase = await createClient();
  const user     = await getServerUser();

  const { data, error } = await supabase
    .from("community_posts")
    .select(
      `id, category, title, content, tags, image_url,
       view_count, like_count, comment_count, is_pinned, is_hot, created_at,
       deleted_at, is_hidden,
       ${AUTHOR_SELECT}`
    )
    .eq("id", id)
    .single();

  // "No such post" (PGRST116 from .single()) → null → 404. Any other failure (network, timeout, database) must not
  // look like a missing post: log a bounded line and throw, so the community error boundary says "temporarily unavailable".
  if (error && error.code !== "PGRST116") {
    throw readFailure("getPost", error);
  }
  if (error || !data) return null;

  let isLikedByUser = false;
  if (user) {
    const { data: likeRow } = await supabase
      .from("community_post_likes")
      .select("post_id")
      .eq("post_id", id)
      .eq("user_id", user.id)
      .maybeSingle();
    isLikedByUser = !!likeRow;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const row    = data as any;
  const author = extractAuthor(row.author);

  return {
    id:           row.id,
    category:     row.category as PostCategory,
    title:        row.title,
    content:      row.content,
    tags:         row.tags ?? [],
    authorId:     author.id,
    authorName:   author.nickname,
    authorPoints: collectedPoints(author),
    authorBorder: author.avatar_border_color ?? null,
    authorTitle:  author.title_badge ?? null,
    authorNameStyle: author.name_style ?? null,
    authorAvatar: author.avatar ?? null,
      authorTeam: teamTag(author.favorite_team),
    authorCard:   author.profile_card ?? null,
    authorStaff:  author.role === "admin",
    likeCount:    row.like_count    ?? 0,
    commentCount: row.comment_count ?? 0,
    viewCount:    row.view_count    ?? 0,
    isPinned:     row.is_pinned     ?? false,
    isHot:        row.is_hot        ?? false,
    createdAt:    row.created_at,
    isLikedByUser,
    imageUrl:     row.image_url     ?? null,
    isRemoved:    !!row.deleted_at || !!row.is_hidden,
  };
}

// ─── recordPostView ───────────────────────────────────────────────

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Counts one view through increment_post_view() (atomic +1; hidden, deleted
 * or missing posts are a no-op). Called once per mount by PostViewTracker,
 * never while rendering, so metadata, re-renders and revalidation after a
 * comment do not count again. Best-effort: errors are ignored.
 */
export async function recordPostView(postId: string): Promise<void> {
  if (typeof postId !== "string" || !UUID_RE.test(postId)) return;
  try {
    const supabase = await createClient();
    await supabase.rpc("increment_post_view", { p_post_id: postId });
  } catch {
    // ignore — the view count is best-effort
  }
}

// ─── createPost ───────────────────────────────────────────────────

export interface CreatePostInput {
  category: PostCategory;
  title: string;
  content: string;
  tags: string[];
  teamSlug?: string | null;
  leagueSlug?: string | null;
}

export type CreatePostResult =
  | { id: string; error?: never }
  | { error: string; id?: never };

export async function createPost(input: CreatePostInput): Promise<CreatePostResult> {
  const user = await getServerUser();
  if (!user) return { error: "unauthenticated" };

  if (input.category === "notice") {
    const role = await getServerRole();
    if (!isAdmin(role)) return { error: "unauthorized" };
  }

  const supabase = await createClient();

  const { data, error } = await supabase
    .from("community_posts")
    .insert({
      author_id:   user.id,
      category:    input.category,
      title:       input.title.trim(),
      content:     input.content.trim(),
      tags:        input.tags.filter(Boolean),
      team_slug:   input.teamSlug   ?? null,
      league_slug: input.leagueSlug ?? null,
    })
    .select("id")
    .single();

  if (error || !data) return { error: error?.message ?? "insert failed" };

  revalidatePath("/[locale]/community", "page");
  revalidatePath("/[locale]/notice", "page"); // cached (ISR) notice list
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { id: (data as any).id };
}

// ─── Author edit / delete ─────────────────────────────────────────
// Only the author may edit or delete their own post; notices also need
// the admin role (same rule as createPost and the notice RLS policies).
// RLS enforces the same on the database side.

export type OwnPostError = "unauthenticated" | "forbidden" | "not_found" | "invalid" | "unavailable" | "failed";

export interface EditablePost {
  id: string;
  category: PostCategory;
  title: string;
  content: string;
  tags: string[];
}

interface OwnPostRow {
  id: string;
  author_id: string;
  category: PostCategory;
  title: string;
  content: string;
  tags: string[] | null;
  deleted_at: string | null;
  is_hidden: boolean | null;
}

/** Loads a post the signed-in user may edit (no view-count side effect). */
async function loadOwnPost(
  postId: string
): Promise<{ row: OwnPostRow; userId: string; error?: never } | { error: OwnPostError; row?: never; userId?: never }> {
  const user = await getServerUser();
  if (!user) return { error: "unauthenticated" };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("community_posts")
    .select("id, author_id, category, title, content, tags, deleted_at, is_hidden")
    .eq("id", postId)
    .maybeSingle();
  if (error) return { error: "failed" };
  const row = data as OwnPostRow | null;
  if (!row || row.deleted_at || row.is_hidden) return { error: "not_found" };
  if (row.author_id !== user.id) return { error: "forbidden" };
  if (row.category === "notice" && !isAdmin(await getServerRole())) return { error: "forbidden" };
  return { row, userId: user.id };
}

export async function getEditablePost(
  postId: string
): Promise<{ post: EditablePost; error?: never } | { error: OwnPostError; post?: never }> {
  const r = await loadOwnPost(postId);
  if (r.error) return { error: r.error };
  const { row } = r;
  return {
    post: { id: row.id, category: row.category, title: row.title, content: row.content, tags: row.tags ?? [] },
  };
}

export interface UpdatePostInput {
  category: PostCategory;
  title: string;
  content: string;
  tags: string[];
}

export type OwnPostResult = { ok: true; error?: never } | { error: OwnPostError; ok?: never };

function revalidateCommunity(postId: string) {
  revalidatePath("/[locale]/community", "layout");
  revalidatePath(`/[locale]/community/post/${postId}`, "page");
  revalidatePath("/[locale]/notice", "page"); // cached (ISR) notice list
}

/** Edits title, content, category and tags of the caller's own post. Nothing else is written. */
export async function updatePost(postId: string, input: UpdatePostInput): Promise<OwnPostResult> {
  const r = await loadOwnPost(postId);
  if (r.error) return { error: r.error };
  const { row, userId } = r;

  const title   = typeof input.title === "string" ? input.title.trim() : "";
  const content = typeof input.content === "string" ? input.content.trim() : "";
  const tags    = Array.isArray(input.tags)
    ? [...new Set(input.tags.filter((t): t is string => typeof t === "string").map((t) => t.trim()).filter(Boolean))]
    : [];
  if (title.length < 5 || title.length > 120 || content.length < 20) return { error: "invalid" };

  // Allowed: the user categories, the post's current one, and 'notice' for admins.
  const category = input.category;
  const isAdminUser = category === "notice" || row.category === "notice" ? isAdmin(await getServerRole()) : false;
  const allowed =
    USER_POST_CATEGORIES.includes(category) || category === row.category || (category === "notice" && isAdminUser);
  if (!allowed) return { error: category === "notice" ? "forbidden" : "invalid" };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("community_posts")
    .update({ title, content, category, tags })
    .eq("id", postId)
    .eq("author_id", userId)
    .select("id");
  if (error) return { error: error.code === "42501" ? "forbidden" : "failed" };
  if (!data || data.length === 0) return { error: "forbidden" };

  revalidateCommunity(postId);
  return { ok: true };
}

/**
 * Soft-deletes the caller's own post (deleted_at / deleted_by, like the admin
 * delete). Regular authors go through kv_soft_delete_own_post(), because the
 * read policy hides deleted rows and blocks a direct update; moderators can
 * still use the direct update when that function is not installed.
 */
export async function deletePost(postId: string): Promise<OwnPostResult> {
  const r = await loadOwnPost(postId);
  if (r.error) return { error: r.error };
  const { userId } = r;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("kv_soft_delete_own_post", { p_post_id: postId });
  if (!error) {
    if (data === "deleted" || data === "already_deleted") {
      revalidateCommunity(postId);
      return { ok: true };
    }
    return { error: data === "forbidden" ? "forbidden" : "not_found" };
  }

  const missing = error.code === "PGRST202" || error.code === "42883";
  if (!missing) return { error: "failed" };
  if (!canModerate(await getServerRole())) return { error: "unavailable" };

  const { data: rows, error: updError } = await supabase
    .from("community_posts")
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .update({ deleted_at: new Date().toISOString(), deleted_by: userId, delete_reason: null } as any)
    .eq("id", postId)
    .eq("author_id", userId)
    .select("id");
  if (updError) return { error: "failed" };
  if (!rows || rows.length === 0) return { error: "forbidden" };

  revalidateCommunity(postId);
  return { ok: true };
}

// ─── listComments ─────────────────────────────────────────────────

export interface CommentAuthorData {
  id: string;
  nickname: string;
  points: number;
  border: string | null;
  title: string | null;
  nameStyle: string | null;
  avatar: AvatarLook | null;
  team: TeamTagData | null;
  staff: boolean;
}

/** "deleted" (by its author or a moderator) or "hidden" (by a moderator): shown as a placeholder, no text. */
export type CommentRemoved = "deleted" | "hidden" | null;

export interface ReplyData {
  id: string;
  author: CommentAuthorData;
  content: string;
  likeCount: number;
  createdAt: string;
  removed?: CommentRemoved;
}

export interface CommentData {
  id: string;
  author: CommentAuthorData;
  content: string;
  likeCount: number;
  createdAt: string;
  replies: ReplyData[];
  removed?: CommentRemoved;
}

function buildCommentAuthor(rawAuthor: AuthorJoin | AuthorJoin[] | null): CommentAuthorData {
  const a = extractAuthor(rawAuthor);
  return { id: a.id, nickname: a.nickname, points: collectedPoints(a), border: a.avatar_border_color ?? null, title: a.title_badge ?? null, nameStyle: a.name_style ?? null, avatar: a.avatar ?? null, team: teamTag(a.favorite_team), staff: a.role === "admin" };
}

interface ThreadRow {
  id: string;
  parent_id: string | null;
  removed: CommentRemoved;
  content: string | null;
  like_count: number | null;
  created_at: string;
  author_id: string | null;
  author_nickname: string | null;
  author_points: number | null;
}

const REMOVED_AUTHOR: CommentAuthorData = { id: "", nickname: "", points: 0, border: null, title: null, nameStyle: null, avatar: null, team: null, staff: false };

type AuthorLook = Pick<AuthorJoin, "avatar_border_color" | "title_badge" | "name_style" | "avatar" | "points_spent" | "favorite_team" | "role">;

function threadToComments(rows: ThreadRow[], looks: Map<string, AuthorLook>): CommentData[] {
  const toItem = (r: ThreadRow) => ({
    id:        r.id,
    author:    r.removed ? REMOVED_AUTHOR
               : buildCommentAuthor({ id: r.author_id ?? "", nickname: r.author_nickname ?? "", total_points: r.author_points ?? 0, ...looks.get(r.author_id ?? "") }),
    content:   r.removed ? "" : r.content ?? "",
    likeCount: r.removed ? 0 : r.like_count ?? 0,
    createdAt: r.created_at,
    removed:   r.removed ?? null,
  });
  return rows
    .filter((r) => !r.parent_id)
    .map((c) => ({ ...toItem(c), replies: rows.filter((r) => r.parent_id === c.id).map(toItem) }));
}

/**
 * The comment thread of a post. Uses kv_list_post_comments(): deleted and
 * hidden comments stay in place as placeholders (no text or author), so
 * replies keep their parent and the list matches comment_count. Falls back
 * to the old direct read while that function is not installed.
 */
/** `strict`: throw on a read failure so the page can say "comments could not be loaded" instead of showing none. */
export async function listComments(postId: string, opts?: { strict?: boolean }): Promise<CommentData[]> {
  const supabase = await createClient();

  const { data: thread, error: threadError } = await supabase.rpc("kv_list_post_comments", { p_post_id: postId });
  if (!threadError) {
    const rows = (thread ?? []) as ThreadRow[];
    // The function returns id, nickname and points only; the looks are read separately, and a failed read just leaves them out.
    const ids = [...new Set(rows.flatMap((r) => (r.author_id && !r.removed ? [r.author_id] : [])))];
    const { data: looks } = ids.length
      ? await supabase.from("profiles").select("id, avatar_border_color, title_badge, name_style, avatar, points_spent, favorite_team, role").in("id", ids)
      : { data: [] };
    return threadToComments(rows, new Map((looks ?? []).map(({ id, ...look }) => [id as string, look])));
  }
  if (threadError.code !== "PGRST202" && threadError.code !== "42883") {
    if (opts?.strict) throw readFailure("listComments", threadError);
    logSupabaseFailure("listComments", threadError);
    return [];
  }

  const { data, error } = await supabase
    .from("community_comments")
    .select(
      `id, post_id, parent_id, content, like_count, is_deleted, created_at,
       ${AUTHOR_SELECT}`
    )
    .eq("post_id", postId)
    .eq("is_deleted", false)
    .order("created_at", { ascending: true });

  if (error || !data) {
    if (opts?.strict) throw readFailure("listComments", error ?? { message: "no data" });
    logSupabaseFailure("listComments", error ?? { message: "no data" });
    return [];
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows = data as any[];

  const topLevel = rows.filter((r) => !r.parent_id);
  const replies  = rows.filter((r) => !!r.parent_id);

  return topLevel.map((c) => ({
    id:        c.id,
    author:    buildCommentAuthor(c.author),
    content:   c.content,
    likeCount: c.like_count ?? 0,
    createdAt: c.created_at,
    removed:   null,
    replies:   replies
      .filter((r) => r.parent_id === c.id)
      .map((r) => ({
        id:        r.id,
        author:    buildCommentAuthor(r.author),
        content:   r.content,
        likeCount: r.like_count ?? 0,
        createdAt: r.created_at,
        removed:   null,
      })),
  }));
}

// ─── deleteComment ────────────────────────────────────────────────

export type DeleteCommentError = "unauthenticated" | "not_found" | "unavailable" | "failed";
export type DeleteCommentResult = { ok: true; error?: never } | { error: DeleteCommentError; ok?: never };

const COMMENT_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Soft-deletes the caller's own comment or reply through
 * kv_soft_delete_own_comment(): the database checks the author with
 * auth.uid(); only the comment id is sent. comment_count does not change.
 */
export async function deleteComment(postId: string, commentId: string): Promise<DeleteCommentResult> {
  if (typeof commentId !== "string" || !COMMENT_ID_RE.test(commentId)) return { error: "not_found" };
  const user = await getServerUser();
  if (!user) return { error: "unauthenticated" };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("kv_soft_delete_own_comment", { p_comment_id: commentId });
  if (error) {
    if (error.code === "PGRST202" || error.code === "42883") return { error: "unavailable" };
    if (error.code === "28000") return { error: "unauthenticated" };
    return { error: "failed" };
  }
  if (data === "deleted" || data === "already_deleted") {
    if (typeof postId === "string" && COMMENT_ID_RE.test(postId)) {
      revalidatePath(`/[locale]/community/post/${postId}`, "page");
    }
    return { ok: true };
  }
  return { error: "not_found" };
}

// ─── createComment ────────────────────────────────────────────────

export type CreateCommentResult =
  | { comment: CommentData; error?: never }
  | { error: string; comment?: never };

export async function createComment(
  postId: string,
  content: string
): Promise<CreateCommentResult> {
  const user = await getServerUser();
  if (!user) return { error: "unauthenticated" };

  const supabase = await createClient();

  const { data, error } = await supabase
    .from("community_comments")
    .insert({ post_id: postId, author_id: user.id, content: content.trim() })
    .select(
      `id, content, like_count, created_at,
       ${AUTHOR_SELECT}`
    )
    .single();

  if (error || !data) return { error: error?.message ?? "insert failed" };

  revalidatePath(`/[locale]/community/post/${postId}`, "page");

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const row = data as any;
  return {
    comment: {
      id:        row.id,
      author:    buildCommentAuthor(row.author),
      content:   row.content,
      likeCount: 0,
      createdAt: row.created_at,
      replies:   [],
      removed:   null,
    },
  };
}

// ─── createReply ──────────────────────────────────────────────────

export type CreateReplyResult =
  | { reply: ReplyData; error?: never }
  | { error: string; reply?: never };

export async function createReply(
  postId: string,
  parentId: string,
  content: string
): Promise<CreateReplyResult> {
  const user = await getServerUser();
  if (!user) return { error: "unauthenticated" };

  const supabase = await createClient();

  const { data, error } = await supabase
    .from("community_comments")
    .insert({ post_id: postId, parent_id: parentId, author_id: user.id, content: content.trim() })
    .select(
      `id, content, like_count, created_at,
       ${AUTHOR_SELECT}`
    )
    .single();

  if (error || !data) return { error: error?.message ?? "insert failed" };

  revalidatePath(`/[locale]/community/post/${postId}`, "page");

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const row = data as any;
  return {
    reply: {
      id:        row.id,
      author:    buildCommentAuthor(row.author),
      content:   row.content,
      likeCount: 0,
      createdAt: row.created_at,
      removed:   null,
    },
  };
}

// ─── togglePostLike ───────────────────────────────────────────────

export type ToggleLikeResult =
  /** count null = the like was saved but the new total could not be read (the button keeps its own count) */
  | { liked: boolean; count: number | null; error?: never }
  | { error: string; liked?: never; count?: never };

export async function togglePostLike(postId: string): Promise<ToggleLikeResult> {
  const user = await getServerUser();
  if (!user) return { error: "unauthenticated" };

  const supabase = await createClient();

  // p7: a failed read used to count as "not liked yet" (→ insert → an un-like became a like); now it is a failure.
  const { data: existing, error: readError } = await supabase
    .from("community_post_likes")
    .select("post_id")
    .eq("post_id", postId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (readError) { logSupabaseFailure("community:togglePostLike:read", readError); return { error: "failed" }; }

  let liked: boolean;
  if (existing) {
    const { error } = await supabase
      .from("community_post_likes")
      .delete()
      .eq("post_id", postId)
      .eq("user_id", user.id);
    if (error) return { error: "failed" };
    liked = false;
  } else {
    const { error } = await supabase
      .from("community_post_likes")
      .insert({ post_id: postId, user_id: user.id });
    // 23505: a parallel request already added this like — it is liked.
    if (error && error.code !== "23505") return { error: error.code === "42501" ? "unavailable" : "failed" };
    liked = true;
  }

  const { data: updated, error: countError } = await supabase
    .from("community_posts")
    .select("like_count")
    .eq("id", postId)
    .single();
  // p7: a failed count read used to show 0 likes; now the button keeps its own (optimistic) count.
  if (countError) logSupabaseFailure("community:togglePostLike:count", countError);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const n = (updated as any)?.like_count;

  return { liked, count: typeof n === "number" ? n : null };
}
