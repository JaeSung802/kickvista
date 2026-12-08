/**
 * HomePageContent — Server Component (assembler)
 *
 * 3-column dashboard layout:
 * - Left  (xl 220px): Popular league rail — sticky, xl+ only
 * - Center (flexible): Today's matches + Community hot posts
 * - Right  (lg+ 320px): Standings mini + AI Analysis CTA + Notices + sidebar ad.
 *   Fixed width so the 300px sidebar ad always fits (a 3/12 column was ~286px
 *   at 1280px+, and a 1/3 column can drop below 300px with a desktop scrollbar).
 */

import type { Locale } from "@/lib/i18n";
import type { MatchViewModel } from "@/lib/football/adapters";
import type { StandingRowViewModel } from "@/lib/football/adapters";
import type { PostListItem } from "@/lib/community/actions";

import NoticeWidget from "./NoticeWidget";
import AdBanner from "@/components/ads/AdBanner";
import AdSidebar from "@/components/ads/AdSidebar";
import { isAdConfigured } from "@/lib/ads/config";
import { TeamLogo } from "@/components/ui/TeamLogo";
import { LeagueLogo } from "@/components/ui/LeagueLogo";
import { TEAM_REGISTRY } from "@/lib/football/teamRegistry";
import { canonicalTeamUrl } from "@/lib/football/slugs";
import StandingsMiniClient from "./StandingsMiniClient";
import HomeRetryButton from "./HomeRetryButton";

export type StandingsMap = Partial<Record<string, StandingRowViewModel[]>>;

/**
 * Home match list state. Only "ok" carries matches; the other states render
 * their own message and never fall back to mock or placeholder fixtures.
 * partial = some leagues failed to load, the list shows the ones that answered.
 */
export type HomeMatchesState =
  | { status: "ok"; matches: MatchViewModel[]; partial: boolean; retryAfterSec: number }
  | { status: "empty" }
  | { status: "error"; retryAfterSec: number }
  | { status: "unavailable" };

interface HomePageContentProps {
  locale: Locale;
  matchesState: HomeMatchesState;
  /** "api" | "mock" | "none" — rendered as data-football-source for QA (no secrets) */
  footballSource?: string;
  standingsData: StandingsMap;
  /** true when there is no real football data source (standings were not requested) */
  standingsUnavailable?: boolean;
  hotPosts: PostListItem[];
  hotPostsFailed?: boolean;
  dateFilter?: string;
  viewFilter?: string;
}

// ─── Sub-components ───────────────────────────────────────────────────────────

export function SectionHeader({
  title,
  href,
  linkLabel,
}: {
  title: string;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <div className="flex items-center justify-between mb-4">
      <div className="flex items-center gap-2.5">
        <span className="w-1 h-5 rounded-full bg-emerald-600 shrink-0" />
        <h2 className="text-base font-bold text-gray-900">{title}</h2>
      </div>
      {href && linkLabel && (
        <a href={href} className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 transition-colors">
          {linkLabel} →
        </a>
      )}
    </div>
  );
}

// ─── Empty / failure message box ──────────────────────────────────────────────

function StatusBox({
  tone,
  message,
  retry,
  retryAfterSec = 0,
  locale,
}: {
  tone: "empty" | "error";
  message: string;
  retry?: boolean;
  retryAfterSec?: number;
  locale: Locale;
}) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      data-home-state={tone}
      className="bg-white border border-gray-200 rounded-xl py-12 px-4 text-center shadow-sm flex flex-col items-center gap-3"
    >
      <span className="text-3xl" aria-hidden="true">{tone === "error" ? "⚠️" : "⚽"}</span>
      <p className={`text-sm ${tone === "error" ? "text-gray-600" : "text-gray-400"}`}>{message}</p>
      {retry && <HomeRetryButton locale={locale} retryAfterSec={retryAfterSec} />}
    </div>
  );
}

// ─── Today's Matches compact list ─────────────────────────────────────────────

/** Status column text: finished / live minute / postponed / cancelled; nothing for an upcoming match. */
function statusLabel(match: MatchViewModel, isKo: boolean): string | null {
  switch (match.status) {
    case "finished":
      if (match.finishKind === "AET") return isKo ? "연장" : "AET";
      if (match.finishKind === "PEN") return isKo ? "승부차기" : "PEN";
      return isKo ? "종료" : "FT";
    case "live":      return typeof match.minute === "number" ? `${match.minute}'` : "LIVE";
    case "postponed": return isKo ? "연기" : "PST";
    case "cancelled": return isKo ? "취소" : "CANC";
    default:          return null;
  }
}

/**
 * One match row, symmetric around the centre (score or kick-off time): home team right-aligned next to the
 * centre, away team left-aligned, so teams and scores read as a pair. A status column on the left says
 * finished / minute / postponed. The league flag is in the group header, not repeated per row.
 */
function MatchRow({ match, locale }: { match: MatchViewModel; locale: Locale }) {
  const isKo       = locale === "ko";
  const isLive     = match.status === "live";
  const hasScore   = (match.status === "live" || match.status === "finished") && match.homeScore != null && match.awayScore != null;
  const homeWins   = hasScore && (match.homeScore ?? 0) > (match.awayScore ?? 0);
  const awayWins   = hasScore && (match.awayScore ?? 0) > (match.homeScore ?? 0);
  const status     = statusLabel(match, isKo);
  const centre     = hasScore ? `${match.homeScore} – ${match.awayScore}` : match.status === "upcoming" ? (match.time ?? "—") : "–";
  const a11y       = `${match.homeTeam} ${hasScore ? `${match.homeScore} : ${match.awayScore}` : centre} ${match.awayTeam}${status ? `, ${status}` : ""}`;

  return (
    <a
      href={`/${locale}/match/${match.id}`}
      data-match-row={match.id}
      data-match-status={match.status}
      aria-label={a11y}
      className="grid grid-cols-[3rem_minmax(0,1fr)_3.75rem_minmax(0,1fr)] items-center gap-2 px-3 sm:px-4 py-2.5 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600 transition-colors"
    >
      {/* Status */}
      <span
        data-match-state=""
        className={`text-[11px] font-semibold tabular-nums truncate ${isLive ? "text-red-600" : "text-gray-400"}`}
      >
        {status ?? ""}
      </span>

      {/* Home team — right-aligned next to the centre */}
      <span className="flex items-center justify-end gap-1.5 min-w-0">
        <span className={`text-[13px] truncate text-right ${homeWins ? "font-bold text-gray-900" : "text-gray-700"}`}>
          {match.homeTeam}
        </span>
        <TeamLogo logo={match.homeLogo} name={match.homeTeam} size={18} />
      </span>

      {/* Centre: score or kick-off time */}
      <span
        className={`text-center text-[13px] tabular-nums whitespace-nowrap ${
          hasScore ? `font-black ${isLive ? "text-red-600" : "text-gray-900"}` : "font-semibold text-gray-500"
        }`}
      >
        {centre}
      </span>

      {/* Away team — left-aligned next to the centre */}
      <span className="flex items-center gap-1.5 min-w-0">
        <TeamLogo logo={match.awayLogo} name={match.awayTeam} size={18} />
        <span className={`text-[13px] truncate ${awayWins ? "font-bold text-gray-900" : "text-gray-700"}`}>
          {match.awayTeam}
        </span>
      </span>
    </a>
  );
}

// ─── Community post row ───────────────────────────────────────────────────────

const CATEGORY_META: Record<string, { labelKo: string; labelEn: string; color: string; bg: string }> = {
  "match-discussion": { labelKo: "경기 토론",   labelEn: "Match",         color: "#059669", bg: "#ecfdf5" },
  "transfer-news":    { labelKo: "이적 뉴스",   labelEn: "Transfer",      color: "#d97706", bg: "#fffbeb" },
  "tactics":          { labelKo: "전술 분석",   labelEn: "Tactics",       color: "#7c3aed", bg: "#f5f3ff" },
  "highlights":       { labelKo: "하이라이트",  labelEn: "Clips",         color: "#dc2626", bg: "#fef2f2" },
  "predictions":      { labelKo: "예측",        labelEn: "Predict",       color: "#0891b2", bg: "#ecfeff" },
  "general":          { labelKo: "일반",        labelEn: "General",       color: "#6b7280", bg: "#f9fafb" },
  "notice":           { labelKo: "공지사항",    labelEn: "Notice",        color: "#059669", bg: "#ecfdf5" },
};

function PostRow({ post, locale }: { post: PostListItem; locale: Locale }) {
  const isKo = locale === "ko";
  const meta = CATEGORY_META[post.category] ?? CATEGORY_META["general"];

  return (
    <a
      href={`/${locale}/community/post/${post.id}`}
      className="flex items-start gap-3 px-4 py-3 hover:bg-gray-50 transition-colors group"
    >
      {post.isHot && <span className="shrink-0 text-xs mt-0.5">🔥</span>}
      <span
        className="shrink-0 inline-block text-[11px] font-semibold rounded px-1.5 py-0.5 mt-0.5"
        style={{ color: meta.color, backgroundColor: meta.bg }}
      >
        {isKo ? meta.labelKo : meta.labelEn}
      </span>
      <div className="flex-1 min-w-0">
        <div className="text-sm font-medium text-gray-800 truncate group-hover:text-emerald-700 transition-colors">
          {post.title}
        </div>
        <div className="flex items-center gap-3 mt-0.5 text-xs text-gray-400">
          <span>{post.authorBadge} {post.authorName}</span>
          <span>💬 {post.commentCount}</span>
          <span>👁 {post.viewCount.toLocaleString()}</span>
          <span className="ml-auto">{post.timeAgo}</span>
        </div>
      </div>
    </a>
  );
}

// ─── League grouping helpers ──────────────────────────────────────────────────

const CDN = "https://media.api-sports.io/football/leagues";

const LEAGUE_LOGO_MAP: Record<string, string> = {
  "premier-league":    `${CDN}/39.png`,
  "la-liga":           `${CDN}/140.png`,
  "bundesliga":        `${CDN}/78.png`,
  "serie-a":           `${CDN}/135.png`,
  "ligue-1":           `${CDN}/61.png`,
  "champions-league":  `${CDN}/2.png`,
  "europa-league":     `${CDN}/3.png`,
  "k-league-1":        `${CDN}/292.png`,
};

const LEAGUE_PRIORITY: Record<string, number> = {
  "premier-league":   1,
  "la-liga":          2,
  "bundesliga":       3,
  "serie-a":          4,
  "ligue-1":          5,
  "champions-league": 6,
  "europa-league":    7,
};

/** KST 오늘 날짜 YYYY-MM-DD */
function kstToday(): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Seoul",
    year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  return `${parts.find(p => p.type === "year")!.value}-${parts.find(p => p.type === "month")!.value}-${parts.find(p => p.type === "day")!.value}`;
}

/** YYYY-MM-DD → "오늘" / "3월 25일 (화)" / "Tue, Mar 25" */
function formatDateLabel(dateKey: string, locale: Locale, isToday: boolean): string {
  if (isToday) return locale === "ko" ? "오늘" : "Today";
  const [y, mo, d] = dateKey.split("-").map(Number);
  return new Intl.DateTimeFormat(locale === "ko" ? "ko-KR" : "en-US", {
    month: "short", day: "numeric", weekday: "short",
  }).format(new Date(y, mo - 1, d));
}

interface DayGroup {
  dateKey: string;
  dateLabel: string;
  isToday: boolean;
  matches: MatchViewModel[];
}

interface LeagueGroup {
  leagueSlug: string;
  leagueName: string;
  leagueFlag: string;
  leagueLogo?: string;
  dayGroups: DayGroup[];
  allMatches: MatchViewModel[];
}

function groupMatchesByLeague(matches: MatchViewModel[], locale: Locale): LeagueGroup[] {
  const today = kstToday();
  const leagueMap = new Map<string, MatchViewModel[]>();
  for (const m of matches) {
    if (!leagueMap.has(m.leagueSlug)) leagueMap.set(m.leagueSlug, []);
    leagueMap.get(m.leagueSlug)!.push(m);
  }

  return Array.from(leagueMap.entries())
    .map(([slug, ms]) => {
      const sorted = [...ms].sort((a, b) => {
        if (a.status === "live" && b.status !== "live") return -1;
        if (b.status === "live" && a.status !== "live") return 1;
        return (a.date ?? "").localeCompare(b.date ?? "") || (a.time ?? "").localeCompare(b.time ?? "");
      });

      // 날짜별 서브 그룹핑
      const dayMap = new Map<string, MatchViewModel[]>();
      for (const m of sorted) {
        const key = m.date ?? "unknown";
        if (!dayMap.has(key)) dayMap.set(key, []);
        dayMap.get(key)!.push(m);
      }

      const dayGroups: DayGroup[] = Array.from(dayMap.entries()).map(([dateKey, dayMatches]) => ({
        dateKey,
        dateLabel: formatDateLabel(dateKey, locale, dateKey === today),
        isToday: dateKey === today,
        matches: dayMatches,
      }));

      return {
        leagueSlug: slug,
        leagueName: ms[0].league,
        leagueFlag: ms[0].leagueFlag,
        leagueLogo: LEAGUE_LOGO_MAP[slug],
        dayGroups,
        allMatches: sorted,
      };
    })
    .sort((a, b) => (LEAGUE_PRIORITY[a.leagueSlug] ?? 99) - (LEAGUE_PRIORITY[b.leagueSlug] ?? 99));
}

// ─── Standings mini sidebar ───────────────────────────────────────────────────
const LEAGUE_TABS = [
  { key: "premier-league", labelKo: "EPL",  labelEn: "EPL",  flag: "🏴󠁧󠁢󠁥󠁮󠁧󠁿", href: "premier-league", logo: `${CDN}/39.png`  },
  { key: "la-liga",        labelKo: "라리가", labelEn: "Liga", flag: "🇪🇸",          href: "la-liga",        logo: `${CDN}/140.png` },
  { key: "bundesliga",     labelKo: "분데",  labelEn: "BL",   flag: "🇩🇪",          href: "bundesliga",     logo: `${CDN}/78.png`  },
  { key: "serie-a",        labelKo: "세리에", labelEn: "SA",   flag: "🇮🇹",          href: "serie-a",        logo: `${CDN}/135.png` },
];

function StandingsMini({
  standingsData,
  locale,
}: {
  standingsData: StandingsMap;
  locale: Locale;
}) {
  const isKo = locale === "ko";
  // Pick first available league
  const activeKey = LEAGUE_TABS.find((t) => standingsData[t.key])?.key ?? "premier-league";
  const rows = (standingsData[activeKey] ?? []).slice(0, 6);
  const activeTab = LEAGUE_TABS.find((t) => t.key === activeKey);

  return (
    <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
      {/* Header */}
      <div className="px-4 py-3 border-b border-gray-100 bg-gray-50 flex items-center justify-between">
        <div className="flex items-center gap-2">
          {activeTab && (
            <LeagueLogo logo={activeTab.logo} name={activeTab.labelEn} flag={activeTab.flag} size={20} />
          )}
          <h3 className="text-xs font-bold text-gray-700 uppercase tracking-wide">
            {isKo ? "리그 순위" : "Standings"}
          </h3>
        </div>
        {/* League switcher tabs — logo pills */}
        <div className="flex items-center gap-1.5">
          {LEAGUE_TABS.map((tab) =>
            standingsData[tab.key] ? (
              <a
                key={tab.key}
                href={`/${locale}/league/${tab.href}`}
                className={`flex items-center gap-1 px-1.5 py-1 rounded-lg transition-all ${
                  tab.key === activeKey
                    ? "bg-emerald-50 ring-1 ring-emerald-400"
                    : "hover:bg-gray-100"
                }`}
                title={isKo ? tab.labelKo : tab.labelEn}
              >
                <LeagueLogo
                  logo={tab.logo}
                  name={isKo ? tab.labelKo : tab.labelEn}
                  flag={tab.flag}
                  size={22}
                  isActive={tab.key === activeKey}
                />
              </a>
            ) : null
          )}
        </div>
      </div>

      {/* Table */}
      {rows.length === 0 ? (
        <p className="text-xs text-gray-400 text-center py-6">{isKo ? "데이터 없음" : "No data"}</p>
      ) : (
        <div className="divide-y divide-gray-50">
          {rows.map((row) => {
            const teamSlug = Object.entries(TEAM_REGISTRY).find(([, t]) => t.id === row.teamId)?.[0];
            const inner = (
              <>
                <span className="text-xs font-bold text-gray-400 w-4 shrink-0">{row.pos}</span>
                <TeamLogo logo={row.logo} name={row.team} size={16} />
                <span className="flex-1 text-xs text-gray-700 font-medium truncate min-w-0">{row.displayName}</span>
                <span className="text-xs font-black text-gray-900 tabular-nums">{row.pts}</span>
              </>
            );
            return teamSlug ? (
              <a key={row.pos} href={`/${locale}/team/${canonicalTeamUrl(teamSlug)}`} className="flex items-center gap-2 px-4 py-2 no-underline hover:bg-gray-50 transition-colors">
                {inner}
              </a>
            ) : (
              <div key={row.pos} className="flex items-center gap-2 px-4 py-2">
                {inner}
              </div>
            );
          })}
        </div>
      )}

      <div className="px-4 py-2.5 border-t border-gray-100">
        <a href={`/${locale}/league/${activeKey}`} className="text-xs font-semibold text-emerald-600 hover:text-emerald-700">
          {isKo ? "전체 순위 보기 →" : "Full table →"}
        </a>
      </div>
    </div>
  );
}

// ─── Quick links bar ──────────────────────────────────────────────────────────

const LEAGUE_QUICK = [
  // Same naming style for every league (no mix of abbreviations and full names).
  { href: "epl",              flag: "🏴󠁧󠁢󠁥󠁮󠁧󠁿", en: "Premier League",   ko: "프리미어리그",   logo: `${CDN}/39.png`  },
  { href: "la-liga",          flag: "🇪🇸",          en: "LaLiga",           ko: "라리가",         logo: `${CDN}/140.png` },
  { href: "bundesliga",       flag: "🇩🇪",          en: "Bundesliga",       ko: "분데스리가",     logo: `${CDN}/78.png`  },
  { href: "serie-a",          flag: "🇮🇹",          en: "Serie A",          ko: "세리에 A",       logo: `${CDN}/135.png` },
  { href: "ligue-1",          flag: "🇫🇷",          en: "Ligue 1",          ko: "리그 1",         logo: `${CDN}/61.png`  },
  { href: "champions-league", flag: "🌍",           en: "Champions League", ko: "챔피언스리그",   logo: `${CDN}/2.png`   },
  { href: "k-league-1",       flag: "🇰🇷",          en: "K League 1",       ko: "K리그1",         logo: `${CDN}/292.png` },
];

const StarIcon = () => (
  <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
    <path strokeLinejoin="round" d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9L12 3.5z" />
  </svg>
);

export function QuickLinksBar({ locale }: { locale: Locale }) {
  const isKo = locale === "ko";
  return (
    <div className="bg-white border-b border-gray-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-0.5 overflow-x-auto py-2" style={{ scrollbarWidth: "none" }}>
          {/* Entry to the favourites saved in this browser (server-rendered link: no layout shift on hydration) */}
          <a
            href={`/${locale}/favorites`}
            data-home-favorites-link=""
            className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 mr-1 rounded-lg border border-amber-200 bg-amber-50 text-xs font-semibold text-amber-700 hover:bg-amber-100 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600"
          >
            <StarIcon />
            <span>{isKo ? "즐겨찾기" : "Favourites"}</span>
          </a>
          {LEAGUE_QUICK.map((l) => (
            <a
              key={l.href}
              href={`/${locale}/league/${l.href}`}
              className="shrink-0 flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold text-gray-600 hover:bg-emerald-50 hover:text-emerald-700 transition-colors whitespace-nowrap group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600"
            >
              <LeagueLogo logo={l.logo} name={isKo ? l.ko : l.en} flag={l.flag} size={22} className="group-hover:scale-110" />
              <span>{isKo ? l.ko : l.en}</span>
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── Date + LIVE filter bar ───────────────────────────────────────────────────

function MatchFilterBar({
  dates,
  liveCount,
  activeDate,
  activeView,
  locale,
  basePath,
}: {
  dates: string[];
  liveCount: number;
  activeDate: string | undefined;
  activeView: string | undefined;
  locale: Locale;
  basePath: string;
}) {
  const isKo = locale === "ko";
  const isLiveView = activeView === "live";
  const today = kstToday();

  function buildUrl(date?: string, view?: string) {
    const qs = new URLSearchParams();
    if (date) qs.set("date", date);
    if (view) qs.set("view", view);
    const q = qs.toString();
    return q ? `${basePath}?${q}` : basePath;
  }

  function dateLabel(dateKey: string) {
    const diffDays = Math.round(
      (new Date(dateKey).getTime() - new Date(today).getTime()) / 86400000
    );
    if (diffDays === 0) return isKo ? "오늘" : "Today";
    if (diffDays === 1) return isKo ? "내일" : "Tomorrow";
    if (diffDays === 2) return isKo ? "모레" : "Day after";
    return formatDateLabel(dateKey, locale, false);
  }

  return (
    <div data-match-filters className="flex flex-wrap items-center gap-1.5 pb-2">
      {/* "All" is the selected view only when neither a day nor LIVE is selected (one highlighted choice) */}
      <a
        href={buildUrl(undefined, undefined)}
        aria-current={!activeDate && !isLiveView ? "true" : undefined}
        className={`text-xs font-semibold px-3 py-1.5 rounded-full border transition-colors ${
          !activeDate && !isLiveView
            ? "bg-emerald-600 text-white border-emerald-600"
            : "bg-white text-gray-500 border-gray-200 hover:border-emerald-400 hover:text-emerald-600"
        }`}
      >
        {isKo ? "전체" : "All"}
      </a>

      {dates.slice(0, 3).map((d) => (
        <a
          key={d}
          href={buildUrl(d, isLiveView ? "live" : undefined)}
          aria-current={activeDate === d ? "true" : undefined}
          className={`text-xs font-semibold px-3 py-1.5 rounded-full border transition-colors ${
            activeDate === d
              ? "bg-emerald-600 text-white border-emerald-600"
              : "bg-white text-gray-500 border-gray-200 hover:border-emerald-400 hover:text-emerald-600"
          }`}
        >
          {dateLabel(d)}
        </a>
      ))}

      {(liveCount > 0 || isLiveView) && <span className="w-px h-4 bg-gray-200 mx-0.5 shrink-0" />}

      {(liveCount > 0 || isLiveView) && (
        <a
          href={buildUrl(activeDate, isLiveView ? undefined : "live")}
          aria-current={isLiveView ? "true" : undefined}
          className={`flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full border transition-colors ${
            isLiveView
              ? "bg-red-600 text-white border-red-600"
              : "bg-white text-red-500 border-red-200 hover:border-red-400"
          }`}
        >
          <span className="relative flex h-1.5 w-1.5 shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-red-500" />
          </span>
          {liveCount > 0 ? `LIVE (${liveCount})` : "LIVE"}
        </a>
      )}
    </div>
  );
}

// ─── Left league rail (xl+) ───────────────────────────────────────────────────

function HomeLeagueRail({ locale }: { locale: Locale }) {
  const isKo = locale === "ko";
  return (
    <aside aria-label={isKo ? "인기 리그" : "Popular Leagues"} className="sticky top-20">
      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
        <div className="px-4 py-3 border-b border-gray-100 bg-gray-50">
          <h2 className="text-xs font-bold text-gray-600 uppercase tracking-wide">
            {isKo ? "인기 리그" : "Popular Leagues"}
          </h2>
        </div>
        <div className="p-2 flex flex-col gap-0.5">
          {LEAGUE_QUICK.map((l) => (
            <a
              key={l.href}
              href={`/${locale}/league/${l.href}`}
              className="flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-gray-700 hover:bg-emerald-50 hover:text-emerald-700 transition-colors group"
            >
              <LeagueLogo
                logo={l.logo}
                name={isKo ? l.ko : l.en}
                flag={l.flag}
                size={22}
                className="shrink-0 group-hover:scale-110 transition-transform"
              />
              <span className="truncate">{isKo ? l.ko : l.en}</span>
            </a>
          ))}
        </div>
        <div className="border-t border-gray-100 p-2">
          <a
            href={`/${locale}/favorites`}
            data-home-favorites-link=""
            className="flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-semibold text-amber-700 hover:bg-amber-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600"
          >
            <StarIcon />
            <span>{isKo ? "내 즐겨찾기" : "My favourites"}</span>
          </a>
        </div>
      </div>
    </aside>
  );
}

// ─── Main layout ──────────────────────────────────────────────────────────────

export default function HomePageContent({
  locale,
  matchesState,
  footballSource,
  standingsData,
  standingsUnavailable = false,
  hotPosts,
  hotPostsFailed = false,
  dateFilter,
  viewFilter,
}: HomePageContentProps) {
  const isKo = locale === "ko";
  const matches = matchesState.status === "ok" ? matchesState.matches : [];
  const adBanner = process.env.NEXT_PUBLIC_ADSENSE_SLOT_BANNER ?? "0000000000";
  const adRect   = process.env.NEXT_PUBLIC_ADSENSE_SLOT_RECTANGLE ?? "1111111111";

  const uniqueDates = [...new Set(matches.map((m) => m.date ?? "").filter(Boolean))].sort();
  const validDate   = dateFilter && uniqueDates.includes(dateFilter) ? dateFilter : undefined;
  const isLiveView  = viewFilter === "live";
  const liveCount   = matches.filter((m) => m.status === "live").length;

  let filteredMatches = matches;
  if (validDate)  filteredMatches = filteredMatches.filter((m) => m.date === validDate);
  if (isLiveView) filteredMatches = filteredMatches.filter((m) => m.status === "live");

  const leagueGroups = groupMatchesByLeague(filteredMatches, locale);

  const today = kstToday();
  const sectionTitle = (() => {
    if (isLiveView) return isKo ? "⚽ LIVE 경기" : "⚽ Live Matches";
    if (!validDate)  return isKo ? "⚽ 경기 일정" : "⚽ Match Schedule";
    const diffDays = Math.round((new Date(validDate).getTime() - new Date(today).getTime()) / 86400000);
    if (diffDays === 0) return isKo ? "⚽ 오늘의 경기" : "⚽ Today's Matches";
    if (diffDays === 1) return isKo ? "⚽ 내일의 경기" : "⚽ Tomorrow's Matches";
    const dateStr = formatDateLabel(validDate, locale, false);
    return isKo ? `⚽ ${dateStr} 경기` : `⚽ ${dateStr} Matches`;
  })();

  return (
    <>
      {/* ── Top ad ── (data-home-top-ad: collapsed by globals.css when the unit is unfilled; not rendered at
          all when ads are not configured, so no empty grey band is left) */}
      {isAdConfigured(adBanner) && (
        <div data-home-top-ad="" className="bg-gray-50 border-b border-gray-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3">
            <AdBanner slot={adBanner} />
          </div>
        </div>
      )}

      {/* ── Main 3-col portal layout ── */}
      <div className="bg-gray-50 min-h-screen">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[220px_minmax(0,1fr)_320px] gap-6">

            {/* ── LEFT — league rail (xl only, display:none below xl) ── */}
            <div className="hidden xl:block">
              <HomeLeagueRail locale={locale} />
            </div>

            {/* ── CENTER — main content ── */}
            <div className="min-w-0 flex flex-col gap-6">

              {/* Today's Matches — grouped by league */}
              <section id="matches" data-football-source={footballSource}>
                <SectionHeader
                  title={sectionTitle}
                  href={`/${locale}/leagues`}
                  linkLabel={isKo ? "전체 리그" : "All leagues"}
                />

                {matchesState.status === "ok" && (
                  <MatchFilterBar
                    dates={uniqueDates}
                    liveCount={liveCount}
                    activeDate={validDate}
                    activeView={isLiveView ? "live" : undefined}
                    locale={locale}
                    basePath={`/${locale}`}
                  />
                )}

                {matchesState.status === "ok" && matchesState.partial && (
                  <div
                    role="status"
                    data-home-state="partial"
                    className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5"
                  >
                    <p className="text-xs text-amber-800">
                      {isKo
                        ? "일부 리그의 경기 정보를 불러오지 못했습니다."
                        : "Some leagues could not be loaded."}
                    </p>
                    <HomeRetryButton locale={locale} retryAfterSec={matchesState.retryAfterSec} />
                  </div>
                )}

                {matchesState.status === "error" ? (
                  <StatusBox
                    tone="error"
                    retry
                    retryAfterSec={matchesState.retryAfterSec}
                    locale={locale}
                    message={isKo
                      ? "경기 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요."
                      : "Couldn't load matches. Please try again in a moment."}
                  />
                ) : matchesState.status === "unavailable" ? (
                  <StatusBox
                    tone="error"
                    locale={locale}
                    message={isKo
                      ? "지금은 경기 정보를 제공할 수 없습니다."
                      : "Match data is not available right now."}
                  />
                ) : leagueGroups.length === 0 ? (
                  <StatusBox
                    tone="empty"
                    locale={locale}
                    message={isLiveView
                      ? (isKo ? "현재 진행 중인 경기가 없습니다" : "No live matches right now")
                      : (isKo ? "예정된 경기가 없습니다" : "No upcoming matches")}
                  />
                ) : (
                  <div className="flex flex-col gap-3">
                    {leagueGroups.map((group) => (
                      <div
                        key={group.leagueSlug}
                        className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm"
                      >
                        {/* League header */}
                        <div className="flex items-center gap-2 px-4 py-2.5 bg-gray-50 border-b border-gray-100">
                          <LeagueLogo
                            logo={group.leagueLogo ?? group.leagueFlag}
                            name={group.leagueName}
                            flag={group.leagueFlag}
                            size={20}
                          />
                          <span className="text-sm font-bold text-gray-700 flex-1 min-w-0 truncate">
                            {group.leagueName}
                          </span>
                          {group.allMatches.some((m) => m.status === "live") && (
                            <span className="flex items-center gap-1 text-[11px] font-bold text-red-600">
                              <span className="relative flex h-1.5 w-1.5">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-red-500" />
                              </span>
                              LIVE
                            </span>
                          )}
                          <a
                            href={`/${locale}/league/${group.leagueSlug}`}
                            className="text-[11px] font-semibold text-emerald-600 hover:text-emerald-700 shrink-0"
                          >
                            {isKo ? "전체 →" : "All →"}
                          </a>
                        </div>

                        {/* Match rows — 날짜별 서브 그룹 */}
                        <div className="divide-y divide-gray-50">
                          {group.dayGroups.map((dayGroup) => (
                            <div key={dayGroup.dateKey}>
                              {/* 날짜 구분선 */}
                              <div className="flex items-center gap-2 px-4 py-1.5 bg-gray-50/60 border-b border-gray-100">
                                <span className={`text-[11px] font-bold ${dayGroup.isToday ? "text-emerald-600" : "text-gray-400"}`}>
                                  {dayGroup.dateLabel}
                                </span>
                              </div>
                              {dayGroup.matches.map((match) => (
                                <MatchRow key={match.id} match={match} locale={locale} />
                              ))}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Mid ad */}
              <AdBanner slot={adBanner} />

              {/* Community Hot Posts */}
              <section>
                <SectionHeader
                  title={isKo ? "🔥 커뮤니티 인기 글" : "🔥 Hot Community Posts"}
                  href={`/${locale}/community`}
                  linkLabel={isKo ? "커뮤니티 전체" : "View all"}
                />
                <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
                  {hotPostsFailed ? (
                    <div role="alert" data-home-state="posts-error" className="py-10 px-4 flex flex-col items-center gap-3 text-center">
                      <p className="text-sm text-gray-600">
                        {isKo ? "인기 글을 불러오지 못했습니다." : "Couldn't load posts."}
                      </p>
                      <HomeRetryButton locale={locale} />
                    </div>
                  ) : hotPosts.length === 0 ? (
                    // listHotPosts only ranks posts of the last 30 days: say so instead of "no posts"
                    <div role="status" data-home-state="posts-empty" className="py-10 px-4 flex flex-col items-center gap-2 text-center">
                      <p className="text-sm text-gray-500">
                        {isKo ? "최근 30일 동안 올라온 인기 글이 없습니다." : "No hot posts in the last 30 days."}
                      </p>
                      <a href={`/${locale}/community?sort=latest`} className="text-xs font-semibold text-emerald-600 hover:text-emerald-700">
                        {isKo ? "최신 글 보기 →" : "See latest posts →"}
                      </a>
                    </div>
                  ) : (
                    <div className="divide-y divide-gray-100">
                      {hotPosts.map((post) => (
                        <PostRow key={post.id} post={post} locale={locale} />
                      ))}
                    </div>
                  )}
                  <div className="px-4 py-3 border-t border-gray-100 bg-gray-50 flex items-center justify-between">
                    <a href={`/${locale}/community`} className="text-xs font-semibold text-emerald-600 hover:text-emerald-700">
                      {isKo ? "전체 커뮤니티 보기 →" : "Browse all discussions →"}
                    </a>
                    <a href={`/${locale}/community/write`} className="text-xs text-gray-400 hover:text-gray-600">
                      ✏️ {isKo ? "글쓰기" : "New post"}
                    </a>
                  </div>
                </div>
              </section>

              <AdBanner slot={adBanner} />
            </div>

            {/* ── RIGHT — sidebar ── */}
            <div className="min-w-0 flex flex-col gap-5">

              {/* League standings mini */}
              <StandingsMiniClient standingsData={standingsData} locale={locale} unavailable={standingsUnavailable} />

              {/* AI Analysis CTA */}
              <a
                href={`/${locale}/analysis`}
                className="block bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-shadow"
              >
                <div className="p-5">
                  <div className="flex items-center gap-2.5 mb-3">
                    <span className="text-2xl">🤖</span>
                    <div>
                      <div className="text-sm font-bold text-gray-900">
                        {isKo ? "AI 경기 분석" : "AI Match Analysis"}
                      </div>
                      <div className="text-xs text-gray-500">
                        {isKo ? "데이터 기반 인사이트" : "Data-driven insights"}
                      </div>
                    </div>
                  </div>
                  <p className="text-xs text-gray-500 leading-relaxed mb-3">
                    {isKo
                      ? "팀 폼, 상대 전적, 통계 트렌드를 분석한 AI 프리뷰 및 리캡."
                      : "AI-generated previews and recaps based on team form, H2H and statistical trends."}
                  </p>
                  <span className="inline-block text-xs font-bold text-emerald-600 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-1.5 hover:bg-emerald-50 transition-colors">
                    {isKo ? "분석 보기 →" : "View analysis →"}
                  </span>
                </div>
              </a>

              {/* Notice widget */}
              <NoticeWidget locale={locale} />

              {/* Attendance CTA */}
              <a
                href={`/${locale}/attendance`}
                className="flex items-center gap-3 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3.5 hover:bg-amber-100 transition-colors"
              >
                <span className="text-2xl shrink-0">🎯</span>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-bold text-amber-800">
                    {isKo ? "출석 체크" : "Daily Check-in"}
                  </div>
                  <div className="text-xs text-amber-600 mt-0.5">
                    {isKo ? "포인트를 모아 랭킹에 도전하세요" : "Collect points and climb the rankings"}
                  </div>
                </div>
                <span className="text-xs font-semibold text-amber-700 shrink-0">
                  {isKo ? "참여" : "Go"} →
                </span>
              </a>

              {/* Sticky ad */}
              <AdSidebar slot={adRect} />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
