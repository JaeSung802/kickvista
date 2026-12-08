/**
 * /[locale]/profile — retired (redesign 전면 개편, REDESIGN-WORKLOG "삭제·통합").
 * The old page showed a hard-coded sample user (nickname, points, posts, comments) as if it were the visitor's
 * profile and duplicated /mypage, which reads the real account. Nothing links here any more; old bookmarks are
 * sent to /mypage (which asks to sign in when needed). /api/profile/shop is a separate route and is unchanged.
 */
import { notFound, permanentRedirect } from "next/navigation";
import { isValidLocale } from "@/lib/i18n";

export default async function ProfileRedirect({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isValidLocale(locale)) notFound();
  permanentRedirect(`/${locale}/mypage`);
}
