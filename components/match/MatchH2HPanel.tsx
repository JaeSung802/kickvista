/**
 * MatchH2HPanel — head-to-head record between the two teams.
 */

import type { Locale } from "@/lib/i18n";
import type { H2HData } from "@/lib/football/types";
import { TeamLogo } from "@/components/ui/TeamLogo";

interface MatchH2HPanelProps {
  locale: Locale;
  h2h: H2HData | null;
  homeTeamName: string;
  awayTeamName: string;
  homeLogo?: string;
  awayLogo?: string;
}

export default function MatchH2HPanel({
  locale,
  h2h,
  homeTeamName,
  awayTeamName,
  homeLogo,
  awayLogo,
}: MatchH2HPanelProps) {
  const isKo = locale === "ko";

  if (!h2h || h2h.matches.length === 0) {
    return (
      <section className="flex flex-col items-center gap-2 rounded-xl border border-gray-200 bg-white px-6 py-10 text-center">
        <span className="text-2xl" aria-hidden="true">📋</span>
        <p className="text-[13px] text-gray-500">
          {isKo ? "상대 전적 정보가 없습니다." : "No head-to-head data available."}
        </p>
      </section>
    );
  }

  const { summary, matches } = h2h;
  const total = summary.team1Wins + summary.team2Wins + summary.draws;
  const t1Pct = total > 0 ? Math.round((summary.team1Wins / total) * 100) : 0;
  const drawPct = total > 0 ? Math.round((summary.draws / total) * 100) : 0;
  const t2Pct = total > 0 ? 100 - t1Pct - drawPct : 0;

  return (
    <section className="flex flex-col gap-4">
      {/* Summary card */}
      <div className="rounded-xl border border-gray-200 bg-white overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-100 bg-gray-50">
          <h3 className="text-sm font-bold text-gray-800">
            {isKo ? "상대 전적 요약" : "Head-to-Head Summary"}
          </h3>
        </div>

        <div className="p-4">
          {/* Team logos + win counts */}
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              {homeLogo && <TeamLogo logo={homeLogo} name={homeTeamName} size={28} />}
              <div>
                <div className="text-sm font-bold text-gray-900">{homeTeamName}</div>
                <div className="text-lg font-black text-emerald-600 tabular-nums">{summary.team1Wins}</div>
              </div>
            </div>

            <div className="text-center">
              <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">
                {isKo ? "무승부" : "Draws"}
              </div>
              <div className="text-lg font-black text-gray-500 tabular-nums">{summary.draws}</div>
            </div>

            <div className="flex items-center gap-2">
              <div className="text-right">
                <div className="text-sm font-bold text-gray-900">{awayTeamName}</div>
                <div className="text-lg font-black text-emerald-600 tabular-nums">{summary.team2Wins}</div>
              </div>
              {awayLogo && <TeamLogo logo={awayLogo} name={awayTeamName} size={28} />}
            </div>
          </div>

          {/* Win distribution bar */}
          <div className="flex h-3 rounded-full overflow-hidden bg-gray-100">
            {t1Pct > 0 && (
              <div
                className="h-full bg-emerald-500 transition-all"
                style={{ width: `${t1Pct}%` }}
                title={`${homeTeamName}: ${t1Pct}%`}
              />
            )}
            {drawPct > 0 && (
              <div
                className="h-full bg-gray-400 transition-all"
                style={{ width: `${drawPct}%` }}
                title={`${isKo ? "무승부" : "Draw"}: ${drawPct}%`}
              />
            )}
            {t2Pct > 0 && (
              <div
                className="h-full bg-blue-500 transition-all"
                style={{ width: `${t2Pct}%` }}
                title={`${awayTeamName}: ${t2Pct}%`}
              />
            )}
          </div>
          <div className="flex justify-between mt-1">
            <span className="text-[10px] text-gray-400">{t1Pct}%</span>
            <span className="text-[10px] text-gray-400">{drawPct}%</span>
            <span className="text-[10px] text-gray-400">{t2Pct}%</span>
          </div>

          <div className="mt-3 text-center text-xs text-gray-400">
            {isKo ? `최근 ${matches.length}경기 기준` : `Based on last ${matches.length} matches`}
          </div>
        </div>
      </div>

      {/* Recent matches list */}
      <div className="rounded-xl border border-gray-200 bg-white overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-100 bg-gray-50">
          <h3 className="text-sm font-bold text-gray-800">
            {isKo ? "최근 경기" : "Recent Matches"}
          </h3>
        </div>

        <div className="divide-y divide-gray-50">
          {matches.map((m, idx) => {
            const dateStr = new Date(m.date).toLocaleDateString(isKo ? "ko-KR" : "en-GB", {
              year: "numeric",
              month: "short",
              day: "numeric",
            });

            return (
              <div key={idx} className="flex items-center justify-between px-4 py-3">
                <span className="text-xs text-gray-400 w-20 shrink-0">{dateStr}</span>
                <div className="flex items-center gap-2 flex-1 min-w-0 justify-end">
                  <span className={`text-xs truncate ${m.result === "home" ? "font-bold text-gray-900" : "text-gray-500"}`}>
                    {m.homeTeam}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 mx-3 shrink-0">
                  <span className="text-sm font-black text-gray-900 tabular-nums">{m.homeScore}</span>
                  <span className="text-gray-300 text-xs">-</span>
                  <span className="text-sm font-black text-gray-900 tabular-nums">{m.awayScore}</span>
                </div>
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  <span className={`text-xs truncate ${m.result === "away" ? "font-bold text-gray-900" : "text-gray-500"}`}>
                    {m.awayTeam}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
