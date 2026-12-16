"use client";

import { useState } from "react";
import { ChevronRightIcon } from "@/components/ui/icons";
import type { Locale } from "@/lib/i18n";
import type { StandingsMap } from "./HomePageContent";
import { LeagueLogo } from "@/components/ui/LeagueLogo";
import { TeamLogo } from "@/components/ui/TeamLogo";
import { TEAM_REGISTRY } from "@/lib/football/teamRegistry";
import { canonicalTeamUrl } from "@/lib/football/slugs";

const TEAM_BY_ID = new Map(Object.entries(TEAM_REGISTRY).map(([slug, t]) => [t.id, slug]));

const CDN = "https://media.api-sports.io/football/leagues";

const LEAGUE_TABS = [
  { key: "premier-league", labelKo: "EPL",   labelEn: "EPL",  flag: "🏴󠁧󠁢󠁥󠁮󠁧󠁿", logo: `${CDN}/39.png`  },
  { key: "la-liga",        labelKo: "라리가", labelEn: "Liga", flag: "🇪🇸",          logo: `${CDN}/140.png` },
  { key: "bundesliga",     labelKo: "분데",   labelEn: "BL",   flag: "🇩🇪",          logo: `${CDN}/78.png`  },
  { key: "serie-a",        labelKo: "세리에", labelEn: "SA",   flag: "🇮🇹",          logo: `${CDN}/135.png` },
];

interface Props {
  standingsData: StandingsMap;
  locale: Locale;
  /** true when there is no real football data source — standings were not requested */
  unavailable?: boolean;
}

export default function StandingsMiniClient({ standingsData, locale, unavailable = false }: Props) {
  const isKo = locale === "ko";

  // Default to first league that has data
  const firstAvailable = LEAGUE_TABS.find((t) => standingsData[t.key])?.key ?? "premier-league";
  const [activeKey, setActiveKey] = useState(firstAvailable);

  const activeTab = LEAGUE_TABS.find((t) => t.key === activeKey)!;
  const rows = (standingsData[activeKey] ?? []).slice(0, 6);

  return (
    <div className="card overflow-hidden">
      {/* Header */}
      <div className="px-4 pt-3.5 pb-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <LeagueLogo logo={activeTab.logo} name={activeTab.labelEn} flag={activeTab.flag} size={20} />
          <h3 className="text-[13px] font-bold text-gray-900">
            {isKo ? "리그 순위" : "Standings"}
          </h3>
        </div>

        {/* League switcher — buttons, not links */}
        <div className="flex items-center gap-1">
          {LEAGUE_TABS.map((tab) => {
            if (!standingsData[tab.key]) return null;
            const isActive = tab.key === activeKey;
            return (
              <button
                key={tab.key}
                onClick={() => setActiveKey(tab.key)}
                title={isKo ? tab.labelKo : tab.labelEn}
                aria-pressed={isActive}
                style={{ background: "none", border: "none", padding: 0, cursor: "pointer" }}
                className={`flex items-center justify-center w-8 h-8 rounded-lg transition-all ${
                  isActive
                    ? "bg-gray-100"
                    : "hover:bg-gray-100 opacity-50 hover:opacity-100"
                }`}
              >
                <LeagueLogo
                  logo={tab.logo}
                  name={isKo ? tab.labelKo : tab.labelEn}
                  flag={tab.flag}
                  size={22}
                  isActive={isActive}
                />
              </button>
            );
          })}
        </div>
      </div>

      {/* Standings table */}
      <div
        key={activeKey}
        style={{ animation: "fadeIn 0.18s ease" }}
      >
        {rows.length === 0 ? (
          // A missing table is a failed or skipped request (the provider returns
          // null for both), never an empty league — so say it can't be shown.
          <p className="text-xs text-gray-400 text-center py-6" data-home-state="standings-none">
            {unavailable
              ? (isKo ? "지금은 순위 정보를 제공할 수 없습니다" : "Standings are not available right now")
              : (isKo ? "순위 정보를 불러오지 못했습니다" : "Couldn't load standings")}
          </p>
        ) : (
          <>
            {/* Column labels */}
            <div className="flex items-center gap-2 px-4 py-1.5 border-b border-gray-50">
              <span className="text-[10px] text-gray-400 w-4 shrink-0">#</span>
              <span className="flex-1 text-[10px] text-gray-400 min-w-0">
                {isKo ? "팀" : "Team"}
              </span>
              <span className="text-[10px] text-gray-400 w-6 text-center">P</span>
              <span className="text-[10px] text-gray-400 w-6 text-center">GD</span>
              <span className="text-[10px] text-gray-400 w-6 text-center font-bold">PTS</span>
            </div>

            <div className="divide-y divide-gray-50">
              {rows.map((row) => {
                const teamSlug = TEAM_BY_ID.get(row.teamId);
                const inner = (
                  <>
                    <span className="text-xs font-bold text-gray-400 w-4 shrink-0">{row.pos}</span>
                    <TeamLogo logo={row.logo} name={row.team} size={16} />
                    <span className="flex-1 text-xs text-gray-700 font-medium truncate min-w-0">
                      {row.displayName}
                    </span>
                    <span className="text-[11px] text-gray-400 tabular-nums w-6 text-center">{row.played}</span>
                    <span className={`text-[11px] tabular-nums w-6 text-center ${
                      row.gd?.startsWith("+") ? "text-emerald-600" : row.gd?.startsWith("-") ? "text-red-500" : "text-gray-400"
                    }`}>
                      {row.gd ?? "0"}
                    </span>
                    <span className="text-xs font-bold text-gray-900 tabular-nums w-6 text-center">{row.pts}</span>
                  </>
                );
                return teamSlug ? (
                  <a key={row.pos} href={`/${locale}/team/${canonicalTeamUrl(teamSlug)}`} className="flex items-center gap-2 px-4 py-2 no-underline hover:bg-gray-50 transition-colors">
                    {inner}
                  </a>
                ) : (
                  <div key={row.pos} className="flex items-center gap-2 px-4 py-2 hover:bg-gray-50 transition-colors">
                    {inner}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      <div className="px-4 py-2.5 border-t border-gray-100">
        <a
          href={`/${locale}/league/${activeKey}`}
          className="tap flex items-center gap-0.5 text-xs font-medium text-gray-500 hover:text-gray-900"
        >
          {isKo ? "전체 순위 보기" : "Full table"}
          <ChevronRightIcon />
        </a>
      </div>

      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(4px); }
          to   { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  );
}
