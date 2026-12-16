/**
 * /[locale]/team/[slug]/community — retired 2026-12-16. Posts are not tagged by club yet, so this "team board" showed
 * the whole community under a club's name. Old links go to the community list (category and sort kept).
 */
import { notFound, permanentRedirect } from "next/navigation";
import { isValidLocale } from "@/lib/i18n";

export default async function TeamCommunityRedirect({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<{ category?: string | string[]; sort?: string | string[] }>;
}) {
  const { locale } = await params;
  if (!isValidLocale(locale)) notFound();
  const sp = await searchParams;
  const q = new URLSearchParams();
  for (const key of ["category", "sort"] as const) {
    const v = Array.isArray(sp[key]) ? sp[key][0] : sp[key];
    if (v) q.set(key, v);
  }
  const qs = q.toString();
  permanentRedirect(`/${locale}/community${qs ? `?${qs}` : ""}`);
}
