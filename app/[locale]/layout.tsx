import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Script from "next/script";
import { notFound } from "next/navigation";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import AdAnchor from "@/components/ads/AdAnchor";
import { getAdUnit, getAdsenseClientId } from "@/lib/ads/config";
import SettlementModal from "@/components/notifications/SettlementModal";
import { getDictionary, isValidLocale, type Locale } from "@/lib/i18n";
import { getServerUser, getServerProfile } from "@/lib/auth";
import { getRank } from "@/lib/ranks";
import "../globals.css";

// This is the root layout (there is no app/layout.tsx), so it owns <html>,
// <body>, global CSS and fonts — and can set <html lang> from the URL locale.
const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.kickvista.com";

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
    // Site-wide fields formerly exported from app/layout.tsx
    metadataBase: new URL(SITE_URL),
    robots: {
      index: true,
      follow: true,
      googleBot: { index: true, follow: true },
    },
    verification: {
      google: "RguPr1rYN-xo1OAK04JGqOUesD3AMwK0EWWRD2wBWJ4",
    },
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

  /**
   * The AdSense script loads only when `getAdsenseClientId()` resolves — i.e.
   * a production deployment with ADSENSE_ENABLED="true" and a valid
   * NEXT_PUBLIC_ADSENSE_ID (see `lib/ads/config.ts`). Dev, local QA and
   * Vercel Preview never request it. Rendered once here, in the root layout,
   * with a fixed `id`, so the app never loads it twice.
   *
   * strategy="afterInteractive" loads the script after Next.js hydration so
   * it never blocks the critical rendering path or First Contentful Paint.
   */
  const adsenseClientId = getAdsenseClientId();

  return (
    <html lang={locale}>
      <head>
        {adsenseClientId && (
          <Script
            id="adsense-init"
            async
            src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${adsenseClientId}`}
            crossOrigin="anonymous"
            strategy="afterInteractive"
          />
        )}
      </head>
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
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
      </body>
    </html>
  );
}
