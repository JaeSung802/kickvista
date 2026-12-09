import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isValidLocale, type Locale } from "@/lib/i18n";
import { buildMetadata } from "@/lib/seo/metadata";
import { SUPPORTED_LEAGUES } from "@/lib/football/constants";
import { canonicalLeagueUrl } from "@/lib/football/slugs";
import { LeagueLogo } from "@/components/ui/LeagueLogo";
import { PageContainer, PageHeader, SectionTitle, cardCls, focusRing } from "@/components/ui/kv";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!isValidLocale(locale)) return {};
  return buildMetadata({
    locale: locale as Locale,
    title: locale === "ko" ? "리그" : "Leagues",
    description:
      locale === "ko"
        ? "프리미어리그, 라리가, 분데스리가, 세리에A, K리그 등 전 세계 주요 축구 리그를 확인하세요."
        : "Browse Premier League, La Liga, Bundesliga, Serie A, K League and more football leagues worldwide.",
    path: "/leagues",
  });
}

// ─── 리그 그룹 정의 ─────────────────────────────────────────────────────────

const LEAGUE_GROUPS = [
  {
    titleKo: "유럽 5대 리그",
    titleEn: "Big 5 European leagues",
    slugs: ["premier-league", "la-liga", "bundesliga", "serie-a", "ligue-1"],
  },
  {
    titleKo: "UEFA 대회",
    titleEn: "UEFA competitions",
    slugs: ["champions-league", "europa-league"],
  },
  {
    titleKo: "기타 유럽",
    titleEn: "Other European leagues",
    slugs: ["eredivisie", "primeira-liga", "scottish-premiership"],
  },
  {
    titleKo: "아시아",
    titleEn: "Asia",
    slugs: ["k-league-1", "j1-league", "saudi-pro-league"],
  },
  {
    titleKo: "아메리카",
    titleEn: "Americas",
    slugs: ["mls", "liga-mx", "brasileirao"],
  },
  {
    titleKo: "기타",
    titleEn: "More leagues",
    slugs: ["super-lig"],
  },
];

const LEAGUE_MAP = Object.fromEntries(SUPPORTED_LEAGUES.map((l) => [l.slug, l]));

export default async function LeaguesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isValidLocale(locale)) notFound();

  const isKo = locale === "ko";
  const sub = (label: string, href: string) => (
    <a href={href} className={`rounded-md px-2 py-1 text-xs font-semibold text-gray-500 hover:bg-emerald-50 hover:text-emerald-700 ${focusRing}`}>{label}</a>
  );

  return (
    <main className="min-h-screen bg-gray-50 pb-16">
      <PageContainer>
        <PageHeader
          title={isKo ? "리그" : "Leagues"}
          description={isKo ? "리그를 선택하면 개요·일정·결과·순위를 볼 수 있습니다." : "Pick a league for its overview, fixtures, results and table."}
          actions={<a href={`/${locale}/search`} className={`text-sm font-semibold text-emerald-700 hover:text-emerald-800 ${focusRing} rounded`}>{isKo ? "팀·리그 검색 →" : "Search teams & leagues →"}</a>}
        />
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          {LEAGUE_GROUPS.map((group) => {
            const leagues = group.slugs.map((s) => LEAGUE_MAP[s]).filter(Boolean);
            if (leagues.length === 0) return null;
            const id = `group-${group.slugs[0]}`;
            return (
              <section key={group.titleEn} aria-labelledby={id}>
                <SectionTitle id={id}>{isKo ? group.titleKo : group.titleEn}</SectionTitle>
                <ul className={`${cardCls} divide-y divide-gray-100 overflow-hidden`}>
                  {leagues.map((league) => {
                    const urlSlug = canonicalLeagueUrl(league.slug);
                    const name = isKo ? league.nameKo : league.name;
                    return (
                      <li key={league.slug} data-league-row={league.slug} className="flex items-center gap-3 px-4 py-3">
                        <a href={`/${locale}/league/${urlSlug}`} className={`flex min-w-0 flex-1 items-center gap-3 rounded-lg ${focusRing}`}>
                          <LeagueLogo logo={league.logo} name={name} flag={league.flag} size={32} />
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-bold text-gray-900 hover:text-emerald-700">{name}</span>
                            <span className="block truncate text-xs text-gray-400">{isKo ? league.countryKo : league.country}</span>
                          </span>
                        </a>
                        <nav aria-label={isKo ? `${name} 바로가기` : `${name} shortcuts`} className="hidden shrink-0 items-center gap-0.5 sm:flex">
                          {sub(isKo ? "일정" : "Fixtures", `/${locale}/league/${urlSlug}/fixtures`)}
                          {sub(isKo ? "결과" : "Results", `/${locale}/league/${urlSlug}/results`)}
                          {sub(isKo ? "순위" : "Table", `/${locale}/league/${urlSlug}/standings`)}
                        </nav>
                        <span aria-hidden="true" className="text-gray-300 sm:hidden">›</span>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      </PageContainer>
    </main>
  );
}
