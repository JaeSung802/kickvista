import { notFound, redirect } from "next/navigation";
import { isValidLocale, type Locale } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { StateBox, btnPrimary, cardCls, focusRing } from "@/components/ui/kv";
import { AdminListHeader, AdminLoadError, AdminPager, ModForm, ResultBanner, adminInput, adminSelect } from "@/components/admin/AdminUi";
import { logSupabaseFailure } from "@/lib/supabase/errors";
import { matchVerified, scanAuthAccounts, scanProfileIds, type AuthInfo, type ListUsersApi, type ScanFailure } from "@/lib/admin/verifiedScan";
import { getServerUser } from "@/lib/auth";
import { getServerRole, isAdmin } from "@/lib/admin/roles";
import { updateUserRole, toggleUserBan, resendVerificationEmail } from "@/lib/admin/actions";
import type { Metadata } from "next";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const isKo = locale === "ko";
  return {
    title: isKo ? "사용자 관리" : "User Management",
  };
}

interface AdminUser {
  id: string;
  nickname: string;
  /** null = the Auth admin API could not be asked for this user (shown as "확인 불가", never as "unverified") */
  email: string | null;
  emailVerified: boolean | null;
  role: string;
  isBanned: boolean;
  totalPoints: number;
  createdAt: string;
}

const PAGE_SIZE = 40;
type RoleFilter = "all" | "user" | "moderator" | "admin";
type VerifiedFilter = "all" | "confirmed" | "unconfirmed";

export default async function AdminUsersPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string; role?: string; verified?: string; page?: string; result?: string }>;
}) {
  const { locale } = await params;
  if (!isValidLocale(locale)) notFound();
  const loc = locale as Locale;
  const isKo = loc === "ko";

  const currentUser = await getServerUser();
  if (!currentUser) redirect(`/${loc}/auth/login`);

  const role = await getServerRole();
  if (!isAdmin(role)) redirect(`/${loc}/admin`);

  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 40);
  const roleFilter: RoleFilter = (["all", "user", "moderator", "admin"] as const).includes(sp.role as RoleFilter) ? (sp.role as RoleFilter) : "all";
  const verifiedFilter: VerifiedFilter = (["all", "confirmed", "unconfirmed"] as const).includes(sp.verified as VerifiedFilter) ? (sp.verified as VerifiedFilter) : "all";
  const currentPage = Math.min(9999, Math.max(1, parseInt(sp.page ?? "1", 10) || 1));
  const offset = (currentPage - 1) * PAGE_SIZE;

  let users: AdminUser[] = [];
  let total = 0;
  // Three different situations, never mixed: the user list failed / the Auth admin API failed (emails & verification
  // unknown) / the verification filter needs that API and it is unavailable.
  let loadFailed = false;
  let authUnavailable = false;
  let filterUnavailable = false;
  /** why the verification filter shows no result: API failed / scan did not add up / more accounts than the scan cap */
  let filterProblem: ScanFailure = "failed";

  // Auth admin client (service role). Missing configuration or a failed call = "unknown", not "unverified".
  let adminClient: ReturnType<typeof createAdminClient> | null = null;
  try { adminClient = createAdminClient(); } catch { authUnavailable = true; }

  try {
    const supabase = await createClient();
    // The list's filters (nickname, role) on a fresh query; ordered with a tie-break so paging is stable.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const profiles = (select: string, opts?: { count: "exact" }): any => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      let qb: any = supabase.from("profiles").select(select, opts).order("created_at", { ascending: false }).order("id", { ascending: false });
      if (q) qb = qb.ilike("nickname", `%${q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`);
      if (roleFilter === "user") qb = qb.or("role.eq.user,role.is.null"); // NULL role = regular user (as getServerRole)
      else if (roleFilter !== "all") qb = qb.eq("role", roleFilter);
      return qb;
    };
    const COLS_SELECT = "id, nickname, role, is_banned, total_points, created_at";
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let rows: any[] = [];
    // Auth details per user; a missing entry is shown as "unknown".
    let auth = new Map<string, AuthInfo>();

    if (verifiedFilter !== "all") {
      // Verification is in Auth: read ALL accounts and ALL matching profile ids, or show no filtered result.
      if (!adminClient) {
        filterUnavailable = true;
      } else {
        const authScan = await scanAuthAccounts(adminClient.auth.admin as unknown as ListUsersApi);
        const idScan = authScan.ok
          ? await scanProfileIds(async (from, to, withCount) => {
              const { data, count, error } = await profiles("id", withCount ? { count: "exact" } : undefined).range(from, to);
              if (error || !Array.isArray(data)) throw error ?? new Error("no data");
              return { ids: (data as { id: string }[]).map((r) => r.id), count: withCount ? (count ?? null) : null };
            })
          : null;
        if (!authScan.ok) { filterUnavailable = true; filterProblem = authScan.reason; }
        else if (!idScan!.ok) {
          // the profile list itself failed → the usual load error; an incomplete / too large scan → filter notice
          if (idScan!.reason === "failed") throw new Error("profile id scan failed");
          filterUnavailable = true; filterProblem = idScan!.reason;
        } else {
          const matching = matchVerified(idScan!.value, authScan.value, verifiedFilter);
          total = matching.length;
          const pageIds = matching.slice(offset, offset + PAGE_SIZE);
          if (pageIds.length > 0) {
            const { data, error } = await supabase.from("profiles").select(COLS_SELECT).in("id", pageIds);
            if (error || !Array.isArray(data)) throw error ?? new Error("no data");
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const byId = new Map((data as any[]).map((r) => [r.id, r]));
            rows = pageIds.map((id) => byId.get(id)).filter(Boolean);
            if (rows.length !== pageIds.length) console.warn(`[admin:users] ${pageIds.length - rows.length} filtered profiles disappeared while reading`);
          }
          auth = authScan.value; // emails + verification come from the same complete scan
        }
      }
    } else {
      const { data, count, error } = await profiles(COLS_SELECT, { count: "exact" }).range(offset, offset + PAGE_SIZE - 1);
      if (error || !Array.isArray(data)) throw error ?? new Error("no data");
      total = count ?? 0;
      rows = data;
    }

    if (!filterUnavailable) {
      // Per-user Auth lookup when the list was not filtered by verification; a failed lookup marks only that user.
      if (verifiedFilter === "all" && adminClient && rows.length > 0) {
        const results = await Promise.allSettled(rows.map((r) => adminClient!.auth.admin.getUserById(r.id)));
        let failures = 0;
        results.forEach((res, k) => {
          if (res.status === "fulfilled" && !res.value.error && res.value.data?.user) {
            const u = res.value.data.user;
            auth.set(rows[k].id, { email: u.email ?? null, verified: !!u.email_confirmed_at });
          } else failures++;
        });
        if (failures > 0) { authUnavailable = true; console.warn(`[admin:users] auth lookup failed for ${failures} of ${rows.length} users`); }
      }
      users = rows.map((row) => ({
        id: row.id,
        nickname: row.nickname ?? "—",
        email: auth.get(row.id)?.email ?? null,
        emailVerified: auth.has(row.id) ? auth.get(row.id)!.verified : null,
        role: row.role ?? "user",
        isBanned: row.is_banned ?? false,
        totalPoints: row.total_points ?? 0,
        createdAt: row.created_at,
      }));
    }
  } catch (err) {
    logSupabaseFailure("admin:users", err);
    loadFailed = true;
    users = [];
  }

  const showList = !loadFailed && !filterUnavailable;
  const totalPages = showList ? Math.ceil(total / PAGE_SIZE) : 0;
  const baseUrl = `/${loc}/admin/users`;
  const listHref = (p: number) => {
    const qs = new URLSearchParams();
    if (q) qs.set("q", q);
    if (roleFilter !== "all") qs.set("role", roleFilter);
    if (verifiedFilter !== "all") qs.set("verified", verifiedFilter);
    if (p > 1) qs.set("page", String(p));
    const s2 = qs.toString();
    return s2 ? `${baseUrl}?${s2}` : baseUrl;
  };
  const back = listHref(currentPage);

  const roleOptions = [
    { value: "all", label: isKo ? "전체 역할" : "All roles" },
    { value: "user", label: isKo ? "일반 사용자" : "User" },
    { value: "moderator", label: isKo ? "모더레이터" : "Moderator" },
    { value: "admin", label: isKo ? "관리자" : "Admin" },
  ];
  const verifiedOptions = [
    { value: "all", label: isKo ? "전체 인증 상태" : "Any verification" },
    { value: "confirmed", label: isKo ? "인증 완료" : "Verified" },
    { value: "unconfirmed", label: isKo ? "미인증" : "Unverified" },
  ];
  const ROLE = {
    admin: { cls: "border-red-200 bg-red-50 text-red-600", ko: "관리자", en: "Admin" },
    moderator: { cls: "border-blue-200 bg-blue-50 text-blue-700", ko: "모더레이터", en: "Mod" },
    user: { cls: "border-gray-200 bg-gray-50 text-gray-600", ko: "사용자", en: "User" },
  } as Record<string, { cls: string; ko: string; en: string }>;
  const badge = (cls: string, text: string) => <span className={`inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-bold ${cls}`}>{text}</span>;
  const COLS = "md:grid md:grid-cols-[minmax(0,1.1fr)_minmax(0,1.4fr)_96px_90px_70px_90px_270px] md:items-center md:gap-3";

  return (
    <main className="min-h-screen bg-gray-50 pb-16">
      <AdminListHeader title={isKo ? "사용자 관리" : "User management"} count={showList ? total : null}>
        <form method="GET" action={baseUrl} role="search" className="flex flex-wrap items-center gap-2">
          <label htmlFor="admin-users-q" className="sr-only">{isKo ? "닉네임 검색" : "Search nicknames"}</label>
          <input id="admin-users-q" name="q" defaultValue={q} maxLength={40} placeholder={isKo ? "닉네임 검색..." : "Search by nickname..."} className={adminInput} />
          <label htmlFor="admin-users-role" className="sr-only">{isKo ? "역할" : "Role"}</label>
          <select id="admin-users-role" name="role" defaultValue={roleFilter} className={adminSelect}>
            {roleOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <label htmlFor="admin-users-verified" className="sr-only">{isKo ? "인증 상태" : "Verification"}</label>
          <select id="admin-users-verified" name="verified" defaultValue={verifiedFilter} className={adminSelect}>
            {verifiedOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <button type="submit" className={btnPrimary}>{isKo ? "검색" : "Search"}</button>
          {(q || roleFilter !== "all" || verifiedFilter !== "all") && <a href={baseUrl} className={`rounded text-sm text-gray-500 hover:text-gray-800 ${focusRing}`}>{isKo ? "초기화" : "Reset"}</a>}
        </form>
      </AdminListHeader>

      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <ResultBanner result={sp.result} isKo={isKo} />
        {loadFailed ? (
          <AdminLoadError isKo={isKo} retryHref={back} />
        ) : filterUnavailable ? (
          <StateBox kind="unavailable" title={isKo ? "인증 상태로 거를 수 없습니다" : "Cannot filter by verification"}
            action={<a href={baseUrl} className={btnPrimary}>{isKo ? "필터 없이 보기" : "Show without the filter"}</a>}>
            <span data-admin-filter-problem={filterProblem}>
              {filterProblem === "failed"
                ? (isKo ? "인증 관리 API에 연결하지 못해 인증 여부를 확인할 수 없습니다." : "The Auth admin API could not be reached, so verification is unknown.")
                : filterProblem === "too_large"
                  ? (isKo ? "계정이 너무 많아 전체를 확인하지 못했습니다. 일부만 거른 결과는 표시하지 않습니다." : "There are too many accounts to check them all. A partly filtered result is not shown.")
                  : (isKo ? "조회 중 계정 수가 맞지 않아 전체를 확인하지 못했습니다. 일부만 거른 결과는 표시하지 않습니다. 잠시 후 다시 시도해 주세요." : "The account count did not add up while checking, so not all accounts were checked. A partly filtered result is not shown; please try again.")}
            </span>
          </StateBox>
        ) : users.length === 0 ? (
          <StateBox kind="empty" title={q || roleFilter !== "all" || verifiedFilter !== "all" ? (isKo ? "조건에 맞는 사용자가 없습니다" : "No users match") : (isKo ? "사용자가 없습니다" : "No users")} />
        ) : (
          <>
            {authUnavailable && (
              <div role="status" data-admin-auth="unavailable" className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800">
                {isKo ? "인증 관리 API에 연결하지 못한 사용자는 이메일·인증 여부를 ‘확인 불가’로 표시합니다(미인증으로 단정하지 않음)." : "Where the Auth admin API could not be reached, email and verification show as “unknown” (not “unverified”)."}
              </div>
            )}
            <div className={`${cardCls} overflow-hidden`} data-admin-list="users">
              <div aria-hidden="true" className={`hidden border-b border-gray-100 bg-gray-50 px-4 py-2.5 text-[11px] font-bold uppercase tracking-wide text-gray-500 ${COLS}`}>
                <span>{isKo ? "닉네임" : "Nickname"}</span><span>{isKo ? "이메일" : "Email"}</span><span>{isKo ? "인증" : "Verified"}</span>
                <span>{isKo ? "역할" : "Role"}</span><span>{isKo ? "차단" : "Ban"}</span><span>{isKo ? "가입일" : "Joined"}</span><span>{isKo ? "관리" : "Manage"}</span>
              </div>
              <ul className="divide-y divide-gray-100">
                {users.map((u) => {
                  const isSelf = u.id === currentUser.id;
                  const r = ROLE[u.role] ?? ROLE.user;
                  return (
                    <li key={u.id} data-admin-row={u.id} className={`flex flex-col gap-2 px-4 py-3 ${COLS} ${u.isBanned ? "opacity-60" : ""}`}>
                      <div className="min-w-0 text-sm font-semibold text-gray-900">
                        <span className="break-words">{u.nickname}</span>
                        {isSelf && <span className="ml-1.5 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">{isKo ? "나" : "You"}</span>}
                      </div>
                      <div className="min-w-0 truncate text-xs text-gray-500">{u.email ?? (isKo ? "확인 불가" : "unknown")}</div>
                      <div data-verified={u.emailVerified === null ? "unknown" : String(u.emailVerified)}>
                        {u.emailVerified === null ? badge("border-amber-200 bg-amber-50 text-amber-700", isKo ? "확인 불가" : "Unknown")
                          : u.emailVerified ? badge("border-emerald-200 bg-emerald-50 text-emerald-700", isKo ? "인증됨" : "Verified")
                          : badge("border-gray-200 bg-gray-50 text-gray-500", isKo ? "미인증" : "Unverified")}
                      </div>
                      <div>{badge(r.cls, isKo ? r.ko : r.en)}</div>
                      <div>{u.isBanned ? badge("border-red-200 bg-red-50 text-red-600", isKo ? "차단됨" : "Banned") : <span className="text-xs text-gray-400">—</span>}</div>
                      <div className="text-xs text-gray-500">{new Date(u.createdAt).toLocaleDateString(isKo ? "ko-KR" : "en-GB")}</div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {isSelf ? (
                          <span className="text-xs text-gray-500">{isKo ? "본인 계정" : "Your account"}</span>
                        ) : (
                          <>
                            {u.emailVerified === false && (
                              <ModForm action={resendVerificationEmail.bind(null, u.id)} back={back} label={isKo ? "인증 메일 재발송" : "Resend"} tone="ok" isKo={isKo} />
                            )}
                            <form action={updateUserRole.bind(null, u.id)} className="flex gap-1.5">
                              <input type="hidden" name="back" value={back} />
                              <label htmlFor={`role-${u.id}`} className="sr-only">{isKo ? `${u.nickname} 역할` : `${u.nickname} role`}</label>
                              <select id={`role-${u.id}`} name="role" defaultValue={u.role} className="rounded-md border border-gray-200 bg-gray-50 px-2 py-1 text-xs text-gray-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200">
                                <option value="user">{isKo ? "사용자" : "User"}</option>
                                <option value="moderator">{isKo ? "모더레이터" : "Moderator"}</option>
                                <option value="admin">{isKo ? "관리자" : "Admin"}</option>
                              </select>
                              <button type="submit" className={`rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100 ${focusRing}`}>{isKo ? "저장" : "Save"}</button>
                            </form>
                            <ModForm action={toggleUserBan.bind(null, u.id, u.isBanned)} back={back} label={u.isBanned ? (isKo ? "차단 해제" : "Unban") : (isKo ? "차단" : "Ban")} tone={u.isBanned ? "ok" : "danger"} isKo={isKo} />
                          </>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          </>
        )}
        <AdminPager page={currentPage} totalPages={totalPages} hrefFor={listHref} isKo={isKo} />
      </div>
    </main>
  );
}
