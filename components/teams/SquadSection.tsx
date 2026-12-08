"use client";

import { useState } from "react";
import type { SquadResult } from "@/lib/football/squads";
import { nationalityFlag } from "@/lib/football/nationality-flags";

interface SquadSectionProps {
  squad: SquadResult;
  locale: "ko" | "en";
}

function PlayerAvatarFallback({ number }: { number: number }) {
  return (
    <div className="w-8 h-8 rounded-full bg-gray-100 group-hover:bg-emerald-50 flex items-center justify-center shrink-0 overflow-hidden border border-gray-200 transition-colors">
      <svg viewBox="0 0 36 36" width="32" height="32" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="18" cy="12" r="6" fill="#9ca3af" className="group-hover:fill-emerald-400" style={{ transition: "fill 0.2s" }} />
        <path d="M4 34c0-7.732 6.268-14 14-14s14 6.268 14 14" fill="#9ca3af" className="group-hover:fill-emerald-400" style={{ transition: "fill 0.2s" }} />
        <text x="18" y="30" textAnchor="middle" fontSize="9" fontWeight="800" fill="white" dy="0">{number}</text>
      </svg>
    </div>
  );
}

function PlayerAvatar({ id, number, name }: { id?: number; number: number; name: string }) {
  const [failed, setFailed] = useState(false);
  const photoUrl = id ? `https://media.api-sports.io/football/players/${id}.png` : null;

  if (photoUrl && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={photoUrl}
        alt={name}
        width={32}
        height={32}
        className="w-8 h-8 rounded-full object-cover shrink-0 bg-gray-100 border border-gray-200"
        onError={() => setFailed(true)}
      />
    );
  }

  return <PlayerAvatarFallback number={number} />;
}

const POS_LABELS: Record<string, { en: string; ko: string }> = {
  GK:  { en: "Goalkeepers",  ko: "골키퍼" },
  DEF: { en: "Defenders",    ko: "수비수" },
  MID: { en: "Midfielders",  ko: "미드필더" },
  FWD: { en: "Forwards",     ko: "공격수" },
};

export default function SquadSection({ squad, locale }: SquadSectionProps) {
  const isKo = locale === "ko";
  const players = squad.status === "ok" ? squad.players : [];

  const heading = (
    <div className="flex items-center gap-3 mb-4">
      <span className="w-1 h-5 rounded-full bg-emerald-600 shrink-0" />
      <h2 className="text-base font-bold text-gray-900">{isKo ? "스쿼드" : "Squad"}</h2>
    </div>
  );

  if (squad.status !== "ok" || players.length === 0) {
    const state = squad.status === "ok" ? "empty" : squad.status;
    const msg = {
      empty:       isKo ? "선수단 정보가 없습니다." : "No squad information.",
      unavailable: isKo ? "지금은 선수단 정보를 제공할 수 없습니다." : "Squad information is not available right now.",
      error:       isKo ? "선수단 정보를 불러오지 못했습니다. 잠시 후 다시 확인해 주세요." : "Could not load the squad. Please check again later.",
    }[state];
    return (
      <section>
        {heading}
        <div role={state === "error" ? "alert" : "status"} data-squad-state={state} className="rounded-xl border border-gray-200 bg-white py-10 text-center text-sm text-gray-500">
          {msg}
        </div>
      </section>
    );
  }

  const groups = (["GK", "DEF", "MID", "FWD"] as const).map((pos) => ({
    pos,
    label: isKo ? POS_LABELS[pos].ko : POS_LABELS[pos].en,
    players: players.filter((p) => p.position === pos).sort((a, b) => a.number - b.number),
  })).filter((g) => g.players.length > 0);

  return (
    <section>
      {heading}
      <div data-squad-state="ok" className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        {groups.map((group, gi) => (
          <div key={group.pos}>
            <div className="px-5 py-2 bg-gray-50 border-b border-gray-100 text-xs font-bold text-gray-400 uppercase tracking-wider">
              {group.label}
            </div>
            {group.players.map((player, idx) => (
              <a
                key={player.id}
                href={player.id ? `/${locale}/player/${player.id}` : undefined}
                className={`w-full flex items-center gap-4 px-5 py-3 text-left hover:bg-emerald-50 transition-colors group no-underline ${
                  idx < group.players.length - 1 || gi < groups.length - 1 ? "border-b border-gray-100" : ""
                }`}
              >
                <PlayerAvatar id={player.id} number={player.number} name={player.name} />
                <span className="flex-1 text-sm font-semibold text-gray-800 group-hover:text-emerald-700 transition-colors">
                  {isKo && player.nameKo ? player.nameKo : player.name}
                </span>
                <span className="text-xs text-gray-400 shrink-0 hidden sm:block">
                  {nationalityFlag(player.nationality)} {player.nationality}
                </span>
                <span className="text-xs text-gray-400 shrink-0">
                  {player.age ? `${player.age}${isKo ? "세" : "y"}` : "—"}
                </span>
                {(player.goals !== undefined || player.assists !== undefined) && (
                  <span className="text-xs text-gray-400 shrink-0 hidden md:block">
                    {player.goals ?? 0}G · {player.assists ?? 0}A
                  </span>
                )}
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#d1d5db" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
                  <path d="M9 18l6-6-6-6"/>
                </svg>
              </a>
            ))}
          </div>
        ))}
        <div className="px-5 py-2.5 bg-gray-50 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-400">
          <span>{isKo ? "API-Football 선수단 기준" : "Squad from API-Football"}</span>
          {squad.status === "ok" && !squad.statsComplete && (
            <span data-squad-stats="partial">{isKo ? "일부 시즌 기록을 불러오지 못했습니다" : "Some season stats could not be loaded"}</span>
          )}
        </div>
      </div>
    </section>
  );
}
