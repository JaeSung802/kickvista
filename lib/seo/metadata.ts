import type { Metadata } from "next";
import type { Locale } from "../i18n";
import type { LeagueSlug } from "../football/types";
import { LEAGUE_BY_SLUG } from "../football/constants";
import { canonicalLeagueUrl } from "../football/slugs";

const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL ?? "https://www.kickvista.com";

// ─── Core params ───────────────────────────────────────────────────────────────

interface SeoParams {
  locale: Locale;
  title?: string;
  description?: string;
  path?: string;
  imageUrl?: string;
  noIndex?: boolean;
}

// ─── Tab titles (#62) ──────────────────────────────────────────────────────────
// Every tab title is "<page name> | KickVista". The home page has no page name: it says what the service is.

export const SITE_NAME = "KickVista";

export const HOME_TITLE: Record<Locale, string> = {
  ko: "축구 라이브 스코어·순위·AI 경기 분석 | KickVista",
  en: "Football Live Scores, Standings & AI Match Analysis | KickVista",
};

/** "<page name> | KickVista" (no name → the home title). */
export function pageTitle(locale: Locale, name?: string): string {
  return name ? `${name} | ${SITE_NAME}` : HOME_TITLE[locale];
}

/**
 * Tab title of a 404 (not-found.tsx cannot export metadata): the page that calls notFound() knows the locale, so its
 * generateMetadata returns this. Texts = the headings of the matching not-found.tsx views. 404s are never indexed.
 */
export const NOT_FOUND_TEXT = {
  page:  { ko: "페이지를 찾을 수 없습니다", en: "Page not found" },
  league: { ko: "리그를 찾을 수 없습니다", en: "League not found" },
  team:  { ko: "팀을 찾을 수 없습니다", en: "Team not found" },
  post:  { ko: "게시글을 찾을 수 없습니다", en: "Post not found" },
  match: { ko: "경기를 찾을 수 없습니다", en: "Match not found" },
} as const;

export function notFoundMetadata(locale: Locale, kind: keyof typeof NOT_FOUND_TEXT = "page"): Metadata {
  return { title: { absolute: pageTitle(locale, NOT_FOUND_TEXT[kind][locale]) }, robots: { index: false, follow: false } };
}

// ─── buildMetadata ─────────────────────────────────────────────────────────────

export function buildMetadata({
  locale,
  title,
  description,
  path = "",
  imageUrl,
  noIndex = false,
}: SeoParams): Metadata {
  const siteName = SITE_NAME;
  const fullTitle = pageTitle(locale, title);
  const defaultDesc =
    locale === "ko"
      ? "라이브 스코어, 순위표, AI 경기 분석 — 모든 주요 리그를 한 곳에서"
      : "Live scores, standings & AI match analysis for Premier League, La Liga, Bundesliga, Serie A, Ligue 1 & Champions League";

  const url = `${BASE_URL}/${locale}${path}`;
  const ogImage = imageUrl ?? `${BASE_URL}/og-default.png`;

  return {
    // absolute: the locale layout's "%s | KickVista" template must not add the site name a second time
    title: { absolute: fullTitle },
    description: description ?? defaultDesc,
    metadataBase: new URL(BASE_URL),
    alternates: {
      canonical: url,
      languages: {
        ko: `${BASE_URL}/ko${path}`,
        en: `${BASE_URL}/en${path}`,
      },
    },
    openGraph: {
      title: fullTitle,
      description: description ?? defaultDesc,
      url,
      siteName,
      images: [{ url: ogImage, width: 1200, height: 630, alt: fullTitle }],
      locale: locale === "ko" ? "ko_KR" : "en_US",
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description: description ?? defaultDesc,
      images: [ogImage],
    },
    robots: noIndex
      ? { index: false, follow: false }
      : { index: true, follow: true, googleBot: { index: true, follow: true } },
  };
}

// ─── buildLeagueMetadata ──────────────────────────────────────────────────────

export type LeaguePage = "overview" | "fixtures" | "results" | "standings" | "player-stats" | "team-stats";

const LEAGUE_PAGE_NAME: Record<LeaguePage, Record<Locale, (n: string) => string>> = {
  overview:       { ko: (n) => n,                    en: (n) => n },
  fixtures:       { ko: (n) => `${n} 경기 일정`,       en: (n) => `${n} Fixtures` },
  results:        { ko: (n) => `${n} 경기 결과`,       en: (n) => `${n} Results` },
  standings:      { ko: (n) => `${n} 순위`,           en: (n) => `${n} Standings` },
  "player-stats": { ko: (n) => `${n} 선수 통계`,      en: (n) => `${n} Player Stats` },
  "team-stats":   { ko: (n) => `${n} 팀 통계`,        en: (n) => `${n} Team Stats` },
};
const LEAGUE_PAGE_PATH: Record<LeaguePage, string> = { overview: "", fixtures: "/fixtures", results: "/results", standings: "/standings", "player-stats": "/player-stats", "team-stats": "/team-stats" };

export function buildLeagueMetadata(locale: Locale, slug: LeagueSlug, page: LeaguePage = "overview"): Metadata {
  const league = LEAGUE_BY_SLUG[slug];
  if (!league) return notFoundMetadata(locale, "league");

  const name = locale === "ko" ? league.nameKo : league.name;
  return buildMetadata({
    locale,
    title: LEAGUE_PAGE_NAME[page][locale](name),
    description:
      locale === "ko"
        ? `${name} 최신 순위, 경기 일정, AI 분석을 KickVista에서 확인하세요.`
        : `Get the latest ${name} standings, fixtures, and AI match analysis on KickVista.`,
    path: `/league/${canonicalLeagueUrl(slug)}${LEAGUE_PAGE_PATH[page]}`,
  });
}

// ─── buildMatchMetadata ───────────────────────────────────────────────────────

export function buildMatchMetadata(
  locale: Locale,
  fixture: {
    homeTeam: string;
    awayTeam: string;
    date: string;
    league: string;
  }
): Metadata {
  const { homeTeam, awayTeam, date, league } = fixture;
  const formattedDate = new Date(date).toLocaleDateString(
    locale === "ko" ? "ko-KR" : "en-GB",
    { year: "numeric", month: "long", day: "numeric" }
  );

  const title =
    locale === "ko"
      ? `${homeTeam} vs ${awayTeam} — ${league} ${formattedDate}`
      : `${homeTeam} vs ${awayTeam} — ${league} ${formattedDate}`;

  const description =
    locale === "ko"
      ? `${homeTeam} vs ${awayTeam} 경기 일정, 스코어, AI 분석을 KickVista에서 확인하세요.`
      : `${homeTeam} vs ${awayTeam} match stats, score, and AI analysis on KickVista.`;

  return buildMetadata({
    locale,
    title,
    description,
    path: `/match/${homeTeam.toLowerCase().replace(/\s+/g, "-")}-vs-${awayTeam.toLowerCase().replace(/\s+/g, "-")}`,
  });
}

// ─── buildAnalysisMetadata ────────────────────────────────────────────────────

export function buildAnalysisMetadata(
  locale: Locale,
  title: string,
  summary: string,
  slug: string
): Metadata {
  return buildMetadata({
    locale,
    title,
    description: summary,
    path: `/analysis/${slug}`,
    imageUrl: `${BASE_URL}/og-default.png`,
  });
}

// ─── buildWorldCupMetadata ────────────────────────────────────────────────────

export function buildWorldCupMetadata(locale: Locale): Metadata {
  return buildMetadata({
    locale,
    title:
      locale === "ko"
        ? "2026 FIFA 북중미 월드컵 — 조편성 · 대한민국 경기 일정 · 뉴스"
        : "2026 FIFA World Cup — Groups, Korea Schedule & News",
    description:
      locale === "ko"
        ? "2026 FIFA 북중미 월드컵 A조 조편성과 대한민국 경기 일정을 확인하세요. 손흥민·홍명보호 실시간 뉴스와 팬 토론을 킥비스타에서."
        : "2026 FIFA World Cup group draw and Korea Republic match schedule on KickVista. Live news, analysis and fan discussions.",
    path: "/community?category=worldcup-2026",
  });
}

// ─── buildCommunityMetadata ───────────────────────────────────────────────────

export function buildCommunityMetadata(locale: Locale, category?: string): Metadata {
  if (category === "worldcup-2026") return buildWorldCupMetadata(locale);
  return buildMetadata({
    locale,
    title:
      locale === "ko"
        ? "커뮤니티"
        : "Community",
    description:
      locale === "ko"
        ? "킥비스타 커뮤니티에서 경기 토론, 이적 뉴스, 전술 분석과 최신 축구 소식을 나누세요."
        : "Join the KickVista community to discuss matches, transfer news, tactics and the latest football news.",
    path: "/community",
  });
}

// ─── buildAttendanceMetadata ──────────────────────────────────────────────────

export function buildAttendanceMetadata(locale: Locale): Metadata {
  return buildMetadata({
    locale,
    title:
      locale === "ko"
        ? "출석 체크 & 포인트"
        : "Daily Attendance & Points",
    description:
      locale === "ko"
        ? "매일 출석 체크를 하고 포인트를 모아 등급을 올려보세요."
        : "Check in every day, collect points, and climb the fan rank ladder on KickVista.",
    path: "/attendance",
  });
}

// ─── buildPostMetadata ────────────────────────────────────────────────────────

export function buildPostMetadata(
  locale: Locale,
  post: {
    title: string;
    titleKo?: string;
    excerpt: string;
    excerptKo?: string;
    category: string;
    id?: string;
  }
): Metadata {
  const title = locale === "ko" && post.titleKo ? post.titleKo : post.title;
  const description =
    locale === "ko" && post.excerptKo ? post.excerptKo : post.excerpt;
  const path = post.id ? `/community/post/${post.id}` : "/community";

  return buildMetadata({
    locale,
    title,
    description,
    path,
    imageUrl: `${BASE_URL}/og-default.png`,
  });
}
