/**
 * PitchLineup — visualise a team's starting XI on a football pitch.
 *
 * Uses the `grid` field from API-Football (row:col) when available,
 * otherwise falls back to formation-based positioning.
 */

import type { CoreLineup, CoreLineupPlayer } from "@/lib/football/match-core";

interface PitchLineupProps {
  home: CoreLineup;
  away: CoreLineup;
  homeName: string;
  awayName: string;
}

/** Parse "row:col" grid string to [row, col]. */
function parseGrid(grid: string | null): [number, number] | null {
  if (!grid) return null;
  const parts = grid.split(":");
  if (parts.length !== 2) return null;
  const row = parseInt(parts[0], 10);
  const col = parseInt(parts[1], 10);
  if (isNaN(row) || isNaN(col)) return null;
  return [row, col];
}

/** Group starting XI into rows using grid data. */
function groupByGrid(players: CoreLineupPlayer[]): CoreLineupPlayer[][] {
  const rowMap = new Map<number, CoreLineupPlayer[]>();
  for (const p of players) {
    const g = parseGrid(p.grid);
    const row = g ? g[0] : 0;
    if (!rowMap.has(row)) rowMap.set(row, []);
    rowMap.get(row)!.push(p);
  }
  // Sort rows (1 = GK, higher = more forward)
  const sorted = [...rowMap.entries()].sort((a, b) => a[0] - b[0]);
  // Sort players within each row by column
  return sorted.map(([, players]) =>
    players.sort((a, b) => {
      const ga = parseGrid(a.grid);
      const gb = parseGrid(b.grid);
      return (ga?.[1] ?? 0) - (gb?.[1] ?? 0);
    })
  );
}

/** Fallback: group by formation string when grid data is missing. */
function groupByFormation(players: CoreLineupPlayer[], formation: string): CoreLineupPlayer[][] {
  const parts = formation.split("-").map(Number).filter((n) => !isNaN(n) && n > 0);
  if (parts.length === 0) return [players];

  // Find GK (pos "G" or first player)
  const gk = players.find((p) => p.pos === "G") ?? players[0];
  const outfield = players.filter((p) => p !== gk);

  const rows: CoreLineupPlayer[][] = [[gk]];
  let idx = 0;
  for (const count of parts) {
    rows.push(outfield.slice(idx, idx + count));
    idx += count;
  }
  // If there are leftover players, add them to the last row
  if (idx < outfield.length) {
    rows[rows.length - 1].push(...outfield.slice(idx));
  }
  return rows;
}

function getRows(lineup: CoreLineup): CoreLineupPlayer[][] {
  const hasGrid = lineup.startXI.some((p) => p.grid);
  if (hasGrid) return groupByGrid(lineup.startXI);
  if (lineup.formation) return groupByFormation(lineup.startXI, lineup.formation);
  return [lineup.startXI];
}

function PlayerDot({ player, inverted }: { player: CoreLineupPlayer; inverted?: boolean }) {
  const bg = inverted ? "bg-white" : "bg-white";
  const text = inverted ? "text-blue-900" : "text-emerald-900";
  const border = inverted ? "border-blue-200" : "border-emerald-200";
  const nameBg = inverted ? "text-white" : "text-white";

  return (
    <div className="flex flex-col items-center gap-0.5 w-10 sm:w-12">
      <div className={`w-6 h-6 sm:w-8 sm:h-8 rounded-full ${bg} border ${border} flex items-center justify-center shadow-sm`}>
        <span className={`text-[9px] sm:text-xs font-black ${text} tabular-nums`}>
          {player.number ?? "–"}
        </span>
      </div>
      <span className={`text-[8px] sm:text-[10px] font-semibold ${nameBg} leading-tight text-center truncate w-full drop-shadow-sm`}>
        {player.name.split(" ").pop()}
      </span>
    </div>
  );
}

export default function PitchLineup({ home, away, homeName, awayName }: PitchLineupProps) {
  const homeRows = getRows(home);
  const awayRows = getRows(away);

  return (
    <div className="rounded-xl overflow-hidden border border-gray-200 shadow-sm">
      {/* Formation labels */}
      <div className="flex items-center justify-between px-3 sm:px-4 py-2 sm:py-2.5 bg-gray-50 border-b border-gray-200">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <span className="text-xs sm:text-sm font-bold text-gray-900 truncate">{homeName}</span>
          {home.formation && <span className="text-[10px] sm:text-xs font-semibold text-emerald-600 bg-emerald-50 rounded px-1 sm:px-1.5 py-0.5 shrink-0">{home.formation}</span>}
        </div>
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          {away.formation && <span className="text-[10px] sm:text-xs font-semibold text-blue-600 bg-blue-50 rounded px-1 sm:px-1.5 py-0.5 shrink-0">{away.formation}</span>}
          <span className="text-xs sm:text-sm font-bold text-gray-900 truncate">{awayName}</span>
        </div>
      </div>

      {/* Pitch */}
      <div className="relative w-full" style={{ aspectRatio: "68 / 105" }}>
        {/* Pitch background */}
        <svg viewBox="0 0 680 1050" className="absolute inset-0 w-full h-full" preserveAspectRatio="xMidYMid meet">
          {/* Grass */}
          <rect width="680" height="1050" fill="#2d8a4e" />
          {/* Grass stripes */}
          {[0, 150, 300, 450, 600, 750, 900].map((y, i) => (
            i % 2 === 0 ? <rect key={y} x="0" y={y} width="680" height="150" fill="#267d44" /> : null
          ))}
          {/* Outline */}
          <rect x="30" y="30" width="620" height="990" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="2" />
          {/* Center line */}
          <line x1="30" y1="525" x2="650" y2="525" stroke="rgba(255,255,255,0.5)" strokeWidth="2" />
          {/* Center circle */}
          <circle cx="340" cy="525" r="91.5" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="2" />
          <circle cx="340" cy="525" r="3" fill="rgba(255,255,255,0.5)" />
          {/* Top penalty area */}
          <rect x="138" y="30" width="404" height="165" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="2" />
          <rect x="220" y="30" width="240" height="55" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="2" />
          <path d="M 250 195 Q 340 240 430 195" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="2" />
          <circle cx="340" cy="162" r="3" fill="rgba(255,255,255,0.5)" />
          {/* Bottom penalty area */}
          <rect x="138" y="855" width="404" height="165" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="2" />
          <rect x="220" y="965" width="240" height="55" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="2" />
          <path d="M 250 855 Q 340 810 430 855" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="2" />
          <circle cx="340" cy="888" r="3" fill="rgba(255,255,255,0.5)" />
          {/* Corner arcs */}
          <path d="M 30 42 Q 42 42 42 30" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="2" />
          <path d="M 638 30 Q 638 42 650 42" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="2" />
          <path d="M 30 1008 Q 42 1008 42 1020" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="2" />
          <path d="M 638 1020 Q 638 1008 650 1008" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="2" />
        </svg>

        {/* Players overlay */}
        <div className="absolute inset-0 flex flex-col">
          {/* Home half (top) */}
          <div className="flex-1 flex flex-col justify-around py-3 sm:py-4 px-2">
            {homeRows.map((row, rowIdx) => (
              <div key={rowIdx} className="flex items-center justify-center gap-1 sm:gap-2">
                {row.map((p, pIdx) => (
                  <PlayerDot key={pIdx} player={p} />
                ))}
              </div>
            ))}
          </div>
          {/* Away half (bottom, reversed) */}
          <div className="flex-1 flex flex-col justify-around py-3 sm:py-4 px-2">
            {[...awayRows].reverse().map((row, rowIdx) => (
              <div key={rowIdx} className="flex items-center justify-center gap-1 sm:gap-2">
                {row.map((p, pIdx) => (
                  <PlayerDot key={pIdx} player={p} inverted />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
