import { notFound } from "next/navigation";
import { isValidLocale, type Locale } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import ReportStatusActions from "@/components/admin/ReportStatusActions";
import type { Metadata } from "next";
import { AdminListHeader, AdminLoadError, AdminPager, adminSelect } from "@/components/admin/AdminUi";
import { StateBox, btnPrimary, cardCls, focusRing } from "@/components/ui/kv";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const isKo = locale === "ko";
  return {
    title: isKo ? "신고 관리" : "Report Review",
  };
}

type ReportStatusFilter = "all" | "open" | "reviewed" | "dismissed" | "actioned";
type ReportTypeFilter   = "all" | "post" | "comment";

interface ReportRow {
  id: string;
  type: "post" | "comment";
  reason: string;
  details: string | null;
  status: string;
  reporterName: string;
  targetId: string;
  targetPreview: string;
  createdAt: string;
  reviewedAt: string | null;
}

const PAGE_SIZE = 30;

const REASON_LABELS: Record<string, { en: string; ko: string }> = {
  spam:           { en: "Spam",           ko: "스팸" },
  harassment:     { en: "Harassment",     ko: "괴롭힘" },
  misinformation: { en: "Misinformation", ko: "허위 정보" },
  hate_speech:    { en: "Hate Speech",    ko: "혐오 발언" },
  illegal:        { en: "Illegal",        ko: "불법 콘텐츠" },
  other:          { en: "Other",          ko: "기타" },
};

export default async function AdminReportsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    status?: string;
    type?: string;
    page?: string;
  }>;
}) {
  const { locale } = await params;
  if (!isValidLocale(locale)) notFound();
  const loc = locale as Locale;
  const isKo = loc === "ko";

  const {
    status = "all",
    type   = "all",
    page   = "1",
  } = await searchParams;

  const currentPage    = Math.min(9999, Math.max(1, parseInt(page, 10) || 1));
  const offset         = (currentPage - 1) * PAGE_SIZE;
  // Unknown values fall back to "all" (never an unfiltered list labelled as filtered).
  const statusFilter: ReportStatusFilter = (["all", "open", "reviewed", "dismissed", "actioned"] as const).includes(status as ReportStatusFilter) ? (status as ReportStatusFilter) : "all";
  const typeFilter: ReportTypeFilter     = (["all", "post", "comment"] as const).includes(type as ReportTypeFilter) ? (type as ReportTypeFilter) : "all";

  let reports: ReportRow[] = [];
  let total = 0;
  let openCount = 0;
  // true when either report query failed — distinct from a successful empty result
  let loadFailed = false;

  try {
    const supabase = await createClient();

    // ── fetch post reports ─────────────────────────────────────────
    const fetchPostReports = async (): Promise<ReportRow[]> => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      let q: any = supabase
        .from("community_post_reports")
        .select(
          `id, reason, details, status, created_at, reviewed_at,
           reporter:profiles!reporter_id(nickname),
           post:community_posts!post_id(id, title)`
        );
      if (statusFilter !== "all") q = q.eq("status", statusFilter);
      const { data, error } = await q;
      if (error) throw new Error("post reports query failed");
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (data as any[] ?? []).map((r: any) => {
        const reporter = Array.isArray(r.reporter) ? r.reporter[0] : r.reporter;
        const post     = Array.isArray(r.post)     ? r.post[0]     : r.post;
        return {
          id:            r.id,
          type:          "post" as const,
          reason:        r.reason,
          details:       r.details ?? null,
          status:        r.status,
          reporterName:  reporter?.nickname ?? "—",
          targetId:      post?.id ?? "",
          targetPreview: post?.title ?? "—",
          createdAt:     r.created_at,
          reviewedAt:    r.reviewed_at ?? null,
        };
      });
    };

    // ── fetch comment reports ──────────────────────────────────────
    const fetchCommentReports = async (): Promise<ReportRow[]> => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      let q: any = supabase
        .from("community_comment_reports")
        .select(
          `id, reason, details, status, created_at, reviewed_at,
           reporter:profiles!reporter_id(nickname),
           comment:community_comments!comment_id(id, content, post_id)`
        );
      if (statusFilter !== "all") q = q.eq("status", statusFilter);
      const { data, error } = await q;
      if (error) throw new Error("comment reports query failed");
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (data as any[] ?? []).map((r: any) => {
        const reporter = Array.isArray(r.reporter) ? r.reporter[0] : r.reporter;
        const comment  = Array.isArray(r.comment)  ? r.comment[0]  : r.comment;
        return {
          id:            r.id,
          type:          "comment" as const,
          reason:        r.reason,
          details:       r.details ?? null,
          status:        r.status,
          reporterName:  reporter?.nickname ?? "—",
          targetId:      comment?.post_id ?? "",
          targetPreview: (comment?.content as string ?? "").slice(0, 80),
          createdAt:     r.created_at,
          reviewedAt:    r.reviewed_at ?? null,
        };
      });
    };

    // ── merge, filter by type, sort ────────────────────────────────
    const [postReports, commentReports] = await Promise.all([
      typeFilter !== "comment" ? fetchPostReports()    : Promise.resolve([]),
      typeFilter !== "post"    ? fetchCommentReports() : Promise.resolve([]),
    ]);

    const merged = [...postReports, ...commentReports].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    total      = merged.length;
    openCount  = merged.filter((r) => r.status === "open").length;
    reports    = merged.slice(offset, offset + PAGE_SIZE);
  } catch {
    // Never surface the raw Supabase error — show the generic failure state.
    loadFailed = true;
    reports = [];
    total = 0;
    openCount = 0;
  }

  const totalPages = loadFailed ? 0 : Math.ceil(total / PAGE_SIZE);
  const baseUrl    = `/${loc}/admin/reports`;
  const listHref = (p: number) => {
    const sp = new URLSearchParams();
    if (statusFilter !== "all") sp.set("status", statusFilter);
    if (typeFilter !== "all") sp.set("type", typeFilter);
    if (p > 1) sp.set("page", String(p));
    const qs = sp.toString();
    return qs ? `${baseUrl}?${qs}` : baseUrl;
  };

  const STATUS: Record<string, { cls: string; ko: string; en: string }> = {
    open:      { cls: "border-red-200 bg-red-50 text-red-600",            ko: "미검토", en: "Open" },
    reviewed:  { cls: "border-blue-200 bg-blue-50 text-blue-700",         ko: "검토됨", en: "Reviewed" },
    dismissed: { cls: "border-gray-200 bg-gray-50 text-gray-600",         ko: "기각",   en: "Dismissed" },
    actioned:  { cls: "border-emerald-200 bg-emerald-50 text-emerald-700", ko: "조치됨", en: "Actioned" },
  };
  const badge = (cls: string, text: string) => <span className={`inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-bold ${cls}`}>{text}</span>;
  const statusOptions: { value: ReportStatusFilter; label: string }[] = [
    { value: "all",       label: isKo ? "전체" : "All" },
    { value: "open",      label: isKo ? "미검토" : "Open" },
    { value: "reviewed",  label: isKo ? "검토됨" : "Reviewed" },
    { value: "dismissed", label: isKo ? "기각" : "Dismissed" },
    { value: "actioned",  label: isKo ? "조치됨" : "Actioned" },
  ];
  const typeOptions: { value: ReportTypeFilter; label: string }[] = [
    { value: "all",     label: isKo ? "전체 유형" : "All types" },
    { value: "post",    label: isKo ? "게시글" : "Posts" },
    { value: "comment", label: isKo ? "댓글" : "Comments" },
  ];
  const COLS = "md:grid md:grid-cols-[76px_80px_minmax(0,2fr)_100px_80px_90px_230px] md:items-start md:gap-3";

  return (
    <main className="min-h-screen bg-gray-50 pb-16">
      <AdminListHeader title={isKo ? "신고 관리" : "Report review"} count={loadFailed ? null : total}>
        <p className="-mt-2 mb-4 text-sm text-gray-500">
          {isKo ? "커뮤니티 신고 내역을 검토하고 조치하세요." : "Review and act on community reports."}
          {!loadFailed && openCount > 0 && <span className="ml-2 font-semibold text-red-600">{isKo ? `미검토 ${openCount}건` : `${openCount} open`}</span>}
        </p>
        <form method="GET" action={baseUrl} className="flex flex-wrap items-center gap-2">
          <label htmlFor="admin-reports-status" className="sr-only">{isKo ? "상태" : "Status"}</label>
          <select id="admin-reports-status" name="status" defaultValue={statusFilter} className={adminSelect}>
            {statusOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <label htmlFor="admin-reports-type" className="sr-only">{isKo ? "유형" : "Type"}</label>
          <select id="admin-reports-type" name="type" defaultValue={typeFilter} className={adminSelect}>
            {typeOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <button type="submit" className={btnPrimary}>{isKo ? "필터" : "Filter"}</button>
          {(statusFilter !== "all" || typeFilter !== "all") && <a href={baseUrl} className={`rounded text-sm text-gray-500 hover:text-gray-800 ${focusRing}`}>{isKo ? "초기화" : "Reset"}</a>}
        </form>
      </AdminListHeader>

      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {loadFailed ? (
          <AdminLoadError isKo={isKo} retryHref={listHref(currentPage)} />
        ) : reports.length === 0 ? (
          <StateBox kind="empty" title={statusFilter !== "all" || typeFilter !== "all" ? (isKo ? "조건에 맞는 신고가 없습니다" : "No reports match") : (isKo ? "신고 내역이 없습니다" : "No reports")} />
        ) : (
          <div className={`${cardCls} overflow-hidden`} data-admin-list="reports">
            <div aria-hidden="true" className={`hidden border-b border-gray-100 bg-gray-50 px-4 py-2.5 text-[11px] font-bold uppercase tracking-wide text-gray-500 ${COLS}`}>
              <span>{isKo ? "유형" : "Type"}</span><span>{isKo ? "사유" : "Reason"}</span><span>{isKo ? "대상 콘텐츠" : "Content"}</span>
              <span>{isKo ? "신고자" : "Reporter"}</span><span>{isKo ? "상태" : "Status"}</span><span>{isKo ? "날짜" : "Date"}</span><span>{isKo ? "처리" : "Actions"}</span>
            </div>
            <ul className="divide-y divide-gray-100">
              {reports.map((r) => {
                const reasonLabel = REASON_LABELS[r.reason]?.[isKo ? "ko" : "en"] ?? r.reason;
                const st = STATUS[r.status] ?? STATUS.open;
                return (
                  <li key={r.id} data-admin-row={r.id} className={`flex flex-col gap-2 px-4 py-3 ${COLS} ${r.status === "open" ? "bg-red-50/30" : ""}`}>
                    <div>{badge(r.type === "post" ? "border-blue-200 bg-blue-50 text-blue-700" : "border-amber-200 bg-amber-50 text-amber-700", r.type === "post" ? (isKo ? "게시글" : "Post") : (isKo ? "댓글" : "Comment"))}</div>
                    <div className="text-xs text-gray-700">{reasonLabel}</div>
                    <div className="min-w-0">
                      {r.targetId ? (
                        <a href={`/${loc}/community/post/${r.targetId}`} target="_blank" rel="noopener noreferrer" className={`block truncate rounded text-xs text-emerald-700 hover:underline ${focusRing}`}>{r.targetPreview || "—"}</a>
                      ) : (
                        <span className="text-xs text-gray-500">{r.targetPreview || "—"}</span>
                      )}
                      {r.details && <p className="mt-0.5 line-clamp-2 text-[11px] italic text-gray-500">&ldquo;{r.details}&rdquo;</p>}
                    </div>
                    <div className="text-xs text-gray-500"><span className="md:hidden">{isKo ? "신고자 " : "Reporter "}</span>{r.reporterName}</div>
                    <div>{badge(st.cls, isKo ? st.ko : st.en)}</div>
                    <div className="text-[11px] text-gray-500">
                      {new Date(r.createdAt).toLocaleDateString(isKo ? "ko-KR" : "en-GB")}
                      {r.reviewedAt && <div>✓ {new Date(r.reviewedAt).toLocaleDateString(isKo ? "ko-KR" : "en-GB")}</div>}
                    </div>
                    <ReportStatusActions reportId={r.id} reportType={r.type} status={r.status} isKo={isKo} />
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
