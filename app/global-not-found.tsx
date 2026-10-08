import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import LocalizedNotFound from "@/components/common/LocalizedNotFound";
import "./globals.css";

// Rendered for URLs that match no route (enabled by experimental.globalNotFound).
// It sits outside the locale root layout, so it owns <html>/<body>; the URL
// locale is unknown here, so the document is declared English and the
// Korean sentence carries its own lang="ko".
const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "404 – KickVista",
};

export default function GlobalNotFound() {
  return (
    <html lang="en">
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased flex min-h-screen items-center bg-gray-50`}>
        <LocalizedNotFound />
      </body>
    </html>
  );
}
