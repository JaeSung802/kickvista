import { PageContainer, PageHeader, SectionTitle, StateBox, cardCls, focusRing } from "@/components/ui/kv";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isValidLocale, type Locale } from "@/lib/i18n";
import { buildMetadata } from "@/lib/seo/metadata";
import { TEAMS_BY_LEAGUE } from "@/lib/football/teamRegistry";
import { LEAGUE_BY_SLUG } from "@/lib/football/constants";
import { canonicalTeamUrl } from "@/lib/football/slugs";
import { TeamLogo } from "@/components/ui/TeamLogo";
import type { LeagueSlug } from "@/lib/football/types";

// ─── Metadata ─────────────────────────────────────────────────────────────────

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!isValidLocale(locale)) return {};
  const loc = locale as Locale;
  return buildMetadata({
    locale: loc,
    title:
      loc === "ko"
        ? "팀 게시판"
        : "Team Boards",
    description:
      loc === "ko"
        ? "좋아하는 팀을 선택하고 팬 토론, 경기 일정, 순위를 확인하세요."
        : "Pick your club and explore fan discussions, fixtures and standings.",
    path: "/team",
  });
}

// ─── Static config ─────────────────────────────────────────────────────────────
// Only the 4 main leagues are displayed on the Team Hub.

const DISPLAY_LEAGUES: LeagueSlug[] = [
  "premier-league",
  "la-liga",
  "bundesliga",
  "serie-a",
  "ligue-1",
  "eredivisie",
  "primeira-liga",
  "saudi-pro-league",
  "mls",
];

// API-Football CDN — already in next.config.ts remotePatterns
function logoUrl(id: number) {
  return `https://media.api-sports.io/football/teams/${id}.png`;
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default async function TeamHubPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isValidLocale(locale)) notFound();

  const loc  = locale as Locale;
  const isKo = loc === "ko";

  // Derive sections from the pre-grouped static constant.
  // TEAMS_BY_LEAGUE is built at module-init time — no runtime filtering, no
  // reference equality checks, no possible empty-array surprises.
  const sections = DISPLAY_LEAGUES.map((leagueSlug) => ({
    leagueSlug,
    league: LEAGUE_BY_SLUG[leagueSlug],
    teams:  TEAMS_BY_LEAGUE[leagueSlug] ?? [],
  })).filter((s) => s.league && s.teams.length > 0);

  return (
    <main className="min-h-screen bg-gray-50 pb-16">
      <PageContainer>
        <PageHeader
          title={isKo ? "팀 게시판" : "Team boards"}
          description={isKo ? "팀을 선택하면 팀 정보와 팬 게시판을 볼 수 있습니다." : "Pick a club for its page and fan board."}
          actions={<a href={`/${loc}/search`} className={`rounded text-sm font-semibold text-emerald-700 hover:text-emerald-800 ${focusRing}`}>{isKo ? "팀 검색 →" : "Search teams →"}</a>}
        />

        {sections.length === 0 ? (
          <StateBox kind="error" title={isKo ? "팀 목록을 불러올 수 없습니다" : "No team data available"}>
            {isKo ? "잠시 후 다시 시도해 주세요." : "Please try again later."}
          </StateBox>
        ) : (
          <>
            {/* Jump to a league (the page is long on phones) */}
            <nav aria-label={isKo ? "리그로 이동" : "Jump to a league"} className="-mx-4 mb-6 overflow-x-auto px-4 sm:mx-0 sm:px-0" style={{ scrollbarWidth: "none" }}>
              <ul className="flex min-w-max gap-2">
                {sections.map(({ leagueSlug, league }) => (
                  <li key={leagueSlug}>
                    <a href={`#league-${leagueSlug}`} className={`inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-600 hover:border-emerald-300 hover:text-emerald-700 ${focusRing}`}>
                      <span aria-hidden="true">{league.flag}</span>{isKo ? league.nameKo : league.name}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>

            <div className="flex flex-col gap-8">
              {sections.map(({ leagueSlug, league, teams }) => (
                <section key={leagueSlug} id={`league-${leagueSlug}`} aria-labelledby={`h-${leagueSlug}`} className="scroll-mt-20">
                  <SectionTitle id={`h-${leagueSlug}`} action={<span className="text-xs text-gray-400">{teams.length}{isKo ? "개 팀" : " clubs"}</span>}>
                    <span aria-hidden="true">{league.flag}</span> {isKo ? league.nameKo : league.name}
                  </SectionTitle>
                  <ul className={`${cardCls} grid grid-cols-1 overflow-hidden sm:grid-cols-2 lg:grid-cols-4`}>
                    {teams.map((team) => {
                      const urlSlug = canonicalTeamUrl(team.slug);
                      const displayName = isKo ? team.nameKo : team.nameEn;
                      return (
                        <li key={team.id} className="border-b border-gray-100 sm:border-r">
                          <a href={`/${loc}/team/${urlSlug}`} className={`flex items-center gap-3 px-4 py-2.5 hover:bg-gray-50 ${focusRing}`}>
                            <TeamLogo logo={logoUrl(team.id)} name={displayName} size={28} />
                            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-gray-900">{displayName}</span>
                            <span aria-hidden="true" className="text-gray-300">›</span>
                          </a>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
            </div>
          </>
        )}
      </PageContainer>
    </main>
  );
}
