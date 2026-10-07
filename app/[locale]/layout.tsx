import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import AdAnchor from "@/components/ads/AdAnchor";
import { getAdUnit } from "@/lib/ads/config";
import SettlementModal from "@/components/notifications/SettlementModal";
import { getDictionary, isValidLocale, type Locale } from "@/lib/i18n";
import { getServerUser, getServerProfile } from "@/lib/auth";
import { getRank } from "@/lib/ranks";

export async function generateStaticParams() {
  return [{ locale: "ko" }, { locale: "en" }];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const isKo = locale === "ko";
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.kickvista.com";
  return {
    title: {
      default: isKo ? "킥비스타 – 축구 인텔리전스 허브" : "KickVista – Football Intelligence Hub",
      template: isKo ? "%s | 킥비스타" : "%s | KickVista",
    },
    description: isKo
      ? "라이브 스코어, 순위표, AI 경기 분석 — 모든 주요 리그를 한 곳에서"
      : "Live scores, standings & AI match analysis for Premier League, La Liga, Bundesliga, Serie A, and more.",
    icons: {
      icon: "/icon.svg",
      apple: "/apple-touch-icon.png",
    },
    openGraph: {
      siteName: "KickVista",
      images: [{ url: `${baseUrl}/og-default.png`, width: 1200, height: 630 }],
    },
    twitter: {
      card: "summary_large_image",
      images: [`${baseUrl}/og-default.png`],
    },
  };
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isValidLocale(locale)) notFound();

  // Run getDictionary and getServerUser in parallel — neither depends on the other
  const [, supabaseUser] = await Promise.all([
    getDictionary(locale as Locale),
    getServerUser(),
  ]);
  let navUser: {
    nickname: string;
    points: number;
    rankBadge: string;
    avatarUrl?: string;
    avatarBorderColor?: string;
    titleBadge?: string;
  } | null = null;

  if (supabaseUser) {
    const profile = await getServerProfile(supabaseUser.id);
    if (profile) {
      const rank = getRank(profile.total_points);
      navUser = {
        nickname: profile.nickname,
        points: profile.total_points,
        rankBadge: rank.badge,
        avatarUrl: profile.avatar_url ?? undefined,
        avatarBorderColor: profile.avatar_border_color ?? undefined,
        titleBadge: profile.title_badge ?? undefined,
      };
    }
  }

  // null unless production + ADSENSE_ENABLED + valid client/anchor slot IDs
  const anchorAd = getAdUnit("anchor");

  return (
    <>
      <Navbar locale={locale as Locale} user={navUser} />
      {/*
       * pb-14 md:pb-0 — reserves 56px at the bottom on mobile so the sticky
       * AdAnchor never covers the last line of body content or the footer.
       * Only when the anchor actually renders; on desktop it is hidden, so
       * no padding is needed.
       */}
      <div className={`bg-gray-50 min-h-screen${anchorAd ? " pb-14 md:pb-0" : ""}`}>
        {children}
      </div>
      <Footer locale={locale as Locale} />
      {/* Settlement notification — renders null on server, checks for wins on client */}
      {supabaseUser && <SettlementModal locale={locale as Locale} />}
      {/* Mobile sticky anchor ad — NEXT_PUBLIC_ADSENSE_SLOT_ANCHOR, resolved above */}
      {anchorAd && <AdAnchor unit={anchorAd} />}
    </>
  );
}
