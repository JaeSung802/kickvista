import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isValidLocale, type Locale } from "@/lib/i18n";
import { buildMetadata } from "@/lib/seo/metadata";
import { SUPPORTED_LEAGUES } from "@/lib/football/constants";
import { TEAM_REGISTRY } from "@/lib/football/teamRegistry";
import FavoritesList, { type FavoriteNames } from "@/components/favorites/FavoritesList";
import SavedPostsList from "@/components/favorites/SavedPostsList";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!isValidLocale(locale)) return {};
  const loc = locale as Locale;
  return buildMetadata({
    locale: loc,
    title: loc === "ko" ? "즐겨찾기" : "Favourites",
    description: loc === "ko" ? "이 브라우저에 저장한 팀과 리그" : "Teams and leagues saved in this browser",
    path: "/favorites",
    noIndex: true, // per-browser content
  });
}

/** Favourite teams and leagues saved in this browser (no account, no database). */
export default async function FavoritesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isValidLocale(locale)) notFound();
  const loc = locale as Locale;
  const isKo = loc === "ko";

  const leagueName = new Map(SUPPORTED_LEAGUES.map((l) => [l.slug, isKo ? l.nameKo : l.name] as const));
  const names: FavoriteNames = {
    teams: Object.fromEntries(Object.values(TEAM_REGISTRY).map((t) => [t.slug, { name: isKo ? t.nameKo : t.nameEn, league: leagueName.get(t.leagueSlug) ?? t.leagueSlug }])),
    leagues: Object.fromEntries(SUPPORTED_LEAGUES.map((l) => [l.slug, { name: isKo ? l.nameKo : l.name, country: isKo ? l.countryKo : l.country, flag: l.flag }])),
  };

  return (
    <main className="min-h-screen bg-gray-50">
      <div className="border-b border-gray-200 bg-white">
        <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
          <h1 className="text-2xl font-black text-gray-900">{isKo ? "즐겨찾기" : "Favourites"}</h1>
          <p className="mt-2 text-xs leading-relaxed text-gray-500" data-favorites-note="">
            {isKo
              ? "즐겨찾기는 이 브라우저에만 저장됩니다. 로그인 계정이나 다른 기기와는 동기화되지 않으며, 브라우저 데이터를 지우면 함께 사라집니다."
              : "Favourites are saved in this browser only. They are not synced with your account or other devices, and are removed when browser data is cleared."}
          </p>
        </div>
      </div>
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
        <FavoritesList locale={loc} names={names} />
        <SavedPostsList locale={loc} />
      </div>
    </main>
  );
}
