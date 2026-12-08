/**
 * /[locale]/community/latest — retired (redesign 전면 개편, REDESIGN-WORKLOG "삭제·통합").
 * The main list /community already has categories, the latest / latest / trending sort and paging in its URL;
 * this older page duplicated it with its own layout.
 * Old links keep working: they are sent to the same list with that sort (and the category, which /community validates).
 */
import { notFound, permanentRedirect } from "next/navigation";
import { isValidLocale } from "@/lib/i18n";

export default async function CommunityLatestRedirect({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ category?: string | string[] }>;
}) {
  const { locale } = await params;
  if (!isValidLocale(locale)) notFound();
  const sp = await searchParams;
  const category = Array.isArray(sp.category) ? sp.category[0] : sp.category;
  const q = new URLSearchParams();
  if (category) q.set("category", category);
  q.set("sort", "latest");
  const qs = q.toString();
  permanentRedirect(`/${locale}/community${qs ? `?${qs}` : ""}`);
}
