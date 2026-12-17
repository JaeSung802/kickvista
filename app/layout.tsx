import type { Metadata } from "next";
import { Barlow_Condensed, Geist_Mono } from "next/font/google";
// Korean + Latin UI font, self-hosted; unicode-range subsets so a page downloads only the glyph chunks it uses
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import Script from "next/script";
import "./globals.css";
import { NOT_FOUND_TEXT } from "@/lib/seo/metadata";
import RootHtml from "@/components/layout/RootHtml";

const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
// Scoreboard numerals (scores, kick-off times) — free OFL face, self-hosted by next/font
const barlow = Barlow_Condensed({ variable: "--font-barlow-condensed", subsets: ["latin"], weight: ["600", "700"] });

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.kickvista.com";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  // #62: every /ko and /en page sets its own title, and "/" redirects — so this root title is only seen on the root
  // 404 (e.g. /nope), whose view shows Korean and English together (no locale in the URL)
  title: `${NOT_FOUND_TEXT.page.ko} · ${NOT_FOUND_TEXT.page.en} | KickVista`,
  description: "Live football scores, standings & transfers for all major leagues.",
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true },
  },
  verification: {
    google: "RguPr1rYN-xo1OAK04JGqOUesD3AMwK0EWWRD2wBWJ4",
    other: { "naver-site-verification": "a1971756983f3eff2cc10b5f981f1efb06408e90" },
  },
};

/**
 * AdSense publisher ID is read at build time from NEXT_PUBLIC_ADSENSE_ID.
 * In development (env var absent) the script is never loaded. Ad units also
 * need a real slot ID each (lib/ads/config.ts) and render nothing without one.
 *
 * strategy="afterInteractive" loads the script after Next.js hydration so
 * it never blocks the critical rendering path or First Contentful Paint.
 */
const ADSENSE_ID = process.env.NEXT_PUBLIC_ADSENSE_ID;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // #64: <html lang="ko|en"> from the URL locale (RootHtml); still the only <html>/<body> in the document
    <RootHtml>
      <head>
        {ADSENSE_ID && (
          <Script
            id="adsense-init"
            async
            src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_ID}`}
            crossOrigin="anonymous"
            strategy="afterInteractive"
          />
        )}
      </head>
      <body className={`${geistMono.variable} ${barlow.variable} antialiased`}>
        {children}
      </body>
    </RootHtml>
  );
}
