"use client";

/**
 * Star toggle for a team or league, saved in this browser only (lib/favorites.ts).
 * Before the browser storage is read (server render / first paint) the button is shown neutral and disabled,
 * so the server HTML and the first client render match. A failed save is announced instead of failing silently.
 */
import { useEffect, useState } from "react";
import { isFavorite, readFavorites, subscribeFavorites, toggleFavorite, type FavoriteKind } from "@/lib/favorites";

export default function FavoriteButton({ kind, slug, name, locale, className = "" }: {
  kind: FavoriteKind; slug: string; name: string; locale: "ko" | "en"; className?: string;
}) {
  const isKo = locale === "ko";
  const [on, setOn] = useState<boolean | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const sync = () => setOn(isFavorite(readFavorites(), kind, slug));
    sync();
    return subscribeFavorites(sync);
  }, [kind, slug]);

  const label = on
    ? (isKo ? `즐겨찾기 해제: ${name}` : `Remove from favourites: ${name}`)
    : (isKo ? `즐겨찾기에 추가: ${name}` : `Add to favourites: ${name}`);

  return (
    <span className={`inline-flex flex-col items-start gap-1 ${className}`}>
      <button
        type="button"
        data-favorite-toggle={kind}
        aria-pressed={on === true}
        aria-label={label}
        title={label}
        disabled={on === null}
        onClick={() => {
          const next = toggleFavorite(kind, slug);
          setFailed(next === null);
          if (next) setOn(isFavorite(next, kind, slug));
        }}
        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1 disabled:opacity-50 ${
          on ? "border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100" : "border-gray-200 bg-white text-gray-600 hover:border-amber-300 hover:text-amber-700"
        }`}
      >
        <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinejoin="round" d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9L12 3.5z" />
        </svg>
        <span>{on ? (isKo ? "즐겨찾기됨" : "Favourite") : (isKo ? "즐겨찾기" : "Favourite")}</span>
      </button>
      <span role="status" aria-live="polite" className="text-[11px] text-red-600">
        {failed ? (isKo ? "이 브라우저에 저장하지 못했습니다." : "Could not save in this browser.") : ""}
      </span>
    </span>
  );
}
