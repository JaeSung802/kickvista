"use client";

import { CommentIcon, EyeIcon, PinIcon } from "@/components/ui/icons";

/** Only the labels are used: categories render as one neutral chip (colour per category was dropped in the restyle). */
interface Category {
  labelEn: string;
  labelKo: string;
}

export interface PostCardProps {
  href: string;
  title: string;
  preview: string;
  timeAgo: string;
  category: Category;
  isPinned?: boolean;
  isHot?: boolean;
  authorName: string;
  authorBadge: string;
  rankColor: string;
  upvotes: number;
  comments: number;
  views: number;
  isKo: boolean;
  imageUrl?: string | null;
  /** News-bot post (see lib/community/newsbot.ts) — shows an "AI summary" badge. */
  aiSummary?: boolean;
}

export default function PostCard({
  href, title, preview, timeAgo, category,
  isPinned, isHot, authorName, authorBadge,
  rankColor, upvotes, comments, views, isKo, imageUrl, aiSummary,
}: PostCardProps) {
  return (
    <a
      href={href}
      // A row inside a list card (the parent draws the card and the dividers)
      className="block px-4 sm:px-5 py-4 hover:bg-gray-50 transition-colors no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600"
    >

      <div className="flex gap-3">
        {/* Text content */}
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
            <div className="flex items-center gap-1.5 flex-wrap">
              {isPinned && (
                <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-emerald-700 bg-emerald-50 rounded-md px-1.5 py-0.5">
                  <PinIcon className="h-3 w-3" />{isKo ? "고정" : "Pinned"}
                </span>
              )}
              {isHot && (
                <span className="text-[11px] font-bold text-red-600 bg-red-50 rounded-md px-1.5 py-0.5">
                  {isKo ? "인기" : "HOT"}
                </span>
              )}
              {aiSummary && (
                <span data-ai-summary="" className="text-[11px] font-bold text-indigo-700 bg-indigo-50 rounded-md px-1.5 py-0.5">
                  {isKo ? "AI 요약" : "AI summary"}
                </span>
              )}
              <span className="text-[11px] font-semibold rounded-md px-1.5 py-0.5 bg-gray-100 text-gray-600">
                {isKo ? category.labelKo : category.labelEn}
              </span>
            </div>
            <span className="text-xs text-gray-400">{timeAgo}</span>
          </div>

          <h3 className="text-[15px] font-semibold text-gray-900 leading-snug mb-1">
            {title}
          </h3>

          <p className="text-[13px] text-gray-500 leading-relaxed mb-3 line-clamp-2">
            {preview}
          </p>

          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-1.5">
              <span
                className="w-5 h-5 rounded-full bg-gray-100 inline-flex items-center justify-center text-xs shrink-0"
                style={{ border: `1.5px solid ${rankColor}` }}
              >
                {authorBadge}
              </span>
              <span className="text-xs font-medium text-gray-700">{authorName}</span>
            </div>
            <div className="flex gap-3 text-xs text-gray-400 tabular-nums">
              <span><span aria-hidden="true">▲ </span><span className="sr-only">{isKo ? "추천 " : "upvotes "}</span>{upvotes}</span>
              <span className="flex items-center gap-1"><CommentIcon className="h-3 w-3" /><span className="sr-only">{isKo ? "댓글 " : "comments "}</span>{comments}</span>
              <span className="flex items-center gap-1"><EyeIcon className="h-3 w-3" /><span className="sr-only">{isKo ? "조회 " : "views "}</span>{views.toLocaleString()}</span>
            </div>
          </div>
        </div>

        {/* Thumbnail */}
        {imageUrl && (
          <div className="shrink-0 self-start mt-1">
            <img
              src={imageUrl}
              alt=""
              className="w-20 h-16 object-cover rounded-xl"
              loading="lazy"
              onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }}
            />
          </div>
        )}
      </div>
    </a>
  );
}
