import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import AdAnchor from "@/components/ads/AdAnchor";
import MobileBottomNav from "@/components/layout/MobileBottomNav";
import { getDictionary, isValidLocale, type Locale } from "@/lib/i18n";
import { NOT_FOUND_TEXT, SITE_NAME, pageTitle } from "@/lib/seo/metadata";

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
    // #62: one format for every tab — "<page name> | KickVista". Every page (home included) sets its own title, so this
    // default is only what a 404 sends first: Next streams the page's metadata, and for a notFound() page the first
    // HTML has the layout title until the 404 title (e.g. "팀을 찾을 수 없습니다 | KickVista") arrives.
    title: {
      default: pageTitle(isKo ? "ko" : "en", NOT_FOUND_TEXT.page[isKo ? "ko" : "en"]),
      template: `%s | ${SITE_NAME}`,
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

  // No cookies / session here: the shared layout must stay request-independent so public pages can be cached
  // (Vercel Fluid Active CPU). The Navbar loads the signed-in user in the browser via /api/me.
  await getDictionary(locale as Locale);

  return (
    <>
      <Navbar locale={locale as Locale} />
      {/*
       * No fixed bottom padding here: AdAnchor reserves its own measured height
       * after the footer, so it never covers the footer or the last content.
       */}
      <div className="bg-gray-50 min-h-screen">
        {children}
      </div>
      <Footer locale={locale as Locale} />
      {/* Mobile sticky anchor ad — reads NEXT_PUBLIC_ADSENSE_SLOT_ANCHOR internally; sits above the bottom nav */}
      <AdAnchor />
      {/* Mobile bottom navigation (below md) — reserves its own measured height */}
      <MobileBottomNav locale={locale as Locale} />
    </>
  );
}
