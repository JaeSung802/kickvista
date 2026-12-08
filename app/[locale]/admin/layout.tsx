import { redirect, notFound } from "next/navigation";
import { isValidLocale, type Locale } from "@/lib/i18n";
import { getServerUser } from "@/lib/auth";
import { getServerRole, canModerate, isAdmin } from "@/lib/admin/roles";
import AdminNav from "@/components/admin/AdminNav";
import { PageContainer, StateBox, btnSecondary } from "@/components/ui/kv";

export default async function AdminLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isValidLocale(locale)) notFound();
  const loc = locale as Locale;
  const isKo = loc === "ko";

  // Gate 1: must be authenticated
  const user = await getServerUser();
  if (!user) redirect(`/${loc}/auth/login`);

  // Gate 2: must be at least moderator. Signed-in members without the role get a clear "no access" page
  // (no admin data is loaded or shown) instead of being sent to the home page without a word.
  const role = await getServerRole();
  if (!canModerate(role)) {
    return (
      <main className="min-h-[60vh] bg-gray-50">
        <PageContainer width="text" className="py-16">
          <h1 className="sr-only">{isKo ? "관리자 페이지" : "Admin"}</h1>
          <StateBox kind="forbidden" title={isKo ? "관리자 페이지에 접근할 권한이 없습니다" : "You do not have access to the admin pages"}
            action={<a href={`/${loc}`} className={btnSecondary}>{isKo ? "홈으로" : "Home"}</a>}>
            {isKo ? "운영자 권한이 있는 계정으로 로그인해 주세요." : "Sign in with a moderator account."}
          </StateBox>
        </PageContainer>
      </main>
    );
  }

  const adminRole = isAdmin(role);

  const navItems = [
    {
      href: `/${loc}/admin`,
      label: isKo ? "대시보드" : "Dashboard",
    },
    {
      href: `/${loc}/admin/posts`,
      label: isKo ? "게시글" : "Posts",
    },
    {
      href: `/${loc}/admin/comments`,
      label: isKo ? "댓글" : "Comments",
    },
    {
      href: `/${loc}/admin/reports`,
      label: isKo ? "신고" : "Reports",
    },
    ...(adminRole
      ? [
          {
            href: `/${loc}/admin/users`,
            label: isKo ? "사용자" : "Users",
          },
        ]
      : []),
  ];

  return (
    <div className="min-h-screen bg-gray-50">
      <AdminNav items={navItems} role={role ?? "user"} isKo={isKo} />
      {children}
    </div>
  );
}
