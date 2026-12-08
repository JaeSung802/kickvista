"use client";

// #64: <html lang> from the URL locale. app/layout.tsx is the single root layout for /ko, /en, "/" (redirect) and the
// root 404, so it gets no locale param. useParams() returns the same params during the server render and the first
// client render → the same lang in the server HTML and after hydration (no mismatch), without headers() (pages stay
// static). Paths without a locale (root 404, "/") use the default locale.
import { useParams } from "next/navigation";
import { DEFAULT_LOCALE, isValidLocale } from "@/lib/i18n";

export default function RootHtml({ children }: { children: React.ReactNode }) {
  const params = useParams<{ locale?: string }>();
  const lang = isValidLocale(params?.locale) ? params.locale : DEFAULT_LOCALE;
  return <html lang={lang}>{children}</html>;
}
