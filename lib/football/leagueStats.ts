/**
 * Share of decided matches vs draws in a league, from its standings table only.
 *  - Counted matches: those already in the table (each team's `played`); unplayed / in-progress matches are
 *    not in a standings table, so they are excluded by construction.
 *  - Denominator: league matches = Σ played / 2 (every match is counted once for each of its two teams).
 *  - Draws: Σ drawn / 2; decided = the rest. There is no home/away split in the data, so none is claimed.
 *  - Returns null (show nothing) when nothing was played yet or the table is inconsistent.
 */
export interface OutcomeShare { matches: number; draws: number; drawPct: number; decidedPct: number }

export function leagueOutcomeShare(rows: { played: number; drawn: number }[]): OutcomeShare | null {
  if (!Array.isArray(rows) || rows.length === 0) return null;
  let played = 0, drawn = 0;
  for (const r of rows) {
    if (!Number.isFinite(r.played) || !Number.isFinite(r.drawn) || r.played < 0 || r.drawn < 0 || r.drawn > r.played) return null;
    played += r.played; drawn += r.drawn;
  }
  const matches = played / 2, draws = drawn / 2;
  if (matches <= 0 || draws > matches) return null;
  const drawPct = Math.round((draws / matches) * 100);
  return { matches, draws, drawPct, decidedPct: 100 - drawPct };
}
