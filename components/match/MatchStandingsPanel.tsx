/**
 * MatchStandingsPanel — shows the league standings table with both teams highlighted.
 */

import type { Locale } from "@/lib/i18n";
import type { StandingEntry } from "@/lib/football/types";
import { TeamLogo } from "@/components/ui/TeamLogo";
import { descriptionToZone, ZONE_COLOR } from "@/lib/football/standingZones";

interface MatchStandingsPanelProps {
  locale: Locale;
  standings: StandingEntry[] | null;
  homeTeamId: number;
  awayTeamId: number;
  leagueName: string;
  leagueSlug: string;
}

export default function MatchStandingsPanel({
  locale,
  standings,
  homeTeamId,
  awayTeamId,
  leagueName,
  leagueSlug,
}: MatchStandingsPanelProps) {
  const isKo = locale === "ko";

  if (!standings || standings.length === 0) {
    return (
      <section className="flex flex-col items-center gap-2 rounded-xl border border-gray-200 bg-white px-6 py-10 text-center">
        <span className="text-2xl" aria-hidden="true">📊</span>
        <p className="text-[13px] text-gray-500">
          {isKo ? "이 대회의 순위 정보가 없습니다." : "Standings are not available for this competition."}
        </p>
      </section>
    );
  }

  const rows = [...standings].sort((a, b) => a.rank - b.rank);

  return (
    <section className="rounded-xl border border-gray-200 bg-white overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 bg-gray-50">
        <h3 className="text-sm font-bold text-gray-800">{leagueName}</h3>
        <a
          href={`/${locale}/league/${leagueSlug}/standings`}
          className="text-xs font-semibold text-emerald-600 hover:text-emerald-700"
        >
          {isKo ? "전체 보기 →" : "Full table →"}
        </a>
      </div>

      {/* Header */}
      <div className="grid items-center grid-cols-[28px_minmax(0,1fr)_32px_32px_32px_36px_36px] px-3 py-2 border-b border-gray-100 bg-gray-50/50">
        <span className="text-[10px] font-bold text-gray-400 text-center">#</span>
        <span className="text-[10px] font-bold text-gray-400">{isKo ? "클럽" : "Club"}</span>
        <span className="text-[10px] font-bold text-gray-400 text-center">{isKo ? "경기" : "MP"}</span>
        <span className="text-[10px] font-bold text-gray-400 text-center">{isKo ? "승" : "W"}</span>
        <span className="text-[10px] font-bold text-gray-400 text-center">{isKo ? "패" : "L"}</span>
        <span className="text-[10px] font-bold text-gray-400 text-center">{isKo ? "득실" : "GD"}</span>
        <span className="text-[10px] font-bold text-gray-400 text-center">{isKo ? "승점" : "Pts"}</span>
      </div>

      <div className="divide-y divide-gray-50">
        {rows.map((entry) => {
          const isMatch = entry.team.id === homeTeamId || entry.team.id === awayTeamId;
          const zone = descriptionToZone(entry.description);
          const zoneColor = zone ? ZONE_COLOR[zone] : undefined;
          const name = isKo ? (entry.team.nameKo ?? entry.team.name) : entry.team.name;
          const gd = entry.goalDifference;
          const gdStr = gd > 0 ? `+${gd}` : String(gd);

          return (
            <div
              key={entry.team.id}
              className={`grid items-center grid-cols-[28px_minmax(0,1fr)_32px_32px_32px_36px_36px] px-3 py-2 transition-colors ${
                isMatch ? "bg-emerald-50/60" : "hover:bg-gray-50"
              }`}
              style={{ borderLeft: zoneColor ? `3px solid ${zoneColor}` : "3px solid transparent" }}
            >
              <span
                className="text-xs font-bold text-center tabular-nums"
                style={{ color: zoneColor ?? "#9ca3af" }}
              >
                {entry.rank}
              </span>

              <div className="flex items-center gap-1.5 min-w-0">
                <TeamLogo logo={entry.team.logo} name={name} size={18} />
                <span className={`text-xs truncate ${isMatch ? "font-bold text-gray-900" : "font-medium text-gray-700"}`}>
                  {name}
                </span>
              </div>

              <span className="text-[11px] text-gray-500 text-center tabular-nums">{entry.played}</span>
              <span className="text-[11px] text-gray-700 text-center tabular-nums font-medium">{entry.won}</span>
              <span className="text-[11px] text-gray-500 text-center tabular-nums">{entry.lost}</span>
              <span
                className="text-[11px] text-center tabular-nums font-semibold"
                style={{ color: gd > 0 ? "#059669" : gd < 0 ? "#ef4444" : "#6b7280" }}
              >
                {gdStr}
              </span>
              <span className={`text-xs text-center tabular-nums ${isMatch ? "font-black text-gray-900" : "font-bold text-gray-900"}`}>
                {entry.points}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
