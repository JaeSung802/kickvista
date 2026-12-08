/**
 * Goal scorers per side, from the match events already loaded for the match page (no extra request).
 * Only scored goals count: normal goals, penalties and own goals (a missed penalty is not a goal).
 * The side is the event's side — the same rule the events panel uses. One line per player and goal kind,
 * minutes in time order ("45+2'" for added time). Nothing is invented: no events → no lines.
 */
import type { CoreEvent } from "@/lib/football/match-core";

export type ScorerKind = "goal" | "penalty" | "own-goal";
export interface ScorerLine { player: string; kind: ScorerKind; minutes: string[] }

const KIND: Partial<Record<CoreEvent["kind"], ScorerKind>> = { "goal": "goal", "penalty-goal": "penalty", "own-goal": "own-goal" };

export const minuteLabel = (e: Pick<CoreEvent, "elapsed" | "extra">): string => (e.extra ? `${e.elapsed}+${e.extra}'` : `${e.elapsed}'`);

export function scorersBySide(events: CoreEvent[] | null | undefined): { home: ScorerLine[]; away: ScorerLine[] } {
  const out = { home: [] as ScorerLine[], away: [] as ScorerLine[] };
  if (!Array.isArray(events)) return out;
  const goals = events
    .filter((e) => KIND[e.kind] && (e.side === "home" || e.side === "away") && typeof e.player === "string" && e.player.trim())
    .slice()
    .sort((a, b) => a.elapsed - b.elapsed || (a.extra ?? 0) - (b.extra ?? 0));
  for (const e of goals) {
    const side = out[e.side as "home" | "away"];
    const kind = KIND[e.kind]!;
    const player = e.player!.trim();
    const line = side.find((l) => l.player === player && l.kind === kind);
    if (line) line.minutes.push(minuteLabel(e));
    else side.push({ player, kind, minutes: [minuteLabel(e)] });
  }
  return out;
}
