/**
 * Home "featured match": the one match worth opening first — a live one, otherwise the next kick-off in the
 * highest-priority league, otherwise the latest result. Rendered on the dark scoreboard surface (globals.css .scoreboard).
 */
import type { Locale } from "@/lib/i18n";
import type { MatchViewModel } from "@/lib/football/adapters";
import { TeamLogo } from "@/components/ui/TeamLogo";
import { PitchLines } from "@/components/ui/PitchLines";

/** Groups come in league-priority order; each group's matches are sorted live-first, then by kick-off. */
export function pickFeaturedMatch(groups: { allMatches: MatchViewModel[] }[]): MatchViewModel | undefined {
  const all = groups.flatMap((g) => g.allMatches);
  const latestFinished = all.filter((m) => m.status === "finished")
    .sort((a, b) => `${b.date ?? ""}${b.time ?? ""}`.localeCompare(`${a.date ?? ""}${a.time ?? ""}`))[0];
  return all.find((m) => m.status === "live") ?? all.find((m) => m.status === "upcoming") ?? latestFinished;
}

export default function FeaturedMatch({ match, locale, dayLabel }: { match: MatchViewModel; locale: Locale; dayLabel?: string }) {
  const isKo = locale === "ko";
  const live = match.status === "live";
  const hasScore = (live || match.status === "finished") && match.homeScore !== undefined && match.awayScore !== undefined;
  const label = `${match.homeTeam} ${isKo ? "대" : "vs"} ${match.awayTeam}, ${match.league}`;

  return (
    <a href={`/${locale}/match/${match.id}`} aria-label={label} data-featured-match={match.id}
      className="scoreboard group block rounded-2xl px-4 pb-5 pt-4 sm:px-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2">
      <PitchLines className="text-white/[0.06]" />
      <div className="relative">
        <div className="flex items-center justify-between gap-3 text-xs">
          <span className="truncate font-semibold text-white/80">{match.league}</span>
          {live ? (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-red-500/15 px-2.5 py-0.5 font-bold text-red-300 ring-1 ring-red-400/40">
              <span className="live-dot h-1.5 w-1.5 rounded-full bg-red-400" aria-hidden="true" />
              {isKo ? "진행 중" : "Live"}{match.minute ? ` ${match.minute}'` : ""}
            </span>
          ) : (
            <span className="shrink-0 font-medium text-white/60">
              {match.status === "finished" ? `${dayLabel ?? ""} ${isKo ? "경기 종료" : "Full time"}`.trim() : dayLabel}
            </span>
          )}
        </div>

        <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
          <Side name={match.homeTeam} logo={match.homeLogo} />
          <div className="flex min-w-[5.5rem] flex-col items-center font-score">
            {hasScore ? (
              <span className="flex items-baseline gap-1.5 text-5xl font-bold leading-none tabular-nums">
                {match.homeScore}<span className="text-3xl text-white/30" aria-hidden="true">:</span>{match.awayScore}
              </span>
            ) : (
              <span className="text-5xl font-bold leading-none tabular-nums">{match.time ?? "VS"}</span>
            )}
          </div>
          <Side name={match.awayTeam} logo={match.awayLogo} />
        </div>

        <p className="mt-4 text-center text-xs font-semibold text-emerald-300 group-hover:text-emerald-200">
          {live ? (isKo ? "실시간 기록 보기" : "Follow live") : match.status === "finished" ? (isKo ? "경기 기록 보기" : "Match report") : (isKo ? "경기 정보 보기" : "Match details")}
        </p>
      </div>
    </a>
  );
}

function Side({ name, logo }: { name: string; logo?: string }) {
  return (
    <div className="flex min-w-0 flex-col items-center gap-2 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white p-1.5">
        <TeamLogo logo={logo} name={name} size={40} />
      </span>
      <span className="w-full break-keep wrap-break-word text-sm font-bold leading-tight">{name}</span>
    </div>
  );
}
