import { notFound } from "next/navigation";
import { isValidLocale, type Locale } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import {
  deletePostAsAdmin,
  hidePostAsAdmin,
  restorePostAsAdmin,
} from "@/lib/admin/actions";
import type { Metadata } from "next";
import { AdminListHeader, AdminLoadError, AdminPager, ModForm, ResultBanner, StatusBadge, adminInput, adminSelect } from "@/components/admin/AdminUi";
import { StateBox, btnPrimary, cardCls, focusRing } from "@/components/ui/kv";
import { logSupabaseFailure } from "@/lib/supabase/errors";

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
  const listHref = (p: number) => {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    if (statusFilter !== "all") sp.set("status", statusFilter);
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
  const COLS = "md:grid md:grid-cols-[minmax(0,1fr)_110px_90px_56px_56px_80px_230px] md:items-start md:gap-3";

  return (
    <main className="min-h-screen bg-gray-50 pb-16">
      <AdminListHeader title={isKo ? "게시글 관리" : "Post moderation"} count={loadFailed ? null : total}>
        <form method="GET" action={baseUrl} role="search" className="flex flex-wrap items-center gap-2">
          <label htmlFor="admin-posts-q" className="sr-only">{isKo ? "제목 검색" : "Search titles"}</label>
          <input id="admin-posts-q" name="q" defaultValue={q} maxLength={80} placeholder={isKo ? "제목 검색..." : "Search by title..."} className={adminInput} />
          <label htmlFor="admin-posts-status" className="sr-only">{isKo ? "상태" : "Status"}</label>
          <select id="admin-posts-status" name="status" defaultValue={statusFilter} className={adminSelect}>
            {statusOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <button type="submit" className={btnPrimary}>{isKo ? "검색" : "Search"}</button>
          {(q || statusFilter !== "all") && <a href={baseUrl} className={`rounded text-sm text-gray-500 hover:text-gray-800 ${focusRing}`}>{isKo ? "초기화" : "Reset"}</a>}
        </form>
      </AdminListHeader>

      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <ResultBanner result={result} isKo={isKo} />
        {loadFailed ? (
          <AdminLoadError isKo={isKo} retryHref={back} />
        ) : posts.length === 0 ? (
          <StateBox kind="empty" title={q || statusFilter !== "all" ? (isKo ? "조건에 맞는 게시글이 없습니다" : "No posts match") : (isKo ? "게시글이 없습니다" : "No posts")} />
        ) : (
          <div className={`${cardCls} overflow-hidden`} data-admin-list="posts">
            <div aria-hidden="true" className={`hidden border-b border-gray-100 bg-gray-50 px-4 py-2.5 text-[11px] font-bold uppercase tracking-wide text-gray-500 ${COLS}`}>
              <span>{isKo ? "제목" : "Title"}</span><span>{isKo ? "작성자" : "Author"}</span><span>{isKo ? "카테고리" : "Category"}</span>
              <span>{isKo ? "좋아요" : "Likes"}</span><span>{isKo ? "댓글" : "Comments"}</span><span>{isKo ? "상태" : "Status"}</span><span>{isKo ? "처리" : "Actions"}</span>
            </div>
            <ul className="divide-y divide-gray-100">
              {posts.map((post) => {
                const isModerated = post.deletedAt !== null || post.isHidden;
                return (
                  <li key={post.id} data-admin-row={post.id} className={`flex flex-col gap-2 px-4 py-3 ${COLS} ${post.deletedAt ? "opacity-60" : ""}`}>
                    <div className="min-w-0">
                      <a href={`/${loc}/community/post/${post.id}`} target="_blank" rel="noopener noreferrer"
                        className={`block truncate rounded text-sm font-semibold text-gray-900 hover:text-emerald-700 ${focusRing}`}>{post.title}</a>
                      {post.deleteReason && <span className="text-[11px] text-gray-500">{isKo ? "사유: " : "Reason: "}{post.deleteReason}</span>}
                      <div className="text-[11px] text-gray-400">{new Date(post.createdAt).toLocaleDateString(isKo ? "ko-KR" : "en-GB")}</div>
                    </div>
                    <div className="text-xs text-gray-500"><span className="md:hidden">{isKo ? "작성자 " : "Author "}</span>{post.authorName}</div>
                    <div><span className="rounded border border-gray-200 bg-gray-50 px-1.5 py-0.5 text-[11px] text-gray-500">{post.category}</span></div>
                    <div className="text-xs text-gray-500 tabular-nums"><span className="md:hidden">{isKo ? "좋아요 " : "Likes "}</span>{post.likeCount}</div>
                    <div className="text-xs text-gray-500 tabular-nums"><span className="md:hidden">{isKo ? "댓글 " : "Comments "}</span>{post.commentCount}</div>
                    <div><StatusBadge kind={post.deletedAt ? "deleted" : post.isHidden ? "hidden" : "visible"} isKo={isKo} /></div>
                    <div className="flex flex-col gap-1.5">
                      {isModerated ? (
                        <ModForm action={restorePostAsAdmin.bind(null, post.id)} back={back} label={isKo ? "복원" : "Restore"} tone="ok" isKo={isKo} />
                      ) : (
                        <>
                          <ModForm action={hidePostAsAdmin.bind(null, post.id)} back={back} label={isKo ? "숨김" : "Hide"} tone="warn" reason isKo={isKo} />
                          <ModForm action={deletePostAsAdmin.bind(null, post.id)} back={back} label={isKo ? "삭제" : "Delete"} tone="danger" reason isKo={isKo} />
                        </>
                      )}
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
