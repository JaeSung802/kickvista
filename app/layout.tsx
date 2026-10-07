import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Script from "next/script";
import { getAdsenseClientId } from "@/lib/ads/config";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.kickvista.com";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "KickVista – Football Intelligence Hub",
  description: "Live football scores, standings & AI match analysis for all major leagues.",
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true },
  },
  verification: {
    google: "RguPr1rYN-xo1OAK04JGqOUesD3AMwK0EWWRD2wBWJ4",
  },
};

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
export default function RootLayout({ children }: { children: React.ReactNode }) {
  const adsenseClientId = getAdsenseClientId();

  return (
    <html>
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
        {children}
      </body>
    </html>
  );
}
