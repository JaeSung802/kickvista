// Any path under /ko or /en that no route matches → the locale 404 (with the site header), not the bare root 404.
import { notFound } from "next/navigation";
import { notFoundMetadata } from "@/lib/seo/metadata";
import type { Locale } from "@/lib/i18n";

// #62: the 404 view cannot set its own title, so the tab title is set here, in the URL's language.
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return notFoundMetadata((locale === "en" ? "en" : "ko") as Locale);
}

export default function UnknownLocalePath() {
  notFound();
}
