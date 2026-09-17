"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import PlayerModal, { type PlayerModalData } from "@/components/ui/PlayerModal";
import type { MockPlayer } from "@/lib/football/squads";
import { getPlayerPhotoUrl } from "@/lib/football/player";
import { nationalityFlag } from "@/lib/football/nationality-flags";
import { PlayerPhoto } from "@/components/players/PlayerPhoto";
import type { Locale } from "@/lib/i18n";

interface SquadSectionProps {
  players: MockPlayer[];
  teamName: string;
  teamFlag: string;
  locale: Locale;
  /** ISO timestamp of when the squad data was last fetched */
  updatedAt?: string;
  /** Whether the data came from the live API (vs. mock fallback) */
  isLive?: boolean;
  /** The current team's own TEAM_REGISTRY slug (Phase 4-C4.2 §4-1) — the
   *  caller must pass a value already resolved from TEAM_REGISTRY (e.g.
   *  `entry.slug`), never an arbitrary/display string. Appended as
   *  `?team=` on each player link so the player detail page can show a
   *  "current team" card even when the player's own API response has no
   *  entry for this team. Optional so any other SquadSection consumer that
   *  doesn't have a registry-verified slug simply omits the query param. */
  teamSlug?: string;
}

const PLAYER_LINK_LABEL = { ko: "선수 상세", en: "Player profile" };
const PREVIEW_LABEL = { ko: "미리보기", en: "Quick preview" };

const POS_LABELS: Record<string, { en: string; ko: string }> = {
  GK:  { en: "Goalkeepers",  ko: "골키퍼" },
  DEF: { en: "Defenders",    ko: "수비수" },
  MID: { en: "Midfielders",  ko: "미드필더" },
  FWD: { en: "Forwards",     ko: "공격수" },
};

export default function SquadSection({ players, teamName, teamFlag, locale, updatedAt, isLive, teamSlug }: SquadSectionProps) {
  const isKo = locale === "ko";
  const [selected, setSelected] = useState<PlayerModalData | null>(null);
  // Cache fetched stats so we don't re-fetch the same player twice
  const statsCache = useRef<Map<number, Partial<PlayerModalData>>>(new Map());

  async function handlePlayerClick(player: MockPlayer) {
    setSelected(player); // open modal immediately with existing data

    if (!player.id) return;

    // Return cached result if already fetched
    if (statsCache.current.has(player.id)) {
      const cached = statsCache.current.get(player.id)!;
      setSelected((prev) => (prev ? { ...prev, ...cached } : prev));
      return;
    }

    try {
      const res = await fetch(`/api/player-stats?id=${player.id}`);
      if (!res.ok) return;
      const data = await res.json();
      if (!data) return;

      // Pick the primary competition stats (first entry with the most appearances)
      const statistics: Array<{ games: { appearences: number | null }; goals: { total: number | null; assists: number | null } }> =
        data.statistics ?? [];
      const st = statistics.reduce(
        (best, cur) =>
          (cur.games.appearences ?? 0) > (best.games.appearences ?? 0) ? cur : best,
        statistics[0] ?? null,
      );

      if (!st) return;

      const update: Partial<PlayerModalData> = {};
      if (st.games.appearences != null) update.appearances = st.games.appearences;
      if (st.goals.total       != null) update.goals       = st.goals.total;
      if (st.goals.assists     != null) update.assists      = st.goals.assists;

      // Rating-based market value estimation (API-Football은 몸값을 직접 제공 안 함)
      const ratingRaw = (st.games as Record<string, unknown>).rating;
      const rating = ratingRaw ? parseFloat(String(ratingRaw)) : null;

      statsCache.current.set(player.id, update);
      setSelected((prev) => {
        if (!prev) return prev;
        const next = { ...prev, ...update };
        // 몸값이 없으면 rating으로 추정
        if (!next.marketValue && rating) {
          next.marketValue =
            rating >= 8.0 ? "~€80M+" :
            rating >= 7.5 ? "~€40M"  :
            rating >= 7.0 ? "~€20M"  : "~€10M";
        }
        return next;
      });
    } catch {
      // silently ignore — modal keeps existing data
    }
  }

  if (players.length === 0) return null;

  // Group by position
  const groups = (["GK", "DEF", "MID", "FWD"] as const).map((pos) => ({
    pos,
    label: isKo ? POS_LABELS[pos].ko : POS_LABELS[pos].en,
    players: players.filter((p) => p.position === pos).sort((a, b) => a.number - b.number),
  })).filter((g) => g.players.length > 0);

  return (
    <>
      <section>
        <div className="flex items-center gap-3 mb-4">
          <span className="w-1 h-5 rounded-full bg-emerald-600 shrink-0" />
          <h2 className="text-base font-bold text-gray-900">
            {isKo ? "스쿼드" : "Squad"}
          </h2>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          {groups.map((group, gi) => (
            <div key={group.pos}>
              {/* Position header */}
              <div className="px-5 py-2 bg-gray-50 border-b border-gray-100 text-xs font-bold text-gray-400 uppercase tracking-wider">
                {group.label}
              </div>
              {/* Players */}
              {group.players.map((player, idx) => {
                // Only a real, positive integer player ID gets a detail link —
                // never /player/null, /player/undefined, /player/NaN.
                const hasValidId = Number.isInteger(player.id) && player.id > 0;
                const playerHref = hasValidId
                  ? `/${locale}/player/${player.id}${teamSlug ? `?team=${encodeURIComponent(teamSlug)}` : ""}`
                  : null;
                // Uses the real API photo preserved by getLiveSquad() when
                // available (RealProvider); mock players have no `photo`
                // field, so this resolves to null there (initials fallback).
                // Never synthesizes a CDN URL from the ID.
                const photoUrl = getPlayerPhotoUrl(player.photo);
                const displayName = isKo && player.nameKo ? player.nameKo : player.name;

                return (
                  <div
                    key={player.id}
                    className={`w-full flex items-center gap-4 px-5 py-3 group ${
                      idx < group.players.length - 1 || gi < groups.length - 1 ? "border-b border-gray-100" : ""
                    }`}
                  >
                    {/* Name/photo link → full player detail page (only when a valid ID exists) */}
                    {playerHref ? (
                      <Link
                        href={playerHref}
                        aria-label={`${displayName} — ${PLAYER_LINK_LABEL[locale]}`}
                        className="flex items-center gap-4 flex-1 min-w-0 rounded-lg -m-1 p-1 hover:bg-emerald-50 transition-colors focus-visible:outline-2 focus-visible:outline-emerald-500 focus-visible:outline-offset-2"
                      >
                        <PlayerPhoto photoUrl={photoUrl} name={displayName} size={32} />
                        <span className="text-sm font-semibold text-gray-800 group-hover:text-emerald-700 transition-colors truncate">
                          {displayName}
                        </span>
                      </Link>
                    ) : (
                      <span className="flex items-center gap-4 flex-1 min-w-0">
                        <PlayerPhoto photoUrl={photoUrl} name={displayName} size={32} />
                        <span className="text-sm font-semibold text-gray-800 truncate">{displayName}</span>
                      </span>
                    )}

                    {/* Nationality (flag + name, desktop only) */}
                    <span className="text-xs text-gray-400 shrink-0 hidden sm:block">
                      {nationalityFlag(player.nationality)} {player.nationality}
                    </span>
                    {/* Age */}
                    <span className="text-xs text-gray-400 shrink-0">
                      {player.age ? `${player.age}${isKo ? "세" : "y"}` : "—"}
                    </span>
                    {/* Injured badge — shown alongside (never instead of) the record text below */}
                    {player.injured === true && (
                      <span className="text-[10px] font-bold text-red-700 bg-red-50 border border-red-200 px-1.5 py-0.5 rounded-full shrink-0">
                        {isKo ? "부상" : "Injured"}
                      </span>
                    )}
                    {/* Record status: three explicit states — never inferred
                        from goals/assists being falsy. "unavailable" means no
                        stats entry matches THIS requested team this season —
                        the player may still have real records for another
                        team or competition (e.g. a reserve squad or their
                        national team), so the copy says "no record for the
                        current team", never the broader/wrong "no season
                        stats at all" (confirmed distinction via K. Ranson,
                        who has real Arsenal U21 stats despite showing this
                        state on the Arsenal first-team squad page — Phase
                        4-C4). "unavailable" only applies to live-fetched
                        players (seasonStatsStatus is never set on mock
                        entries, which always carry real static numbers and
                        render the numeric line as before). */}
                    {player.seasonStatsStatus === "unavailable" ? (
                      <span className="text-xs text-gray-400 shrink-0 hidden md:block">
                        {isKo ? "현재 팀 기록 없음" : "No stats for this team"}
                      </span>
                    ) : (
                      <span className="text-xs text-gray-400 shrink-0 hidden md:block">
                        {player.appearances ?? 0}{isKo ? "경기" : " apps"} · {player.goals ?? 0}G · {player.assists ?? 0}A
                      </span>
                    )}
                    {/* Quick-view (modal) trigger — separate control from the detail-page link above */}
                    <button
                      type="button"
                      onClick={() => handlePlayerClick(player)}
                      aria-label={`${displayName} — ${PREVIEW_LABEL[locale]}`}
                      title={PREVIEW_LABEL[locale]}
                      className="shrink-0 p-1.5 rounded-full hover:bg-gray-100 transition-colors focus-visible:outline-2 focus-visible:outline-emerald-500 focus-visible:outline-offset-2"
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#9ca3af" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M9 18l6-6-6-6"/>
                      </svg>
                    </button>
                  </div>
                );
              })}
            </div>
          ))}
          {/* Footer: data freshness indicator */}
          <div className="px-5 py-2.5 bg-gray-50 border-t border-gray-100 flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[11px] text-gray-400">
              {isLive ? (
                <>
                  <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  {isKo ? "실시간 API 데이터" : "Live API data"}
                </>
              ) : (
                <>
                  <span className="inline-block w-1.5 h-1.5 rounded-full bg-gray-300" />
                  {isKo ? "참고용 데이터" : "Reference data"}
                </>
              )}
            </span>
            {updatedAt && (
              <span className="text-[11px] text-gray-400">
                {isKo ? "업데이트" : "Updated"}{" "}
                {new Date(updatedAt).toLocaleDateString(isKo ? "ko-KR" : "en-GB", {
                  year: "numeric", month: "short", day: "numeric",
                })}
              </span>
            )}
          </div>
        </div>
      </section>

      <PlayerModal
        player={selected}
        onClose={() => setSelected(null)}
        locale={locale}
        teamName={teamName}
        teamFlag={teamFlag}
      />
    </>
  );
}
