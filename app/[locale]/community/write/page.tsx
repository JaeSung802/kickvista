import { notFound } from "next/navigation";
import { isValidLocale, type Locale } from "@/lib/i18n";
import { getServerUser, getServerProfile } from "@/lib/auth";
import { getServerRole, isAdmin as checkIsAdmin } from "@/lib/admin/roles";
import { PageContainer, PageHeader, StateBox, btnPrimary, btnSecondary } from "@/components/ui/kv";
import WritePostForm from "@/components/community/WritePostForm";
import type { Metadata } from "next";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!isValidLocale(locale)) return {};
  const isKo = locale === "ko";
  return {
    title: isKo ? "글쓰기" : "Write a Post",
    description: isKo
      ? "KickVista 커뮤니티에 글을 작성하세요"
      : "Share your football thoughts with the KickVista community",
  };
}

export default async function WritePostPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ team?: string; league?: string; category?: string }>;
}) {
  const { locale } = await params;
  const sp = await searchParams;
  if (!isValidLocale(locale)) notFound();
  const loc      = locale as Locale;
  const isKo     = loc === "ko";
  const teamSlug        = sp.team     ?? null;
  const leagueSlug      = sp.league   ?? null;
  const initialCategory = sp.category ?? null;

  const user = await getServerUser();
  const [profileR, roleR] = user
    ? await Promise.allSettled([getServerProfile(user.id), getServerRole()])
    : [{ status: "fulfilled" as const, value: null }, { status: "fulfilled" as const, value: null }];
  const profile = profileR.status === "fulfilled" ? profileR.value : null;
  const role    = roleR.status    === "fulfilled" ? roleR.value    : null;

  const nickname = profile?.nickname ?? user?.email?.split("@")[0] ?? "fan";
  const badge    = "🥉"; // default badge; real rank system can enrich later
  const adminUser = checkIsAdmin(role);

  const backHref = teamSlug ? `/${loc}/team/${teamSlug}/community` : `/${loc}/community`;
  return (
    <main className="min-h-screen bg-gray-50 pb-16">
      <PageContainer>
        <PageHeader
          title={isKo ? "글쓰기" : "Write a post"}
          back={{ href: backHref, label: teamSlug ? (isKo ? "팀 커뮤니티로" : "Back to the team board") : (isKo ? "커뮤니티로" : "Back to the community") }}
        />
        {!user ? (
          <div className="mx-auto max-w-md">
            <StateBox kind="login" title={isKo ? "로그인이 필요합니다" : "Sign in to write a post"}
              action={<>
                <a href={`/${loc}/auth/login`} className={btnPrimary}>{isKo ? "로그인" : "Sign in"}</a>
                <a href={`/${loc}/auth/signup`} className={btnSecondary}>{isKo ? "회원가입" : "Create account"}</a>
              </>}>
              {isKo ? "KickVista 커뮤니티에 글을 쓰려면 로그인하세요." : "Sign in to share your football views with the community."}
            </StateBox>
          </div>
        ) : (
          <WritePostForm
            locale={loc}
            userNickname={nickname}
            userBadge={badge}
            teamSlug={teamSlug}
            leagueSlug={leagueSlug}
            backHref={teamSlug ? `/${loc}/team/${teamSlug}/community` : undefined}
            isAdmin={adminUser}
            initialCategory={initialCategory}
          />
        )}
      </PageContainer>
    </main>
  );
}
