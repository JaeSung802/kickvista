import { notFound } from "next/navigation";
import { isValidLocale, type Locale } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getServerRole, isAdmin } from "@/lib/admin/roles";
import { scanAuthAccounts, type ListUsersApi } from "@/lib/admin/verifiedScan";
import { adminBtn } from "@/components/admin/AdminUi";
import { ChevronRightIcon } from "@/components/ui/icons";
import { Card, PageContainer, PageHeader, focusRing } from "@/components/ui/kv";
import type { Metadata } from "next";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const isKo = locale === "ko";
  return {
    title: isKo ? "관리자 대시보드" : "Admin Dashboard",
  };
}

/** null = could not be read: shown as "—", never as 0. */
type Count = number | null;

async function loadCounts() {
  const supabase = await createClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async function count(table: string, filter: (q: any) => any = (q) => q): Promise<Count> {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { count: c, error } = await filter((supabase as any).from(table).select("*", { count: "exact", head: true }));
      return error ? null : (c ?? null);
    } catch {
      return null;
    }
  }
  // Same conditions as the filtered lists these numbers link to.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const hidden = (q: any) => q.eq("is_hidden", true).is("deleted_at", null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const deleted = (q: any) => q.not("deleted_at", "is", null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const eq = (col: string, v: string) => (q: any) => q.eq(col, v);

  async function verification(): Promise<{ verified: Count; unverified: Count }> {
    try {
      const scan = await scanAuthAccounts(createAdminClient().auth.admin as unknown as ListUsersApi);
      if (!scan.ok) return { verified: null, unverified: null };
      const verified = [...scan.value.values()].filter((a) => a.verified).length;
      return { verified, unverified: scan.value.size - verified };
    } catch {
      return { verified: null, unverified: null }; // service role key not set
    }
  }

  const [postReports, commentReports, posts, hiddenPosts, deletedPosts, comments, hiddenComments, deletedComments, users, moderators, admins, auth] = await Promise.all([
    count("community_post_reports", eq("status", "open")),
    count("community_comment_reports", eq("status", "open")),
    count("community_posts"), count("community_posts", hidden), count("community_posts", deleted),
    count("community_comments"), count("community_comments", hidden), count("community_comments", deleted),
    count("profiles"), count("profiles", eq("role", "moderator")), count("profiles", eq("role", "admin")),
    verification(),
  ]);
  return { postReports, commentReports, posts, hiddenPosts, deletedPosts, comments, hiddenComments, deletedComments, users, moderators, admins, ...auth };
}

export default async function AdminDashboardPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isValidLocale(locale)) notFound();
  const loc = locale as Locale;
  const isKo = loc === "ko";
  const base = `/${loc}/admin`;

  const [n, role] = await Promise.all([loadCounts(), getServerRole()]);
  const canSeeUsers = isAdmin(role); // the user list is admin-only, so moderators get the numbers without links
  const show = (v: Count) => (v === null ? "—" : v.toLocaleString());
  const openReports = n.postReports === null || n.commentReports === null ? null : n.postReports + n.commentReports;

  const groups: { title: string; total: Count; href?: string; rows: { label: string; value: Count; href?: string }[] }[] = [
    {
      title: isKo ? "게시글" : "Posts", total: n.posts, href: `${base}/posts`,
      rows: [
        { label: isKo ? "숨김" : "Hidden", value: n.hiddenPosts, href: `${base}/posts?status=hidden` },
        { label: isKo ? "삭제됨" : "Deleted", value: n.deletedPosts, href: `${base}/posts?status=deleted` },
      ],
    },
    {
      title: isKo ? "댓글" : "Comments", total: n.comments, href: `${base}/comments`,
      rows: [
        { label: isKo ? "숨김" : "Hidden", value: n.hiddenComments, href: `${base}/comments?status=hidden` },
        { label: isKo ? "삭제됨" : "Deleted", value: n.deletedComments, href: `${base}/comments?status=deleted` },
      ],
    },
    {
      title: isKo ? "사용자" : "Users", total: n.users, href: canSeeUsers ? `${base}/users` : undefined,
      rows: [
        { label: isKo ? "이메일 인증 완료" : "Email verified", value: n.verified, href: `${base}/users?verified=confirmed` },
        { label: isKo ? "미인증" : "Unverified", value: n.unverified, href: `${base}/users?verified=unconfirmed` },
        { label: isKo ? "모더레이터" : "Moderators", value: n.moderators, href: `${base}/users?role=moderator` },
        { label: isKo ? "관리자" : "Admins", value: n.admins, href: `${base}/users?role=admin` },
      ].map((r) => (canSeeUsers ? r : { ...r, href: undefined })),
    },
  ];

  return (
    <main className="pb-16">
      <PageContainer>
        <PageHeader title={isKo ? "대시보드" : "Dashboard"} />

        <Card as="section" className="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-4 p-5 sm:p-6" data-admin-todo="">
          <div className="flex items-center gap-4">
            <span className={`font-score text-5xl font-bold leading-none tabular-nums ${openReports ? "text-red-600" : "text-gray-900"}`}>{show(openReports)}</span>
            <div>
              <h2 className="text-[17px] font-bold tracking-tight text-gray-900">{isKo ? "검토할 신고" : "Reports to review"}</h2>
              <p className="mt-0.5 text-sm text-gray-500">
                {openReports === null
                  ? (isKo ? "신고 수를 불러오지 못했습니다." : "The report count could not be loaded.")
                  : openReports === 0
                    ? (isKo ? "지금 처리할 신고가 없습니다." : "Nothing is waiting right now.")
                    : (isKo ? `게시글 ${n.postReports}건, 댓글 ${n.commentReports}건` : `Posts ${n.postReports}, comments ${n.commentReports}`)}
              </p>
            </div>
          </div>
          <a href={`${base}/reports${openReports ? "?status=open" : ""}`} className={`${adminBtn} text-gray-900`}>
            {openReports ? (isKo ? "신고 검토하기" : "Review reports") : (isKo ? "전체 신고 보기" : "See all reports")}
          </a>
        </Card>

        <div className="grid items-start gap-5 md:grid-cols-3">
          {groups.map((g) => (
            <Card as="section" key={g.title} className="overflow-hidden">
              <StatRow href={g.href} className="px-5 py-4">
                <h2 className="text-[15px] font-bold text-gray-900">{g.title}</h2>
                <span className="font-score text-3xl font-bold leading-none tabular-nums text-gray-900">{show(g.total)}</span>
              </StatRow>
              <ul className="divide-y divide-gray-100 border-t border-gray-100">
                {g.rows.map((r) => (
                  <li key={r.label}>
                    <StatRow href={r.href} className="px-5 py-3 text-sm">
                      <span className="text-gray-600">{r.label}</span>
                      <span className="font-semibold tabular-nums text-gray-900">{show(r.value)}</span>
                    </StatRow>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      </PageContainer>
    </main>
  );
}

function StatRow({ href, className, children }: { href?: string; className: string; children: React.ReactNode }) {
  const cls = `flex items-center gap-3 [&>:first-child]:flex-1 ${className}`;
  return href
    ? <a href={href} className={`${cls} transition-colors hover:bg-gray-50 ${focusRing} focus-visible:ring-inset`}>{children}<ChevronRightIcon className="h-3.5 w-3.5 text-gray-400" /></a>
    : <div className={cls}>{children}</div>;
}
