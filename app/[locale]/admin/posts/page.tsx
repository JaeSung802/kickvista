import { notFound } from "next/navigation";
import { isValidLocale, type Locale } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import {
  deletePostAsAdmin,
  hidePostAsAdmin,
  restorePostAsAdmin,
} from "@/lib/admin/actions";
import type { Metadata } from "next";
import { AdminChips, AdminListHeader, AdminLoadError, AdminPager, ModForm, ResultBanner, StatusBadge, adminHead, adminInput, adminRow } from "@/components/admin/AdminUi";
import { StateBox, btnPrimary, cardCls, focusRing } from "@/components/ui/kv";
import { logSupabaseFailure } from "@/lib/supabase/errors";
import { authorLabel } from "@/lib/community/types";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const isKo = locale === "ko";
  return {
    title: isKo ? "게시글 관리" : "Post Moderation",
  };
}

type PostStatus = "all" | "visible" | "hidden" | "deleted";

interface AdminPost {
  id: string;
  title: string;
  category: string;
  authorName: string;
  likeCount: number;
  commentCount: number;
  isHidden: boolean;
  deletedAt: string | null;
  deleteReason: string | null;
  createdAt: string;
}

const PAGE_SIZE = 30;

export default async function AdminPostsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string; status?: string; page?: string; result?: string }>;
}) {
  const { locale } = await params;
  if (!isValidLocale(locale)) notFound();
  const loc = locale as Locale;
  const isKo = loc === "ko";

  const { q: rawQ = "", status = "all", page = "1", result } = await searchParams;
  const q = rawQ.trim().slice(0, 80);
  const currentPage = Math.min(9999, Math.max(1, parseInt(page, 10) || 1));
  const offset = (currentPage - 1) * PAGE_SIZE;
  // Unknown status values fall back to "all" instead of an unfiltered list that claims to be filtered.
  const statusFilter: PostStatus = (["all", "visible", "hidden", "deleted"] as const).includes(status as PostStatus) ? (status as PostStatus) : "all";

  let posts: AdminPost[] = [];
  let total = 0;
  let loadFailed = false; // a failed read is reported as such — never as an empty list or "(0)"

  try {
    const supabase = await createClient();

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let query: any = supabase
      .from("community_posts")
      .select(
        `id, title, category, like_count, comment_count,
         is_hidden, deleted_at, delete_reason, created_at,
         author:profiles!author_id(nickname)`,
        { count: "exact" }
      )
      .order("created_at", { ascending: false });

    if (q) {
      // % and _ are wildcards for ilike: search them as plain text
      query = query.ilike("title", `%${q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`);
    }

    if (statusFilter === "visible") {
      query = query.eq("is_hidden", false).is("deleted_at", null);
    } else if (statusFilter === "hidden") {
      query = query.eq("is_hidden", true).is("deleted_at", null);
    } else if (statusFilter === "deleted") {
      query = query.not("deleted_at", "is", null);
    }

    query = query.range(offset, offset + PAGE_SIZE - 1);
    const { data, count, error } = await query;
    if (error || !Array.isArray(data)) throw error ?? new Error("no data");

    total = count ?? 0;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    posts = (data as any[] ?? []).map((row: any) => ({
      id: row.id,
      title: row.title,
      category: row.category,
      authorName:
        Array.isArray(row.author)
          ? row.author[0]?.nickname ?? "—"
          : row.author?.nickname ?? "—",
      likeCount: row.like_count ?? 0,
      commentCount: row.comment_count ?? 0,
      isHidden: row.is_hidden ?? false,
      deletedAt: row.deleted_at ?? null,
      deleteReason: row.delete_reason ?? null,
      createdAt: row.created_at,
    }));
  } catch (err) {
    logSupabaseFailure("admin:posts", err);
    loadFailed = true;
    posts = [];
  }

  const totalPages = loadFailed ? 0 : Math.ceil(total / PAGE_SIZE);
  const baseUrl = `/${loc}/admin/posts`;
  const listHref = (p: number, st: PostStatus = statusFilter) => {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    if (st !== "all") sp.set("status", st);
    if (p > 1) sp.set("page", String(p));
    const qs = sp.toString();
    return qs ? `${baseUrl}?${qs}` : baseUrl;
  };
  const back = listHref(currentPage);

  const statusOptions: { value: PostStatus; label: string }[] = [
    { value: "all", label: isKo ? "전체" : "All" },
    { value: "visible", label: isKo ? "공개" : "Visible" },
    { value: "hidden", label: isKo ? "숨김" : "Hidden" },
    { value: "deleted", label: isKo ? "삭제됨" : "Deleted" },
  ];
  const COLS = "md:grid md:grid-cols-[minmax(0,1fr)_110px_110px_56px_56px_64px_280px] md:items-center md:gap-3";

  return (
    <main className="min-h-screen bg-gray-50 pb-16">
      <AdminListHeader title={isKo ? "게시글 관리" : "Post moderation"} count={loadFailed ? null : total}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <AdminChips label={isKo ? "상태" : "Status"} items={statusOptions.map((o) => ({ href: listHref(1, o.value), label: o.label, active: o.value === statusFilter }))} />
          <form method="GET" action={baseUrl} role="search" className="flex items-center gap-2">
            {statusFilter !== "all" && <input type="hidden" name="status" value={statusFilter} />}
            <label htmlFor="admin-posts-q" className="sr-only">{isKo ? "제목 검색" : "Search titles"}</label>
            <input id="admin-posts-q" type="search" name="q" defaultValue={q} maxLength={80} placeholder={isKo ? "제목 검색" : "Search titles"} className={adminInput} />
            <button type="submit" className={`${btnPrimary} shrink-0`}>{isKo ? "검색" : "Search"}</button>
          </form>
        </div>
      </AdminListHeader>

      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <ResultBanner result={result} isKo={isKo} />
        {loadFailed ? (
          <AdminLoadError isKo={isKo} retryHref={back} />
        ) : posts.length === 0 ? (
          <StateBox kind="empty" title={q || statusFilter !== "all" ? (isKo ? "조건에 맞는 게시글이 없습니다" : "No posts match") : (isKo ? "게시글이 없습니다" : "No posts")} />
        ) : (
          <div className={`${cardCls} overflow-hidden`} data-admin-list="posts">
            <div aria-hidden="true" className={`${adminHead} ${COLS}`}>
              <span>{isKo ? "제목" : "Title"}</span><span>{isKo ? "작성자" : "Author"}</span><span>{isKo ? "카테고리" : "Category"}</span>
              <span>{isKo ? "좋아요" : "Likes"}</span><span>{isKo ? "댓글" : "Comments"}</span><span>{isKo ? "상태" : "Status"}</span><span>{isKo ? "처리" : "Actions"}</span>
            </div>
            <ul className="divide-y divide-gray-100">
              {posts.map((post) => {
                const isModerated = post.deletedAt !== null || post.isHidden;
                return (
                  <li key={post.id} data-admin-row={post.id} className={`${adminRow} ${COLS}`}>
                    <div className="w-full min-w-0">
                      <a href={`/${loc}/community/post/${post.id}`} target="_blank" rel="noopener noreferrer"
                        className={`block truncate rounded text-sm font-semibold text-gray-900 hover:text-emerald-700 ${focusRing}`}>{post.title}</a>
                      {post.deleteReason && <span className="text-[11px] text-gray-500">{isKo ? "사유: " : "Reason: "}{post.deleteReason}</span>}
                      <div className="mt-0.5 text-xs text-gray-500">{new Date(post.createdAt).toLocaleDateString(isKo ? "ko-KR" : "en-GB")}</div>
                    </div>
                    <div className="min-w-0 break-words text-xs font-medium text-gray-700"><span className="sr-only md:hidden">{isKo ? "작성자 " : "Author "}</span>{authorLabel(post.authorName, isKo)}</div>
                    <div className="text-xs text-gray-500">{post.category}</div>
                    <div className="text-xs text-gray-500 tabular-nums"><span className="md:hidden">{isKo ? "좋아요 " : "Likes "}</span>{post.likeCount}</div>
                    <div className="text-xs text-gray-500 tabular-nums"><span className="md:hidden">{isKo ? "댓글 " : "Comments "}</span>{post.commentCount}</div>
                    <div><StatusBadge kind={post.deletedAt ? "deleted" : post.isHidden ? "hidden" : "visible"} isKo={isKo} /></div>
                    <div className="w-full">
                      <ModForm back={back} isKo={isKo} reason={!isModerated} actions={isModerated
                        ? [{ action: restorePostAsAdmin.bind(null, post.id), label: isKo ? "복원" : "Restore", tone: "ok" }]
                        : [
                            { action: hidePostAsAdmin.bind(null, post.id), label: isKo ? "숨김" : "Hide", tone: "warn" },
                            { action: deletePostAsAdmin.bind(null, post.id), label: isKo ? "삭제" : "Delete", tone: "danger" },
                          ]} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        <AdminPager page={currentPage} totalPages={totalPages} hrefFor={listHref} isKo={isKo} />
      </div>
    </main>
  );
}
