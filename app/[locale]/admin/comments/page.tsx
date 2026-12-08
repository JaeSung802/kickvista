import { notFound } from "next/navigation";
import { isValidLocale, type Locale } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import {
  deleteCommentAsAdmin,
  hideCommentAsAdmin,
  restoreCommentAsAdmin,
} from "@/lib/admin/actions";
import type { Metadata } from "next";
import { AdminListHeader, AdminLoadError, AdminPager, ModForm, ResultBanner, StatusBadge, adminSelect } from "@/components/admin/AdminUi";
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
    title: isKo ? "댓글 관리" : "Comment Moderation",
  };
}

type CommentStatus = "all" | "visible" | "hidden" | "deleted";

interface AdminComment {
  id: string;
  content: string;
  postId: string;
  postTitle: string;
  authorName: string;
  isHidden: boolean;
  isDeleted: boolean;
  deletedAt: string | null;
  deleteReason: string | null;
  createdAt: string;
}

const PAGE_SIZE = 40;

export default async function AdminCommentsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ status?: string; page?: string; result?: string }>;
}) {
  const { locale } = await params;
  if (!isValidLocale(locale)) notFound();
  const loc = locale as Locale;
  const isKo = loc === "ko";

  const { status = "all", page = "1", result } = await searchParams;
  const currentPage = Math.min(9999, Math.max(1, parseInt(page, 10) || 1));
  const offset = (currentPage - 1) * PAGE_SIZE;
  const statusFilter: CommentStatus = (["all", "visible", "hidden", "deleted"] as const).includes(status as CommentStatus) ? (status as CommentStatus) : "all";

  let comments: AdminComment[] = [];
  let total = 0;
  let loadFailed = false; // a failed read is reported as such — never as an empty list or "(0)"

  try {
    const supabase = await createClient();

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let query: any = supabase
      .from("community_comments")
      .select(
        `id, content, post_id, is_hidden, is_deleted, deleted_at, delete_reason, created_at,
         author:profiles!author_id(nickname),
         post:community_posts!post_id(id, title)`,
        { count: "exact" }
      )
      .order("created_at", { ascending: false });

    if (statusFilter === "visible") {
      query = query.eq("is_hidden", false).eq("is_deleted", false).is("deleted_at", null);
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
    comments = (data as any[] ?? []).map((row: any) => {
      const author = Array.isArray(row.author) ? row.author[0] : row.author;
      const post = Array.isArray(row.post) ? row.post[0] : row.post;
      return {
        id: row.id,
        content: row.content ?? "",
        postId: post?.id ?? row.post_id,
        postTitle: post?.title ?? "—",
        authorName: author?.nickname ?? "—",
        isHidden: row.is_hidden ?? false,
        isDeleted: row.is_deleted ?? false,
        deletedAt: row.deleted_at ?? null,
        deleteReason: row.delete_reason ?? null,
        createdAt: row.created_at,
      };
    });
  } catch (err) {
    logSupabaseFailure("admin:comments", err);
    loadFailed = true;
    comments = [];
  }

  const totalPages = loadFailed ? 0 : Math.ceil(total / PAGE_SIZE);
  const baseUrl = `/${loc}/admin/comments`;
  const listHref = (p: number) => {
    const sp = new URLSearchParams();
    if (statusFilter !== "all") sp.set("status", statusFilter);
    if (p > 1) sp.set("page", String(p));
    const qs = sp.toString();
    return qs ? `${baseUrl}?${qs}` : baseUrl;
  };
  const back = listHref(currentPage);
  const statusOptions: { value: CommentStatus; label: string }[] = [
    { value: "all", label: isKo ? "전체" : "All" },
    { value: "visible", label: isKo ? "공개" : "Visible" },
    { value: "hidden", label: isKo ? "숨김" : "Hidden" },
    { value: "deleted", label: isKo ? "삭제됨" : "Deleted" },
  ];
  const COLS = "md:grid md:grid-cols-[minmax(0,2fr)_minmax(0,1.2fr)_100px_80px_230px] md:items-start md:gap-3";

  return (
    <main className="min-h-screen bg-gray-50 pb-16">
      <AdminListHeader title={isKo ? "댓글 관리" : "Comment moderation"} count={loadFailed ? null : total}>
        <form method="GET" action={baseUrl} className="flex flex-wrap items-center gap-2">
          <label htmlFor="admin-comments-status" className="sr-only">{isKo ? "상태" : "Status"}</label>
          <select id="admin-comments-status" name="status" defaultValue={statusFilter} className={adminSelect}>
            {statusOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <button type="submit" className={btnPrimary}>{isKo ? "필터" : "Filter"}</button>
          {statusFilter !== "all" && <a href={baseUrl} className={`rounded text-sm text-gray-500 hover:text-gray-800 ${focusRing}`}>{isKo ? "초기화" : "Reset"}</a>}
        </form>
      </AdminListHeader>

      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <ResultBanner result={result} isKo={isKo} />
        {loadFailed ? (
          <AdminLoadError isKo={isKo} retryHref={back} />
        ) : comments.length === 0 ? (
          <StateBox kind="empty" title={statusFilter !== "all" ? (isKo ? "조건에 맞는 댓글이 없습니다" : "No comments match") : (isKo ? "댓글이 없습니다" : "No comments")} />
        ) : (
          <div className={`${cardCls} overflow-hidden`} data-admin-list="comments">
            <div aria-hidden="true" className={`hidden border-b border-gray-100 bg-gray-50 px-4 py-2.5 text-[11px] font-bold uppercase tracking-wide text-gray-500 ${COLS}`}>
              <span>{isKo ? "내용" : "Content"}</span><span>{isKo ? "게시글" : "Post"}</span><span>{isKo ? "작성자" : "Author"}</span><span>{isKo ? "상태" : "Status"}</span><span>{isKo ? "처리" : "Actions"}</span>
            </div>
            <ul className="divide-y divide-gray-100">
              {comments.map((c) => {
                const removed = c.deletedAt !== null || c.isDeleted;
                const isModerated = removed || c.isHidden;
                return (
                  <li key={c.id} data-admin-row={c.id} className={`flex flex-col gap-2 px-4 py-3 ${COLS} ${removed ? "opacity-60" : ""}`}>
                    <div className="min-w-0">
                      <p className="line-clamp-2 break-words text-sm text-gray-900">{c.content}</p>
                      {c.deleteReason && <span className="text-[11px] text-gray-500">{isKo ? "사유: " : "Reason: "}{c.deleteReason}</span>}
                      <div className="text-[11px] text-gray-400">{new Date(c.createdAt).toLocaleDateString(isKo ? "ko-KR" : "en-GB")}</div>
                    </div>
                    <a href={`/${loc}/community/post/${c.postId}`} target="_blank" rel="noopener noreferrer" className={`min-w-0 truncate rounded text-xs text-emerald-700 hover:underline ${focusRing}`}>
                      <span className="md:hidden">{isKo ? "게시글: " : "Post: "}</span>{c.postTitle}
                    </a>
                    <div className="text-xs text-gray-500"><span className="md:hidden">{isKo ? "작성자 " : "Author "}</span>{c.authorName}</div>
                    <div><StatusBadge kind={removed ? "deleted" : c.isHidden ? "hidden" : "visible"} isKo={isKo} /></div>
                    <div className="flex flex-col gap-1.5">
                      {isModerated ? (
                        <ModForm action={restoreCommentAsAdmin.bind(null, c.id)} back={back} label={isKo ? "복원" : "Restore"} tone="ok" isKo={isKo} />
                      ) : (
                        <>
                          <ModForm action={hideCommentAsAdmin.bind(null, c.id)} back={back} label={isKo ? "숨김" : "Hide"} tone="warn" reason isKo={isKo} />
                          <ModForm action={deleteCommentAsAdmin.bind(null, c.id)} back={back} label={isKo ? "삭제" : "Delete"} tone="danger" reason isKo={isKo} />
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
