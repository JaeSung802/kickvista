import type { LineupTeamSide } from "@/lib/football/match-detail";

function posLabel(i: number, total: number): string {
  if (i === 0) return "GK";
  if (total >= 11) {
    if (i <= 4) return "DF";
    if (i <= 7) return "MF";
    return "FW";
  }
  return String(i + 1);
}

const POS_MAP: Record<string, string> = { G: "GK", D: "DF", M: "MF", F: "FW" };

function TeamListCard({
  side, teamName, teamFlag, accent, bg,
}: {
  side: LineupTeamSide;
  teamName: string;
  teamFlag: string;
  accent: string;
  bg: string;
}) {
  const players = side.startXI;
  return (
    <div style={{ backgroundColor: "#fff", border: "1px solid #e5e7eb", borderRadius: 14, overflow: "hidden" }}>
      <div style={{ padding: "11px 16px", borderBottom: "1px solid #f3f4f6", backgroundColor: "#f9fafb", display: "flex", alignItems: "center", gap: 8 }}>
        <span style={{ fontSize: 20 }}>{teamFlag}</span>
        <span style={{ color: "#111827", fontSize: 13, fontWeight: 700 }}>{teamName}</span>
        <span style={{ marginLeft: "auto", fontSize: 10, fontWeight: 700, color: "#9ca3af", backgroundColor: "#f3f4f6", borderRadius: 4, padding: "2px 6px" }}>
          {players.length === 11 ? "XI" : `${players.length}명`}
        </span>
      </div>
      {players.map((player, i) => {
        const pos = player.pos ? (POS_MAP[player.pos] ?? player.pos) : posLabel(i, players.length);
        const isGK = pos === "GK";
        const jerseyNum = player.number ?? i + 1;
        return (
          <div key={player.playerId ?? i} style={{ padding: "9px 16px", borderBottom: i < players.length - 1 ? "1px solid #f9fafb" : "none", display: "flex", alignItems: "center", gap: 10, backgroundColor: isGK ? `${bg}` : "transparent" }}>
            <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 26, height: 26, borderRadius: "50%", backgroundColor: isGK ? accent : bg, border: `1.5px solid ${accent}`, color: isGK ? "#fff" : accent, fontSize: 10, fontWeight: 800, flexShrink: 0, boxShadow: `0 1px 4px ${accent}40` }}>
              {jerseyNum}
            </span>
            <span style={{ fontSize: 9, fontWeight: 700, color: accent, backgroundColor: bg, borderRadius: 3, padding: "1px 4px", flexShrink: 0, lineHeight: 1.5, border: `1px solid ${accent}30` }}>
              {pos}
            </span>
            <span style={{ color: "#1f2937", fontSize: 13, fontWeight: isGK ? 700 : 400, flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {player.name}
            </span>
          </div>
        );
      })}
    </div>
  );
}

interface LineupListFallbackProps {
  homeSide: LineupTeamSide;
  awaySide: LineupTeamSide;
  homeTeamName: string;
  awayTeamName: string;
  homeTeamFlag: string;
  awayTeamFlag: string;
}

/**
 * The pre-Phase-4-D2 two-column name list, preserved verbatim visually —
 * used whenever grid/formation data isn't reliable enough for the pitch
 * (Phase 4-D2 §7's fallback table), so the feature never regresses to
 * "no lineup at all" just because a pitch can't be built.
 */
export default function LineupListFallback({
  homeSide, awaySide, homeTeamName, awayTeamName, homeTeamFlag, awayTeamFlag,
}: LineupListFallbackProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <TeamListCard side={homeSide} teamName={homeTeamName} teamFlag={homeTeamFlag} accent="#059669" bg="rgba(22,163,74,0.08)" />
      <TeamListCard side={awaySide} teamName={awayTeamName} teamFlag={awayTeamFlag} accent="#2563eb" bg="rgba(37,99,235,0.07)" />
    </div>
  );
}
