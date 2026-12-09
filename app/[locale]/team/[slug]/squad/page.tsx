import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { isValidLocale, type Locale } from "@/lib/i18n";
import { buildMetadata, notFoundMetadata } from "@/lib/seo/metadata";
import { LEAGUE_BY_SLUG } from "@/lib/football/constants";
import { queryStandings } from "@/lib/football/query";
import { standingsToRows } from "@/lib/football/adapters";
import { TEAM_REGISTRY } from "@/lib/football/teamRegistry";
import { TEAM_URL_REDIRECTS, resolveTeamUrlSlug, canonicalTeamUrl } from "@/lib/football/slugs";
import TeamHeader from "@/components/teams/TeamHeader";
import SquadSection from "@/components/teams/SquadSection";
import { getLiveSquad } from "@/lib/football/squads";

// Rendered on the first visit, then served from cache (ISR) and re-rendered at most every 3600s. The empty
// generateStaticParams means nothing is pre-built (no Football API calls at build time; 250+ team×locale pages).
export const revalidate = 3600;
export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string; slug: string }> }): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isValidLocale(locale)) return {};
  const entry = TEAM_REGISTRY[resolveTeamUrlSlug(slug)];
  if (!entry) return notFoundMetadata(locale as Locale, "team");
  const loc = locale as Locale;
  const name = loc === "ko" ? entry.nameKo : entry.nameEn;
  return buildMetadata({ locale: loc, title: `${name} ${loc === "ko" ? "스쿼드" : "Squad"}`, path: `/team/${canonicalTeamUrl(resolveTeamUrlSlug(slug))}/squad` });
}

export default async function TeamSquadPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  if (!isValidLocale(locale)) notFound();
  if (TEAM_URL_REDIRECTS[slug]) redirect(`/${locale}/team/${TEAM_URL_REDIRECTS[slug]}/squad`);

  const internalSlug = resolveTeamUrlSlug(slug);
  const entry = TEAM_REGISTRY[internalSlug];
  if (!entry) notFound();

  const loc = locale as Locale;
  const isKo = loc === "ko";
  const league = LEAGUE_BY_SLUG[entry.leagueSlug];
  const teamName = isKo ? entry.nameKo : entry.nameEn;
  const leagueName = isKo ? league.nameKo : league.name;
  const teamLogo = `https://media.api-sports.io/football/teams/${entry.id}.png`;

  const [squadR, standingsR] = await Promise.allSettled([
    getLiveSquad(internalSlug),
    queryStandings(entry.leagueSlug),
  ]);

  const squad = squadR.status === "fulfilled" ? squadR.value : { status: "error" as const };
  const standings = standingsR.status === "fulfilled" ? standingsR.value : null;
  const standingRow = standings ? standingsToRows(standings).find((r) => r.team === entry.nameEn || r.teamKo === entry.nameKo) : null;

  return (
    <main className="min-h-screen bg-gray-50">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 pt-6 pb-16 sm:px-6 lg:px-8">
        <TeamHeader
          slug={internalSlug} teamName={teamName} teamLogo={teamLogo}
          leagueSlug={entry.leagueSlug} leagueFlag={league.flag} leagueName={leagueName}
          locale={loc} position={standingRow?.pos} points={standingRow?.pts} form={standingRow?.form}
          activeTab={2}
        />

        <SquadSection
          squad={squad}
          locale={loc}
        />
      </div>
    </main>
  );
}
