"use client";

/**
 * PlayerSeasonStats — shows ONE selected competition's stats at a time
 * (Phase 4-C4 §7), instead of every card stacked and expanded on the page.
 * Pure presentation over data the server component already fetched — no new
 * API calls happen when the selection changes; this component only reads
 * the `cards` prop it was given.
 */

import { useState } from "react";
import type { DisplayStatCard } from "@/lib/football/player";
import { formatRating, localizePosition, classifyPositionKind } from "@/lib/football/player";
import { getTeamSlugById, TEAM_REGISTRY } from "@/lib/football/teamRegistry";
import { SUPPORTED_LEAGUES, LEAGUE_BY_SLUG } from "@/lib/football/constants";
import type { Locale } from "@/lib/i18n";
import type { PlayerSeasonStatsLabels } from "@/app/[locale]/player/[id]/page";

// ─── Default-selection priority (Phase 4-C4 §7, extended in 4-C4.2 §5,
// restricted to REAL records only in 4-C4.4 — a synthetic "no stats for this
// team" note is never a DisplayStatCard and is never eligible here) ────────
// 1. A REAL card for the CURRENT TEAM CONTEXT's own domestic league — only
//    checked when a `?team=` context was supplied and verified.
// 2. Any OTHER real competition for that same context team.
// 3. Any OTHER team's registered DOMESTIC league (the original 4-C4 rule).
// 4. Any other single (club) competition card.
// 5. The merged A매치/International card.
// 6. First card in the array, as a last-resort, always-safe fallback.
// Never guesses a "current team" from name/appearances; never merges/reorders
// club competitions or seasons; the C3 grouping itself is untouched here.
function isTeamDomesticLeagueCard(c: DisplayStatCard, teamId: number): boolean {
  if (c.kind !== "single" || c.stat.teamId !== teamId) return false;
  const slug = getTeamSlugById(teamId);
  if (!slug) return false;
  const entry = TEAM_REGISTRY[slug];
  const domesticLeague = LEAGUE_BY_SLUG[entry.leagueSlug];
  return domesticLeague?.id === c.stat.leagueId;
}

export function pickDefaultIndex(cards: DisplayStatCard[], teamContextId?: number | null): number {
  if (teamContextId != null) {
    const contextDomesticIdx = cards.findIndex((c) => isTeamDomesticLeagueCard(c, teamContextId));
    if (contextDomesticIdx !== -1) return contextDomesticIdx;

    const contextOtherIdx = cards.findIndex((c) => c.kind === "single" && c.stat.teamId === teamContextId);
    if (contextOtherIdx !== -1) return contextOtherIdx;
  }

  const domesticIdx = cards.findIndex((c) => c.kind === "single" && isTeamDomesticLeagueCard(c, c.stat.teamId));
  if (domesticIdx !== -1) return domesticIdx;

  const clubIdx = cards.findIndex((c) => c.kind === "single");
  if (clubIdx !== -1) return clubIdx;

  const intlIdx = cards.findIndex((c) => c.kind === "international");
  if (intlIdx !== -1) return intlIdx;

  return 0;
}

function optionLabel(card: DisplayStatCard, isKo: boolean, t: PlayerSeasonStatsLabels): string {
  if (card.kind === "international") {
    return `${card.teamName} · ${t.international}`;
  }
  const known = SUPPORTED_LEAGUES.find((l) => l.id === card.stat.leagueId);
  const compName = known ? (isKo ? known.nameKo : known.name) : card.stat.leagueName;
  return `${card.stat.teamName} · ${compName}`;
}

function headerInfo(card: DisplayStatCard, isKo: boolean, t: PlayerSeasonStatsLabels): { team: string; sub: string; extra: string | null } {
  if (card.kind === "international") {
    return {
      team: card.teamName,
      sub: `${t.international} · ${card.season}`,
      extra: `${t.competitionsLabel}: ${card.competitions.join(" · ")}`,
    };
  }
  const known = SUPPORTED_LEAGUES.find((l) => l.id === card.stat.leagueId);
  const compName = known ? (isKo ? known.nameKo : known.name) : card.stat.leagueName;
  return { team: card.stat.teamName, sub: `${compName} · ${card.stat.season}`, extra: null };
}

/**
 * A real record with real appearances but a null/undefined/NaN/Infinite
 * rating (common for K League 2 and other detail-limited competitions) shows
 * an explicit "-" instead of silently hiding the tile — never a fabricated
 * 0.0, never backfilled from another competition or season (Phase 4-C4.4
 * §3). Applies uniformly to every DisplayStatCard (club, A매치, any
 * SUPPORTED_LEAGUES) — no player/league-specific branching. Exported (like
 * `pickDefaultIndex`) purely so a plain script can exercise this exact logic
 * without a React renderer.
 */
export function formatRatingForDisplay(
  rating: number | null | undefined,
  appearances: number | null
): { value: number | string | null; unavailable: boolean } {
  const formatted = formatRating(rating);
  const unavailable = appearances !== null && appearances > 0 && formatted === null;
  return { value: unavailable ? "-" : formatted, unavailable };
}

function StatBox({ label, value, srHint }: { label: string; value: number | string | null; srHint?: string }) {
  if (value === null) return null;
  return (
    <div className="bg-gray-50 rounded-2xl p-3 text-center border border-gray-100" {...(srHint ? { "aria-label": srHint } : {})}>
      <div className="text-xl font-black text-gray-900 tabular-nums" aria-hidden={srHint ? true : undefined}>{value}</div>
      <div className="text-[11px] text-gray-400 mt-0.5" aria-hidden={srHint ? true : undefined}>{label}</div>
    </div>
  );
}

interface PlayerSeasonStatsProps {
  cards: DisplayStatCard[];
  isKo: boolean;
  locale: Locale;
  t: PlayerSeasonStatsLabels;
  /** Verified TEAM_REGISTRY team id from the `?team=` context, if any — used
   *  only to bias the default selection (Phase 4-C4.2 §5); never causes an
   *  API call, never invents data. */
  teamContextId?: number | null;
}

export function PlayerSeasonStats({ cards, isKo, locale, t, teamContextId = null }: PlayerSeasonStatsProps) {
  const [selectedIndex, setSelectedIndex] = useState(() => pickDefaultIndex(cards, teamContextId));
  const safeIndex = selectedIndex < cards.length ? selectedIndex : 0;
  const card = cards[safeIndex];
  if (!card) return null;

  const { team, sub, extra } = headerInfo(card, isKo, t);

  const fields = card.kind === "international" ? { ...card.agg, passAccuracy: null as number | null } : card.stat;
  const rawPosition = fields.position;
  const positionKind = classifyPositionKind(rawPosition);
  const localizedPosition = localizePosition(rawPosition, locale);

  const isZeroAppearances = fields.appearances === 0;

  const { value: ratingDisplay, unavailable: ratingIsUnavailable } = formatRatingForDisplay(fields.rating, fields.appearances);

  // ── Core fields: common to every position, plus a position-specific pair ──
  const coreCommon: Array<{ label: string; value: number | string | null; srHint?: string }> = [
    { label: t.apps, value: fields.appearances },
    { label: t.starts, value: fields.lineups },
    { label: t.minutes, value: fields.minutes },
    { label: t.rating, value: ratingDisplay, srHint: ratingIsUnavailable ? t.ratingUnavailable : undefined },
    { label: t.yellow, value: fields.yellowCards },
    { label: t.red, value: fields.redCards },
  ];
  const corePositional: Array<{ label: string; value: number | string | null; srHint?: string }> =
    positionKind === "gk"
      ? [
          { label: t.saves, value: fields.saves },
          { label: t.conceded, value: fields.conceded },
        ]
      : positionKind === "outfield"
      ? [
          { label: t.goals, value: fields.goals },
          { label: t.assists, value: fields.assists },
        ]
      : []; // unknown position -> common core only, never guessed

  // ── Detail fields: common + position-specific, hidden entirely when position is unknown ──
  const detailCommon: Array<{ label: string; value: number | string | null }> = [
    { label: t.subIn, value: fields.substituteIn },
    { label: t.subOut, value: fields.substituteOut },
    { label: t.passes, value: fields.passesTotal },
    { label: t.passAcc, value: fields.passAccuracy },
    { label: t.duels, value: fields.duelsTotal },
    { label: t.duelsWon, value: fields.duelsWon },
  ];
  const detailPositional: Array<{ label: string; value: number | string | null }> =
    positionKind === "gk"
      ? [{ label: t.penSaved, value: fields.penaltySaved }]
      : positionKind === "outfield"
      ? [
          { label: t.shots, value: fields.shotsTotal },
          { label: t.shotsOn, value: fields.shotsOn },
          { label: t.keyPasses, value: fields.passesKey },
          { label: t.tackles, value: fields.tacklesTotal },
          { label: t.interceptions, value: fields.interceptions },
          { label: t.dribbles, value: fields.dribbleAttempts },
          { label: t.dribbleSuccess, value: fields.dribbleSuccess },
          { label: t.foulsDrawn, value: fields.foulsDrawn },
          { label: t.foulsCommitted, value: fields.foulsCommitted },
          { label: t.penScored, value: fields.penaltyScored },
          { label: t.penMissed, value: fields.penaltyMissed },
        ]
      : [];
  const detailFields = positionKind === "unknown" ? [] : [...detailCommon, ...detailPositional];
  const hasDetail = detailFields.some((f) => f.value !== null);

  return (
    <div className="flex flex-col gap-3">
      {cards.length > 1 && (
        <select
          aria-label={isKo ? "대회 선택" : "Select competition"}
          value={safeIndex}
          onChange={(e) => setSelectedIndex(Number(e.target.value))}
          className="w-full text-sm font-semibold text-gray-800 bg-white border border-gray-200 rounded-xl px-3 py-2.5 focus-visible:outline-2 focus-visible:outline-emerald-500 focus-visible:outline-offset-2"
        >
          {cards.map((c, i) => (
            <option key={i} value={i}>
              {optionLabel(c, isKo, t)}
            </option>
          ))}
        </select>
      )}

      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5">
        <div className="flex items-center justify-between gap-2 mb-4 flex-wrap">
          <div>
            <div className="text-sm font-bold text-gray-900">{team}</div>
            <div className="text-xs text-gray-400 mt-0.5">{sub}</div>
            {extra && <div className="text-[11px] text-gray-400 mt-1">{extra}</div>}
          </div>
          {localizedPosition && (
            <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
              {localizedPosition}
            </span>
          )}
        </div>

        {isZeroAppearances ? (
          <div className="bg-gray-50 rounded-2xl border border-gray-100 py-4 px-4 text-center text-sm text-gray-400">
            {t.noAppearances}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
              {[...coreCommon, ...corePositional].map((f, i) => (
                <StatBox key={i} label={f.label} value={f.value} srHint={f.srHint} />
              ))}
            </div>

            {hasDetail && (
              <details className="mt-4 pt-4 border-t border-gray-100 group">
                <summary className="text-[11px] font-bold text-gray-400 uppercase tracking-wider cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-emerald-500 focus-visible:outline-offset-2 rounded">
                  {t.detailStats}
                </summary>
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 mt-3">
                  {detailFields.map((f, i) => (
                    <StatBox key={i} label={f.label} value={f.value} />
                  ))}
                </div>
              </details>
            )}
          </>
        )}
      </div>
    </div>
  );
}
