"use client";
/**
 * HomeMatchList — home match schedule: title, date/LIVE filter and league groups.
 *
 * The home page is cached (ISR) and is the same HTML for every URL, so the server sends every match
 * (grouped, with labels) and the ?date= / ?view=live filter is applied here after hydration. A filter
 * click updates the list and the URL in place (pushState; back/forward re-read it).
 */

import { useEffect, useState, type MouseEvent, type ReactNode } from "react";
import type { Locale } from "@/lib/i18n";
import type { MatchViewModel } from "@/lib/football/adapters";
import { ChevronRightIcon } from "@/components/ui/icons";
import { TeamLogo } from "@/components/ui/TeamLogo";
import { LeagueLogo } from "@/components/ui/LeagueLogo";
import { SectionHeader } from "./SectionHeader";
import HomeRetryButton from "./HomeRetryButton";

export interface DayGroup {
  dateKey: string;
  dateLabel: string;
  isToday: boolean;
  matches: MatchViewModel[];
}

export interface LeagueGroup {
  leagueSlug: string;
  leagueName: string;
  leagueFlag: string;
  leagueLogo?: string;
  dayGroups: DayGroup[];
  allMatches: MatchViewModel[];
}

/** One match day: chip label (filter bar) and section title, both made on the server. */
export interface DateOption {
  key: string;
  chip: string;
  title: string;
}

interface Filter {
  date?: string;
  live: boolean;
}

function filterHref(locale: Locale, { date, live }: Filter): string {
  const qs = new URLSearchParams();
  if (date) qs.set("date", date);
  if (live) qs.set("view", "live");
  const q = qs.toString();
  return q ? `/${locale}?${q}` : `/${locale}`;
}

// ─── Empty / failure message box ──────────────────────────────────────────────

export function StatusBox({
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
      className="card py-12 px-4 text-center flex flex-col items-center gap-3"
    >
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
          hasScore ? `font-bold ${isLive ? "text-red-600" : "text-gray-900"}` : "font-semibold text-gray-500"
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

// ─── Date + LIVE filter bar ───────────────────────────────────────────────────

function MatchFilterBar({
  dates,
  liveCount,
  filter,
  locale,
  onSelect,
}: {
  dates: DateOption[];
  liveCount: number;
  filter: Filter;
  locale: Locale;
  onSelect: (e: MouseEvent<HTMLAnchorElement>, next: Filter) => void;
}) {
  const isKo = locale === "ko";
  const { date: activeDate, live: isLiveView } = filter;
  // Real links (new tab, no-JS); a plain click filters in place.
  const link = (next: Filter) => ({ href: filterHref(locale, next), onClick: (e: MouseEvent<HTMLAnchorElement>) => onSelect(e, next) });

  return (
    <div data-match-filters className="flex flex-wrap items-center gap-1.5 pb-2">
      {/* "All" is the selected view only when neither a day nor LIVE is selected (one highlighted choice) */}
      <a
        {...link({ live: false })}
        aria-current={!activeDate && !isLiveView ? "true" : undefined}
        className={`text-xs font-semibold px-3 py-1.5 rounded-full border transition-colors ${
          !activeDate && !isLiveView
            ? "bg-emerald-600 text-white border-emerald-600"
            : "bg-white text-gray-600 border-gray-200 hover:border-gray-300 hover:text-gray-900"
        }`}
      >
        {isKo ? "전체" : "All"}
      </a>

      {dates.slice(0, 3).map((d) => (
        <a
          key={d.key}
          {...link({ date: d.key, live: isLiveView })}
          aria-current={activeDate === d.key ? "true" : undefined}
          className={`text-xs font-semibold px-3 py-1.5 rounded-full border transition-colors ${
            activeDate === d.key
              ? "bg-emerald-600 text-white border-emerald-600"
              : "bg-white text-gray-600 border-gray-200 hover:border-gray-300 hover:text-gray-900"
          }`}
        >
          {d.chip}
        </a>
      ))}

      {(liveCount > 0 || isLiveView) && <span className="w-px h-4 bg-gray-200 mx-0.5 shrink-0" />}

      {(liveCount > 0 || isLiveView) && (
        <a
          {...link({ date: activeDate, live: !isLiveView })}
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

// ─── Section ──────────────────────────────────────────────────────────────────

export default function HomeMatchList({
  locale,
  groups,
  dates,
  liveCount,
  showFilters,
  notice,
  failure,
}: {
  locale: Locale;
  /** Every match, grouped on the server (unfiltered). */
  groups: LeagueGroup[];
  dates: DateOption[];
  liveCount: number;
  showFilters: boolean;
  /** Partial-load notice, under the filters. */
  notice?: ReactNode;
  /** Error / unavailable box, shown instead of the list. */
  failure?: ReactNode;
}) {
  const isKo = locale === "ko";
  const [filter, setFilter] = useState<Filter>({ live: false });

  useEffect(() => {
    const read = () => {
      const q = new URLSearchParams(window.location.search);
      const date = q.get("date");
      setFilter({ date: dates.some((d) => d.key === date) ? (date as string) : undefined, live: q.get("view") === "live" });
    };
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, [dates]);

  function select(e: MouseEvent<HTMLAnchorElement>, next: Filter) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    window.history.pushState(null, "", filterHref(locale, next));
    setFilter(next);
  }

  const leagueGroups = groups.flatMap((g) => {
    const dayGroups = g.dayGroups
      .filter((d) => !filter.date || d.dateKey === filter.date)
      .map((d) => (filter.live ? { ...d, matches: d.matches.filter((m) => m.status === "live") } : d))
      .filter((d) => d.matches.length > 0);
    return dayGroups.length ? [{ ...g, dayGroups, allMatches: dayGroups.flatMap((d) => d.matches) }] : [];
  });

  const title = filter.live ? (isKo ? "LIVE 경기" : "Live Matches")
    : filter.date ? (dates.find((d) => d.key === filter.date)?.title ?? "")
    : (isKo ? "경기 일정" : "Match Schedule");

  return (
    <>
      <SectionHeader
        title={title}
        href={`/${locale}/leagues`}
        linkLabel={isKo ? "전체 리그" : "All leagues"}
      />

      {showFilters && (
        <MatchFilterBar dates={dates} liveCount={liveCount} filter={filter} locale={locale} onSelect={select} />
      )}

      {notice}

      {failure ?? (leagueGroups.length === 0 ? (
        <StatusBox
          tone="empty"
          locale={locale}
          message={filter.live
            ? (isKo ? "현재 진행 중인 경기가 없습니다" : "No live matches right now")
            : (isKo ? "예정된 경기가 없습니다" : "No upcoming matches")}
        />
      ) : (
        <div className="flex flex-col gap-3">
          {leagueGroups.map((group) => (
            <div
              key={group.leagueSlug}
              className="card overflow-hidden"
            >
              {/* League header */}
              <div className="flex items-center gap-2 px-4 pt-3.5 pb-1.5">
                <LeagueLogo
                  logo={group.leagueLogo ?? group.leagueFlag}
                  name={group.leagueName}
                  flag={group.leagueFlag}
                  size={20}
                />
                <span className="text-sm font-bold text-gray-900 flex-1 min-w-0 truncate">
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
                  aria-label={isKo ? `${group.leagueName} 전체 경기` : `All ${group.leagueName} matches`}
                  className="flex items-center text-[12px] font-medium text-gray-400 hover:text-gray-900 shrink-0"
                >
                  {isKo ? "전체" : "All"}
                  <ChevronRightIcon />
                </a>
              </div>

              {/* Match rows — 날짜별 서브 그룹 */}
              <div className="pb-1.5">
                {group.dayGroups.map((dayGroup) => (
                  <div key={dayGroup.dateKey}>
                    {/* 날짜 구분선 */}
                    <div className="flex items-center gap-2 px-4 pt-2.5 pb-1">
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
      ))}
    </>
  );
}
