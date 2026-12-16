"use client";

import { CommentIcon, EyeIcon, PinIcon, ThumbUpIcon } from "@/components/ui/icons";
import { MemberName, UserAvatar, TeamTag, TitleBadge } from "@/components/ui/UserAvatar";
import type { PostListItem } from "@/lib/community/actions";
import { authorLabel } from "@/lib/community/types";

export interface PostCardProps {
  post: PostListItem;
  href: string;
  /** Computed on the server (a clock read here would differ between server and browser). */
  timeAgo: string;
  category: { labelEn: string; labelKo: string };
  isKo: boolean;
  /** News-bot post (see lib/community/newsbot.ts) — shows an "AI summary" badge. */
  aiSummary?: boolean;
}

/** One post in a list card (the parent draws the card and the dividers): title first, then who and how active it is. */
export default function PostCard({ post, href, timeAgo, category, isKo, aiSummary }: PostCardProps) {
  return (
    <a
      href={href}
      className="group flex gap-4 px-4 py-4 no-underline transition-colors hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600 sm:px-5"
    >
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold">
          {post.isPinned && <span className="inline-flex items-center gap-0.5 text-emerald-700"><PinIcon className="h-3 w-3" />{isKo ? "고정" : "Pinned"}</span>}
          {post.isHot && <span className="text-red-600">{isKo ? "인기" : "Hot"}</span>}
          {aiSummary && <span data-ai-summary="" className="text-indigo-700">{isKo ? "AI 요약" : "AI summary"}</span>}
          <span className="text-gray-500">{isKo ? category.labelKo : category.labelEn}</span>
        </div>

        <h3 className="line-clamp-2 break-words text-base font-bold leading-snug tracking-tight text-gray-900 group-hover:text-emerald-700">{post.title}</h3>
        <p className="mt-1 line-clamp-1 text-[13px] leading-relaxed text-gray-500 sm:line-clamp-2">{post.preview}</p>

        <div className="mt-3 flex items-center justify-between gap-3 text-xs text-gray-500">
          <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5">
            <UserAvatar name={authorLabel(post.authorName, isKo)} avatar={post.authorAvatar} border={post.authorBorder} size={22} />
            <span className="truncate font-semibold text-gray-700"><MemberName name={authorLabel(post.authorName, isKo)} look={post.authorNameStyle} /></span>
            <TeamTag team={post.authorTeam} isKo={isKo} />
            <TitleBadge title={post.authorTitle} isKo={isKo} />
            <span className="shrink-0">{timeAgo}</span>
          </span>
          <span className="flex shrink-0 gap-3 tabular-nums">
            <span className="flex items-center gap-1"><ThumbUpIcon /><span className="sr-only">{isKo ? "추천 " : "likes "}</span>{post.likeCount}</span>
            <span className="flex items-center gap-1"><CommentIcon /><span className="sr-only">{isKo ? "댓글 " : "comments "}</span>{post.commentCount}</span>
            <span className="hidden items-center gap-1 sm:flex"><EyeIcon /><span className="sr-only">{isKo ? "조회 " : "views "}</span>{post.viewCount.toLocaleString()}</span>
          </span>
        </div>
      </div>

      {post.imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={post.imageUrl}
          alt=""
          className="h-[72px] w-[72px] shrink-0 self-start rounded-xl object-cover sm:h-[88px] sm:w-[120px]"
          loading="lazy"
          onError={(e) => { e.currentTarget.style.display = "none"; }}
        />
      )}
    </a>
  );
}
