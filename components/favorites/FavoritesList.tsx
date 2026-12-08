"use client";

/**
 * Lists the favourites saved in this browser (lib/favorites.ts) with links and remove buttons.
 * Names come from the maps the server page passes (app data), not from storage.
 */
import { useEffect, useState } from "react";
import { readFavorites, subscribeFavorites, toggleFavorite, type Favorites, type FavoriteKind } from "@/lib/favorites";

export interface FavoriteNames {
  teams: Record<string, { name: string; league: string }>;
  leagues: Record<string, { name: string; country: string; flag: string }>;
}

export default function FavoritesList({ locale, names }: { locale: "ko" | "en"; names: FavoriteNames }) {
  const isKo = locale === "ko";
  const [fav, setFav] = useState<Favorites | null>(null);
  const [storageOk, setStorageOk] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const sync = () => {
      let ok = true;
      try { window.localStorage.getItem("kv:favorites:probe"); } catch { ok = false; }
      setStorageOk(ok);
      setFav(readFavorites());
    };
    sync();
    return subscribeFavorites(sync);
  }, []);

  if (fav === null) {
    return <p role="status" className="py-10 text-center text-sm text-gray-400">{isKo ? "즐겨찾기를 불러오는 중…" : "Loading favourites…"}</p>;
  }
  if (!storageOk) {
    return (
      <p role="alert" data-favorites-state="unavailable" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
        {isKo ? "이 브라우저에서는 저장 공간을 사용할 수 없어 즐겨찾기를 저장하거나 불러올 수 없습니다." : "This browser does not allow local storage, so favourites cannot be saved or loaded."}
      </p>
    );
  }

  const remove = (kind: FavoriteKind, slug: string) => { const next = toggleFavorite(kind, slug); setFailed(next === null); if (next) setFav(next); };
  const empty = fav.teams.length + fav.leagues.length === 0;

  if (empty) {
    return (
      <div data-favorites-state="empty" className="flex flex-col items-center gap-3 rounded-xl border border-gray-200 bg-white px-4 py-10 text-center">
        <p className="text-sm text-gray-600">{isKo ? "저장한 팀이나 리그가 없습니다." : "No favourite teams or leagues yet."}</p>
        <p className="text-xs text-gray-400">{isKo ? "팀·리그 화면의 ☆ 즐겨찾기 버튼으로 추가할 수 있습니다." : "Use the ☆ Favourite button on a team or league page."}</p>
        <div className="flex gap-2">
          <a href={`/${locale}/leagues`} className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:border-emerald-300 hover:text-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">{isKo ? "리그 보기" : "Browse leagues"}</a>
          <a href={`/${locale}/search`} className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:border-emerald-300 hover:text-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">{isKo ? "팀 검색" : "Search teams"}</a>
        </div>
      </div>
    );
  }

  const row = (kind: FavoriteKind, slug: string, title: string, sub: string, href: string | null) => (
    <li key={`${kind}:${slug}`} data-favorite-item={kind} className="flex items-center gap-3 px-4 py-3">
      {href ? (
        <a href={href} className="min-w-0 flex-1 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">
          <span className="block truncate text-sm font-semibold text-gray-900">{title}</span>
          <span className="block truncate text-xs text-gray-400">{sub}</span>
        </a>
      ) : (
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-gray-500">{title}</span>
          <span className="block truncate text-xs text-gray-400">{sub}</span>
        </span>
      )}
      <button
        type="button"
        onClick={() => remove(kind, slug)}
        aria-label={isKo ? `즐겨찾기 해제: ${title}` : `Remove from favourites: ${title}`}
        className="shrink-0 rounded-lg border border-gray-200 px-2.5 py-1 text-xs font-semibold text-gray-500 hover:border-red-200 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
      >
        {isKo ? "해제" : "Remove"}
      </button>
    </li>
  );

  const unknown = isKo ? "더 이상 지원하지 않는 항목" : "No longer available";
  return (
    <div className="flex flex-col gap-6">
      <span role="status" aria-live="polite" className="text-xs text-red-600">{failed ? (isKo ? "이 브라우저에 저장하지 못했습니다." : "Could not save in this browser.") : ""}</span>
      {fav.leagues.length > 0 && (
        <section aria-labelledby="fav-leagues">
          <h2 id="fav-leagues" className="mb-2 text-xs font-bold text-gray-500">{isKo ? `리그 ${fav.leagues.length}` : `Leagues ${fav.leagues.length}`}</h2>
          <ul className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-200 bg-white">
            {fav.leagues.map((s) => { const l = names.leagues[s]; return row("league", s, l ? `${l.flag} ${l.name}` : s, l ? l.country : unknown, l ? `/${locale}/league/${s}` : null); })}
          </ul>
        </section>
      )}
      {fav.teams.length > 0 && (
        <section aria-labelledby="fav-teams">
          <h2 id="fav-teams" className="mb-2 text-xs font-bold text-gray-500">{isKo ? `팀 ${fav.teams.length}` : `Teams ${fav.teams.length}`}</h2>
          <ul className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-200 bg-white">
            {fav.teams.map((s) => { const t = names.teams[s]; return row("team", s, t ? t.name : s, t ? t.league : unknown, t ? `/${locale}/team/${s}` : null); })}
          </ul>
        </section>
      )}
    </div>
  );
}
