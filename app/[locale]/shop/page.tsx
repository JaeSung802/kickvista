import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isValidLocale, type Locale } from "@/lib/i18n";
import { buildMetadata } from "@/lib/seo/metadata";
import { getServerUser, getServerProfile } from "@/lib/auth";
import PointShop from "@/components/profile/PointShop";
import { PageContainer, PageHeader, StateBox, btnPrimary, btnSecondary } from "@/components/ui/kv";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!isValidLocale(locale)) return {};
  const isKo = locale === "ko";
  return buildMetadata({
    locale: locale as Locale,
    title: isKo ? "포인트 상점" : "Point Shop",
    description: isKo ? "출석으로 모은 포인트로 캐릭터, 프레임, 프로필 카드, 닉네임, 칭호를 꾸며 보세요." : "Use your check-in points for your character, frames, profile cards, nickname colours and titles.",
    path: "/shop",
    noIndex: true,
  });
}

export default async function ShopPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isValidLocale(locale)) notFound();
  const loc = locale as Locale;
  const isKo = loc === "ko";
  const user = await getServerUser();
  const profile = user ? await getServerProfile(user.id) : null;

  return (
    <main className="min-h-[70vh] bg-gray-50 pb-16">
      <PageContainer>
        <PageHeader
          title={isKo ? "포인트 상점" : "Point Shop"}
          description={isKo ? "출석 포인트로 내 캐릭터와 프로필을 꾸며 보세요." : "Spend your check-in points on your character and how you look in the community."}
          actions={<a href={`/${loc}/attendance`} className={btnSecondary}>{isKo ? "출석하고 포인트 모으기" : "Earn points by checking in"}</a>}
        />
        {!user ? (
          <div className="mx-auto max-w-md">
            <StateBox kind="login" title={isKo ? "로그인이 필요합니다" : "Sign in to use the shop"}
              action={<>
                <a href={`/${loc}/auth/login`} className={btnPrimary}>{isKo ? "로그인" : "Sign in"}</a>
                <a href={`/${loc}/auth/signup`} className={btnSecondary}>{isKo ? "회원가입" : "Create account"}</a>
              </>}>
              {isKo ? "매일 출석하면 포인트가 쌓이고, 그 포인트로 프로필을 꾸밀 수 있습니다." : "Check in daily to earn points, then use them on your profile."}
            </StateBox>
          </div>
        ) : (
          <PointShop locale={loc} nickname={profile?.nickname ?? user.email?.split("@")[0] ?? "fan"} />
        )}
      </PageContainer>
    </main>
  );
}
