import { notFound } from "next/navigation";
import { PinIcon } from "@/components/ui/icons";
import type { Metadata } from "next";
import { isValidLocale, type Locale } from "@/lib/i18n";
import { listNotices } from "@/lib/community/actions";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import NoticeWriteButton from "@/components/community/NoticeWriteButton";
import { isSupabaseReadError } from "@/lib/supabase/errors";
import { PageHeader, StateBox } from "@/components/ui/kv";

// Cached (ISR). Writing, editing or deleting a post revalidates it (lib/community/actions); the admin-only
// write button is decided in the browser (NoticeWriteButton).
export const revalidate = 300;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const isKo = locale === "ko";
  return {
    title: isKo ? "공지사항" : "Notice",
    description: isKo
      ? "KickVista 공식 공지사항을 확인하세요."
      : "Stay up to date with official KickVista announcements.",
  };
}

// Returns true if a date string is within the last 48 hours
function isNew(dateStr: string): boolean {
  return Date.now() - new Date(dateStr).getTime() < 48 * 60 * 60 * 1000;
}

function formatDate(dateStr: string, locale: Locale): string {
  return new Date(dateStr).toLocaleDateString(
    locale === "ko" ? "ko-KR" : "en-GB",
    { year: "numeric", month: "2-digit", day: "2-digit" }
  );
}

export default async function NoticePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isValidLocale(locale)) notFound();
  const loc = locale as Locale;
  const isKo = loc === "ko";

  let notices: Awaited<ReturnType<typeof listNotices>> = [];
  let failed = false;
  try {
    notices = await listNotices(50);
  } catch (e) {
    // At runtime a failed read throws → error page, which ISR does not cache (a revalidation failure keeps the last
    // good page). This page is also built ahead (next build), where a throw would fail the whole deploy: there the
    // error state is cached instead, until the first revalidation.
    if (process.env.NEXT_PHASE !== PHASE_PRODUCTION_BUILD || !isSupabaseReadError(e)) throw e;
    failed = true;
  }

  const t = {
    heading:    isKo ? "공지사항" : "Notice",
    no:         isKo ? "번호" : "No.",
    title:      isKo ? "제목" : "Title",
    date:       isKo ? "작성일" : "Date",
    views:      isKo ? "조회" : "Views",
    pinned:     isKo ? "고정" : "Pinned",
    newLabel:   isKo ? "새글" : "New",
    empty:      isKo ? "등록된 공지사항이 없습니다." : "No announcements yet.",
    writeBtn:   isKo ? "공지 작성" : "Write Notice",
  };

  return (
    <main className="min-h-screen bg-gray-50">
      <div className="mx-auto w-full max-w-4xl px-4 pb-16 sm:px-6 lg:px-8">
        <PageHeader
          title={t.heading}
          description={isKo ? "KickVista 운영 소식과 서비스 변경 안내입니다." : "KickVista service news and changes."}
          actions={<NoticeWriteButton locale={loc} label={t.writeBtn} />}
        />

        {/* Table */}
        <div className="card overflow-hidden">
          {failed ? (
            <StateBox kind="error" title={isKo ? "공지사항을 불러오지 못했습니다" : "Could not load the announcements"}>
              {isKo ? "잠시 후 다시 시도해 주세요." : "Please try again in a moment."}
            </StateBox>
          ) : notices.length === 0 ? (
            <StateBox kind="empty" title={t.empty} />
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100">
                  <th className="py-3 px-4 text-left font-semibold text-gray-500 w-16 hidden sm:table-cell">
                    {t.no}
                  </th>
                  <th className="py-3 px-4 text-left font-semibold text-gray-500">
                    {t.title}
                  </th>
                  <th className="py-3 px-4 text-right font-semibold text-gray-500 w-20 hidden sm:table-cell">
                    {t.views}
                  </th>
                  <th className="py-3 px-4 text-right font-semibold text-gray-500 w-36 hidden sm:table-cell">
                    {t.date}
                  </th>
                </tr>
              </thead>
              <tbody>
                {notices.map((notice, idx) => (
                  <tr
                    key={notice.id}
                    className="border-b border-gray-100 last:border-0 hover:bg-gray-50 transition-colors"
                  >
                    {/* Row number — pinned rows show pin icon */}
                    <td className="py-3 px-4 text-gray-400 text-center hidden sm:table-cell">
                      {notice.isPinned ? (
                        <span title={t.pinned} className="inline-flex text-emerald-600"><PinIcon /><span className="sr-only">{t.pinned}</span></span>
                      ) : (
                        <span className="tabular-nums">{notices.length - idx}</span>
                      )}
                    </td>

                    {/* Title */}
                    <td className="py-3 px-4">
                      <a
                        href={`/${loc}/community/post/${notice.id}`}
                        className="flex items-center gap-2 text-gray-900 hover:text-emerald-700 font-medium transition-colors"
                      >
                        {isNew(notice.createdAt) && (
                          <span className="shrink-0 inline-flex items-center px-1.5 py-0.5 rounded text-xs font-bold bg-emerald-50 text-emerald-700">
                            {t.newLabel}
                          </span>
                        )}
                        <span className="line-clamp-1">{notice.title}</span>
                      </a>
                      {/* Date + views — shown below title on mobile */}
                      <p className="text-xs text-gray-400 mt-0.5 sm:hidden">
                        {formatDate(notice.createdAt, loc)} · {isKo ? "조회" : "Views"} {notice.viewCount.toLocaleString()}
                      </p>
                    </td>

                    {/* Views */}
                    <td className="py-3 px-4 text-right text-gray-400 tabular-nums text-sm hidden sm:table-cell">
                      {notice.viewCount.toLocaleString()}
                    </td>

                    {/* Date */}
                    <td className="py-3 px-4 text-right text-gray-400 tabular-nums hidden sm:table-cell">
                      {formatDate(notice.createdAt, loc)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

      </div>
    </main>
  );
}
