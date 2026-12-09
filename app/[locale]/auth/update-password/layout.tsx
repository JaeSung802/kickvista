// #62: this route's page is a client component (no metadata export), so its tab title lives here.
import type { Metadata } from "next";
import type { ReactNode } from "react";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: locale === "en" ? "Set New Password" : "새 비밀번호 설정" }; // + the locale layout template → "<name> | KickVista"
}

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
