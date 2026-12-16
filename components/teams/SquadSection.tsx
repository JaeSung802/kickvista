"use client";

import { PlayerPhoto } from "@/components/ui/PlayerPhoto";
import type { SquadResult } from "@/lib/football/squads";
import { nationalityFlag } from "@/lib/football/nationality-flags";

interface SquadSectionProps {
  squad: SquadResult;
  locale: "ko" | "en";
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
        <div role={state === "error" ? "alert" : "status"} data-squad-state={state} className="card py-10 text-center text-sm text-gray-500">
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
      <div data-squad-state="ok" className="flex flex-col gap-6">
        {groups.map((group) => (
          <div key={group.pos}>
            <h3 className="mb-2.5 flex items-baseline gap-2 text-sm font-bold text-gray-900">
              {group.label}
              <span className="text-xs font-medium text-gray-400">{group.players.length}</span>
            </h3>
            <ul className="grid grid-cols-2 gap-2 min-[360px]:grid-cols-3 sm:gap-2.5 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
              {group.players.map((player) => {
                const name = isKo && player.nameKo ? player.nameKo : player.name;
                const hasStats = !!(player.goals || player.assists);
                const body = (
                  <>
                    {player.number > 0 && (
                      <span className="font-score absolute left-2.5 top-2 text-base sm:left-3 sm:text-lg font-bold leading-none text-gray-300 tabular-nums transition-colors group-hover:text-emerald-600">
                        {player.number}
                      </span>
                    )}
                    <PlayerPhoto id={player.id} size={56} />
                    <span className="mt-2.5 line-clamp-2 text-[13px] font-semibold leading-snug text-gray-900 break-keep">{name}</span>
                    <span className="mt-1 text-[11px] text-gray-500">
                      <span aria-hidden="true">{nationalityFlag(player.nationality)}</span>{" "}
                      {player.age ? `${player.age}${isKo ? "세" : ""}` : player.nationality}
                    </span>
                    {hasStats && (
                      <span className="mt-1.5 rounded-full bg-gray-50 px-2 py-0.5 text-[11px] font-medium text-gray-600 tabular-nums">
                        {isKo ? `${player.goals ?? 0}골 ${player.assists ?? 0}도움` : `${player.goals ?? 0}G ${player.assists ?? 0}A`}
                      </span>
                    )}
                  </>
                );
                const tile = "group relative flex h-full flex-col items-center rounded-2xl bg-white px-2 pb-3 pt-4 text-center ring-1 ring-gray-200/80 sm:px-3 sm:pb-3.5";
                return (
                  <li key={player.id || player.name}>
                    {player.id ? (
                      <a href={`/${locale}/player/${player.id}`} title={player.nationality}
                        className={`${tile} no-underline transition hover:ring-emerald-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600`}>
                        {body}
                      </a>
                    ) : (
                      <div className={tile}>{body}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-400">
          <span>{isKo ? "API-Football 선수단 기준" : "Squad from API-Football"}</span>
          {squad.status === "ok" && !squad.statsComplete && (
            <span data-squad-stats="partial">{isKo ? "일부 시즌 기록을 불러오지 못했습니다" : "Some season stats could not be loaded"}</span>
          )}
        </div>
      </div>
    </section>
  );
}
