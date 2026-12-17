import { notFound, redirect } from "next/navigation";
import { isValidLocale, type Locale } from "@/lib/i18n";
import { buildLeagueMetadata, notFoundMetadata } from "@/lib/seo/metadata";
import type { LeagueSlug } from "@/lib/football/types";
import { queryLeagueFixtures, isHomeFootballDataAvailable } from "@/lib/football/query";
import { fixturesToMatches } from "@/lib/football/adapters";
import LeagueHeader from "@/components/league/LeagueHeader";
import FixturesTabView from "@/components/match/FixturesTabView";
import AdSlot from "@/components/ads/AdSlot";
import {
  ALL_VALID_LEAGUE_URL_SLUGS,
  LEAGUE_URL_REDIRECTS,
  resolveLeagueUrlSlug,
} from "@/lib/football/slugs";

export const revalidate = 300; // 5분 ISR — fixture 상태 변경 반영

function isValidLeagueUrlSlug(value: string): boolean {
  return ALL_VALID_LEAGUE_URL_SLUGS.includes(value);
}

// Empty: league pages are rendered on the first visit and then cached (ISR, `revalidate` above) — pre-building
// every slug×locale×tab at deploy would call the Football API at build time.
export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  if (!isValidLocale(locale)) return {};
  if (!isValidLeagueUrlSlug(slug)) return notFoundMetadata(locale as Locale, "league");
  const loc          = locale as Locale;
  const internalSlug = resolveLeagueUrlSlug(slug) as LeagueSlug;
  return buildLeagueMetadata(loc, internalSlug, "fixtures");
}

const labels = {
  en: {
    pageTitle:    "Fixtures",
    pageSubtitle: "All scheduled, live, and completed matches",
    liveNow:      "Live now",
    round:        "Round",
  },
  ko: {
    pageTitle:    "경기 일정",
    pageSubtitle: "예정, 라이브, 완료된 모든 경기",
    liveNow:      "라이브 진행 중",
    round:        "라운드",
  },
};

export default async function LeagueFixturesPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;

  if (!isValidLocale(locale) || !isValidLeagueUrlSlug(slug)) notFound();

  if (LEAGUE_URL_REDIRECTS[slug]) {
    redirect(`/${locale}/league/${LEAGUE_URL_REDIRECTS[slug]}/fixtures`);
  }

  const loc          = locale as Locale;
  const internalSlug = resolveLeagueUrlSlug(slug) as LeagueSlug;
  const t            = labels[loc];

  // Fetch all fixtures for the league via the provider abstraction
  // A failed request throws: the error boundary (not cached) instead of an empty schedule; on revalidation the last good page stays.
  const fixtures = await queryLeagueFixtures(internalSlug);
  const matches  = fixturesToMatches(fixtures, loc);

  const liveCount = matches.filter((m) => m.status === "live").length;

  return (
    <main className="min-h-screen bg-gray-50">
      {/* KickVista standard: league header + tabs, then the content (no ad between the tabs and the content) */}
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 pt-6 pb-16 sm:px-6 lg:px-8">
        <LeagueHeader slug={internalSlug} locale={loc} activeTab={1} />
        {/* Page title bar */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-gray-900">{t.pageTitle}</h2>
            <p className="mt-0.5 text-sm text-gray-500">{t.pageSubtitle}</p>
          </div>
          {liveCount > 0 && (
            <div
              className="flex items-center gap-2"
              style={{
                background: "rgba(34,197,94,0.08)",
                border: "1px solid rgba(34,197,94,0.25)",
                borderRadius: 999,
                padding: "6px 14px",
              }}
            >
              <span
                className="w-2 h-2 rounded-full inline-block"
                style={{ background: "var(--accent)" }}
              />
              <span style={{ color: "var(--accent)", fontSize: 13, fontWeight: 700 }}>
                {liveCount} {t.liveNow}
              </span>
            </div>
          )}
        </div>

        {/* Tab-filtered match grid — client component handles interactivity */}
        {isHomeFootballDataAvailable() ? (
          <FixturesTabView matches={matches} locale={loc} />
        ) : (
          // No real football data source: say so instead of an empty / mock schedule.
          <div role="status" data-league-state="unavailable" className="card py-12 text-center text-sm text-gray-500">
            {loc === "ko" ? "지금은 경기 정보를 제공할 수 없습니다." : "Match data is not available right now."}
          </div>
        )}

        {/* Bottom ad */}
        <div className="mt-10">
          <AdSlot slotId={`league-${slug}-fixtures-bottom`} size="leaderboard" />
        </div>
      </div>
    </main>
  );
}
