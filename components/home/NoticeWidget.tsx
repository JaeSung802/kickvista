import type { Locale } from "@/lib/i18n";
import { ChevronRightIcon, PinIcon } from "@/components/ui/icons";
import { listNotices } from "@/lib/community/actions";
import { isSupabaseReadError } from "@/lib/supabase/errors";

interface NoticeWidgetProps {
  locale: Locale;
}

// Returns true if a date string is within the last 48 hours
function isNew(dateStr: string): boolean {
  return Date.now() - new Date(dateStr).getTime() < 48 * 60 * 60 * 1000;
}

export default async function NoticeWidget({ locale }: NoticeWidgetProps) {
  const isKo = locale === "ko";
  // A failed read is not "no notices": the widget says so (only this box; the rest of the home page is unaffected).
  let notices: Awaited<ReturnType<typeof listNotices>> = [];
  let failed = false;
  try {
    notices = await listNotices(3);
  } catch (e) {
    if (!isSupabaseReadError(e)) throw e; // only an identified read failure becomes the box's "could not load"
    failed = true;
  }

  const t = {
    heading:  isKo ? "공지사항" : "Notice",
    readMore: isKo ? "전체 보기" : "View All",
    newLabel: isKo ? "새글" : "New",
    empty:    isKo ? "공지사항이 없습니다." : "No announcements yet.",
  };

  return (
    <div className="card overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-5 pt-4 pb-2">
        <h3 className="text-[13px] font-bold text-gray-900">{t.heading}</h3>
        <a
          href={`/${locale}/notice`}
          className="tap flex items-center gap-0.5 text-xs font-medium text-gray-500 hover:text-gray-900 transition-colors"
        >
          {t.readMore}
          <ChevronRightIcon />
        </a>
      </div>

      {/* Notice rows */}
      <div className="pb-2">
        {failed ? (
          <div role="alert" data-notice-state="error" className="flex flex-wrap items-center justify-between gap-2 px-5 py-4">
            <p className="text-sm text-gray-700">{isKo ? "공지사항을 불러오지 못했습니다." : "Could not load the announcements."}</p>
            {/* retry = the user reloads the home page; no automatic request */}
            <a href={`/${locale}`} className="rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-xs font-semibold text-gray-700 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">{isKo ? "다시 시도" : "Try again"}</a>
          </div>
        ) : notices.length === 0 ? (
          <p data-notice-state="empty" className="px-5 py-3 text-sm text-gray-500">{t.empty}</p>
        ) : (
          notices.map((notice) => (
            <a
              key={notice.id}
              href={`/${locale}/community/post/${notice.id}`}
              className="flex items-center gap-2 px-5 py-2.5 hover:bg-gray-50 transition-colors"
            >
              {/* Pin indicator */}
              {notice.isPinned && (
                <span className="shrink-0 text-gray-400" title={isKo ? "고정" : "Pinned"}>
                  <PinIcon /><span className="sr-only">{isKo ? "고정" : "Pinned"}</span>
                </span>
              )}

              {/* New badge */}
              {isNew(notice.createdAt) && (
                <span className="shrink-0 inline-flex items-center px-1.5 py-0.5 rounded text-xs font-bold bg-emerald-50 text-emerald-700">
                  {t.newLabel}
                </span>
              )}

              {/* Title */}
              <span className="flex-1 text-sm font-medium text-gray-800 line-clamp-1 min-w-0">
                {notice.title}
              </span>
            </a>
          ))
        )}
      </div>
    </div>
  );
}
