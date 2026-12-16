import { notFound, redirect } from "next/navigation";
import { isValidLocale, type Locale } from "@/lib/i18n";
import { buildLeagueMetadata, notFoundMetadata } from "@/lib/seo/metadata";
import type { LeagueSlug, StandingEntry } from "@/lib/football/types";
import { LEAGUE_BY_SLUG, SUPPORTED_LEAGUES, currentFootballSeason } from "@/lib/football/constants";
import { canonicalLeagueUrl } from "@/lib/football/slugs";
import { focusRing } from "@/components/ui/kv";
import { queryStandings } from "@/lib/football/query";
import LeagueHeader from "@/components/league/LeagueHeader";

export const revalidate = 3600; // 1시간 ISR
import AdSlot from "@/components/ads/AdSlot";
import { getTeamSlugById } from "@/lib/football/teamRegistry";
import { ADSENSE_CLIENT_ID } from "@/lib/ads/config";
import { TeamLogo } from "@/components/ui/TeamLogo";
import ZoneLegend from "@/components/standings/ZoneLegend";
import { descriptionToZone, zonesPresent, ZONE_COLOR } from "@/lib/football/standingZones";
import {
  ALL_VALID_LEAGUE_URL_SLUGS,
  LEAGUE_URL_REDIRECTS,
  resolveLeagueUrlSlug,
  canonicalTeamUrl,
} from "@/lib/football/slugs";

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
  return buildLeagueMetadata(loc, internalSlug, "standings");
}

// ─── Zones: shared rule (lib/football/standingZones.ts, #63) ─────────────────

const FORM_COLORS: Record<string, { background: string; color: string }> = {
  W: { background: "#05966922", color: "var(--accent)" },
  D: { background: "#f59e0b22", color: "#f59e0b" },
  L: { background: "#ef444422", color: "#ef4444" },
};

// ─── Labels ───────────────────────────────────────────────────────────────────

// Build season label dynamically so it auto-updates each new season (e.g. "2025/26")
const _sy  = currentFootballSeason();
const _seasonStr = `${_sy}/${(_sy + 1).toString().slice(2)}`; // "2025/26"

const labels = {
  en: {
    pageTitle: "Standings",
    subtitle:  "Current season table",
    season:    `${_seasonStr} Season`,
    updated:   "Updated",
    headers:   { pos: "#", club: "Club", mp: "MP", w: "W", d: "D", l: "L", gf: "GF", ga: "GA", gd: "GD", pts: "Pts", form: "Form" },
    noData:    "Standings not available.",
  },
  ko: {
    pageTitle: "순위표",
    subtitle:  "현재 시즌 테이블",
    season:    `${_seasonStr} 시즌`,
    updated:   "업데이트",
    headers:   { pos: "#", club: "클럽", mp: "경기", w: "승", d: "무", l: "패", gf: "득", ga: "실", gd: "득실", pts: "승점", form: "최근" },
    noData:    "순위 데이터를 불러올 수 없습니다.",
  },
};

// ─── Row component ────────────────────────────────────────────────────────────

function StandingsRow({
  entry,
  isLast,
  isKo,
}: {
  entry: StandingEntry;
  isLast: boolean;
  isKo: boolean;
}) {
  // Zone only from the API description (no rank fallback — #63)
  const zone      = descriptionToZone(entry.description);
  const zoneColor = zone ? ZONE_COLOR[zone] : null;
  const isRel     = zone === "rel";
  const formChars = entry.form ? entry.form.slice(0, 5).split("") : [];

  const gdVal = entry.goalDifference;
  const gdStr = gdVal > 0 ? `+${gdVal}` : String(gdVal);
  const gdColor = gdVal > 0 ? "#059669" : gdVal < 0 ? "#ef4444" : "#6b7280";

  return (
    // Phones: rank · club · played · GD · points (FotMob-like); sm+: every column. Hidden cells take no grid track.
    <div
      data-standing-row=""
      data-zone={zone ?? ""}
      className="hover-row grid items-center grid-cols-[24px_minmax(0,1fr)_32px_40px_40px] sm:grid-cols-[32px_minmax(0,1fr)_40px_30px_30px_30px_36px_36px_40px_44px_80px] px-3 py-2.5 sm:px-4"
      style={{
        borderBottom: isLast ? "none" : "1px solid var(--card-border-subtle)",
        alignItems: "center",
        borderLeft: zoneColor ? `3px solid ${zoneColor}` : "3px solid transparent",
        background: isRel ? "rgba(239,68,68,0.04)" : undefined,
        transition: "background 0.15s",
      }}
    >
      <span
        style={{
          color: zoneColor ?? "var(--text-secondary)",
          fontSize: 13,
          fontWeight: 700,
          textAlign: "center" as const,
        }}
      >
        {entry.rank}
      </span>

      <div className="flex items-center gap-2 min-w-0">
        {entry.team.logo ? (
          <TeamLogo logo={entry.team.logo} name={entry.team.name} size={20} />
        ) : (
          <span style={{ fontSize: 16, flexShrink: 0 }}>{entry.team.flag}</span>
        )}
        {(() => {
          const label = isKo ? (entry.team.nameKo ?? entry.team.name) : entry.team.name;
          const teamSlug = getTeamSlugById(entry.team.id);
          const cls = "min-w-0 truncate text-[13px] font-semibold text-gray-900";
          // Clubs we have a page for link to it; others stay plain text (no dead link).
          return teamSlug
            ? <a href={`/${isKo ? "ko" : "en"}/team/${canonicalTeamUrl(teamSlug)}`} className={`${cls} -my-1.5 py-1.5 hover:text-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded`}>{label}</a>
            : <span className={cls}>{label}</span>;
        })()}
      </div>

      {/* MP W D L GF GA */}
      {[entry.played, entry.won, entry.drawn, entry.lost, entry.goalsFor, entry.goalsAgainst].map(
        (val, i) => (
          <span
            key={i}
            className={i === 0 ? "" : "hidden sm:block"}
            style={{
              color: i === 1 ? "var(--foreground)" : "var(--text-secondary)",
              fontSize: 13,
              fontWeight: i === 1 ? 600 : 400,
              textAlign: "center" as const,
            }}
          >
            {val}
          </span>
        )
      )}

      {/* GD */}
      <span style={{ color: gdColor, fontSize: 13, fontWeight: 600, textAlign: "center" as const }}>
        {gdStr}
      </span>

      {/* Points */}
      <span className="font-score tabular-nums" style={{ color: "var(--foreground)", fontSize: 18, lineHeight: 1, fontWeight: 700, textAlign: "center" as const }}>
        {entry.points}
      </span>

      {/* Form */}
      <div className="hidden items-center justify-center gap-0.5 sm:flex">
        {formChars.map((f, i) => (
          <span
            key={i}
            style={{
              width: 18,
              height: 18,
              borderRadius: 4,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 10,
              fontWeight: 700,
              ...(FORM_COLORS[f] ?? { background: "var(--card-border-subtle)", color: "var(--text-secondary)" }),
            }}
          >
            {f}
          </span>
        ))}
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default async function LeagueStandingsPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;

  if (!isValidLocale(locale) || !isValidLeagueUrlSlug(slug)) notFound();

  if (LEAGUE_URL_REDIRECTS[slug]) {
    redirect(`/${locale}/league/${LEAGUE_URL_REDIRECTS[slug]}/standings`);
  }

  const loc          = locale as Locale;
  const internalSlug = resolveLeagueUrlSlug(slug) as LeagueSlug;
  const league       = LEAGUE_BY_SLUG[internalSlug];
  if (!league) notFound();

  const t    = labels[loc];
  const isKo = loc === "ko";

  // Fetch standings via provider abstraction
  const standings = await queryStandings(internalSlug);
  const rows      = standings ? [...standings.table].sort((a, b) => a.rank - b.rank) : [];

  const updatedAt  = standings?.updatedAt
    ? new Date(standings.updatedAt).toLocaleDateString(isKo ? "ko-KR" : "en-GB", {
        day: "numeric",
        month: "short",
      })
    : "—";

  return (
    <main className="min-h-screen bg-gray-50">
      {/* KickVista standard: league header + tabs, then the content (no ad between the tabs and the content) */}
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 pt-6 pb-16 sm:px-6 lg:px-8">
        {/* League switcher: the header's "Standings" link opens EPL; every league's table is one tap away */}
        <nav aria-label={isKo ? "리그별 순위" : "Standings by league"} className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0" style={{ scrollbarWidth: "none" }}>
          <ul className="flex min-w-max gap-2">
            {SUPPORTED_LEAGUES.map((l) => {
              const active = l.slug === internalSlug;
              return (
                <li key={l.slug}>
                  <a href={`/${loc}/league/${canonicalLeagueUrl(l.slug)}/standings`} aria-current={active ? "page" : undefined}
                    className={`inline-flex h-9 items-center rounded-full px-3.5 text-[13px] font-semibold transition-colors ${focusRing} ${
                      active ? "bg-emerald-600 text-white" : "bg-white text-gray-600 ring-1 ring-gray-200 hover:text-gray-900 hover:ring-gray-300"}`}>
                    {isKo ? l.nameKo : l.name}
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>
        <LeagueHeader slug={internalSlug} locale={loc} activeTab={3} />
        {/* Page title */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-gray-900">{t.pageTitle}</h2>
            <p className="mt-0.5 text-sm text-gray-500">
              {t.updated}: {updatedAt}
            </p>
          </div>
        </div>

        {/* The side column only exists for the configured ad; without ads the table uses the full width. */}
        <div className={`grid grid-cols-1 gap-8 ${ADSENSE_CLIENT_ID ? "lg:grid-cols-4" : ""}`}>
          {/* Full standings table */}
          <div className={ADSENSE_CLIENT_ID ? "lg:col-span-3" : ""}>
            {rows.length === 0 ? (
              <div
                className="flex flex-col items-center justify-center py-16 rounded-xl"
                style={{ background: "#ffffff", border: "1px solid var(--card-border)" }}
              >
                <p style={{ color: "var(--text-secondary)", fontSize: 14 }}>{t.noData}</p>
              </div>
            ) : (
              <div
                style={{
                  background: "#ffffff",
                  border: "1px solid var(--card-border)",
                  borderRadius: 12,
                  overflow: "hidden",
                }}
              >
                {/* Table header */}
                <div
                  className="grid items-center grid-cols-[24px_minmax(0,1fr)_32px_40px_40px] sm:grid-cols-[32px_minmax(0,1fr)_40px_30px_30px_30px_36px_36px_40px_44px_80px] px-3 py-2.5 sm:px-4"
                  style={{
                    borderBottom: "1px solid var(--card-border)",
                    background: "#f9fafb",
                  }}
                >
                  {Object.values(t.headers).map((h, idx) => (
                    <span
                      key={idx}
                      className={[3, 4, 5, 6, 7, 10].includes(idx) ? "hidden sm:block" : ""}
                      style={{
                        color: "var(--text-secondary)",
                        fontSize: 11,
                        fontWeight: 700,
                        textTransform: "uppercase" as const,
                        letterSpacing: "0.04em",
                        textAlign: idx === 1 ? ("left" as const) : ("center" as const),
                      }}
                    >
                      {h}
                    </span>
                  ))}
                </div>

                {/* Rows */}
                {rows.map((entry, idx) => (
                  <StandingsRow
                    key={entry.team.id}
                    entry={entry}
                    isLast={idx === rows.length - 1}
                    isKo={isKo}
                  />
                ))}
              </div>
            )}

            {/* Zone legend: only zones that occur in this table */}
            <ZoneLegend zones={zonesPresent(rows)} locale={isKo ? "ko" : "en"} className="mt-4 px-1" />
          </div>

          {ADSENSE_CLIENT_ID && (
            <div className="flex flex-col gap-6">
              <AdSlot slotId={`league-${slug}-standings-sidebar`} size="rectangle" />
            </div>
          )}
        </div>

        {/* Bottom ad */}
        <div>
          <AdSlot slotId={`league-${slug}-standings-bottom`} size="leaderboard" />
        </div>
      </div>
    </main>
  );
}
