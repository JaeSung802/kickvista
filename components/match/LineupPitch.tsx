import type { Locale } from "@/lib/i18n";
import type { LineupTeamSide, LineupPlayerSlot, JerseyPalette, JerseyRenderPalette } from "@/lib/football/match-detail";
import type { FixturePlayerStats } from "@/lib/football/types";
import {
  computePitchPositions,
  isNearOwnGoalRow,
  pitchLabelPlacement,
  findPlayerMatchStats,
  resolveRatingBadge,
  resolveJerseyPalette,
  resolveJerseyStrokes,
  applyJerseyStroke,
} from "@/lib/football/match-detail";
import LineupPlayerMarker from "./LineupPlayerMarker";

const HOME_FALLBACK = "#059669"; // KickVista green
const AWAY_FALLBACK = "#2563eb"; // blue
const GK_FALLBACK = "#f59e0b"; // amber — distinct from both outfield fallbacks

/**
 * Phase 4-D2.4: home/away identification badge colors for `TeamBar`. These
 * are intentionally their OWN literal values, distinct from every jersey
 * palette constant (`HOME_FALLBACK`/`AWAY_FALLBACK`/`GK_FALLBACK`,
 * `HOME_IDENTIFY_FALLBACK_ACCENT`/`AWAY_IDENTIFY_FALLBACK_ACCENT`) and every
 * rating-band color (`ratingBadgeColor`) — this badge answers a completely
 * different question ("which side is home/away in this fixture") from
 * either of those, and must never visually or semantically collide with
 * them. A real team's actual kit color has no influence on these.
 */
const HOME_BADGE_COLORS = { background: "#d1fae5", text: "#065f46", border: "#6ee7b7" };
const AWAY_BADGE_COLORS = { background: "#dbeafe", text: "#1e3a8a", border: "#93c5fd" };

const TEAM_SIDE_LABELS = {
  ko: { home: "홈", away: "원정" },
  en: { home: "Home", away: "Away" },
};

/**
 * Phase 4-D2.2: resolves both palettes for one team from the API's own
 * `colors.player`/`colors.goalkeeper` sets (validated hex only — see
 * `resolveJerseyPalette`), falling back to the existing home-green/
 * away-blue/GK-amber constants only when the API didn't provide a usable
 * value. Never a per-team/per-league hardcode, never derived from the
 * team's logo.
 */
function resolveTeamPalettes(side: LineupTeamSide, fallbackPrimary: string): { outfield: JerseyPalette; gk: JerseyPalette } {
  return {
    outfield: resolveJerseyPalette(side.colors?.player ?? null, fallbackPrimary),
    gk: resolveJerseyPalette(side.colors?.goalkeeper ?? null, GK_FALLBACK),
  };
}

/**
 * Phase 4-D2.3: turns each side's raw resolved palette into the final
 * render palette actually drawn on the pitch, by running
 * `resolveJerseyStrokes` independently for the outfield pair and the
 * goalkeeper pair — a same-color clash between the two teams' outfield kits
 * doesn't imply anything about their goalkeeper kits, and vice versa. This
 * always compares the REAL home/away sides as already oriented by
 * `orientLineups` (Phase 4-D1), never a hardcoded team/league lookup, so
 * the identify-fallback accent (when needed) lands on the correct side.
 */
function resolveMatchRenderPalettes(
  homePalettes: { outfield: JerseyPalette; gk: JerseyPalette },
  awayPalettes: { outfield: JerseyPalette; gk: JerseyPalette },
): {
  home: { outfield: JerseyRenderPalette; gk: JerseyRenderPalette };
  away: { outfield: JerseyRenderPalette; gk: JerseyRenderPalette };
} {
  const outfieldStrokes = resolveJerseyStrokes(homePalettes.outfield, awayPalettes.outfield);
  const gkStrokes = resolveJerseyStrokes(homePalettes.gk, awayPalettes.gk);
  return {
    home: {
      outfield: applyJerseyStroke(homePalettes.outfield, outfieldStrokes.home),
      gk: applyJerseyStroke(homePalettes.gk, gkStrokes.home),
    },
    away: {
      outfield: applyJerseyStroke(awayPalettes.outfield, outfieldStrokes.away),
      gk: applyJerseyStroke(awayPalettes.gk, gkStrokes.away),
    },
  };
}

function PitchMarkings() {
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-hidden
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
    >
      <rect x={0} y={0} width={100} height={100} fill="#1f7a3d" />
      {/* mow stripes */}
      {[0, 1, 2, 3, 4].map((i) => (
        <rect key={i} x={0} y={i * 20} width={100} height={10} fill="rgba(255,255,255,0.035)" />
      ))}
      {/* outer boundary */}
      <rect x={2} y={2} width={96} height={96} fill="none" stroke="rgba(255,255,255,0.85)" strokeWidth={0.5} />
      {/* halfway line */}
      <line x1={2} y1={50} x2={98} y2={50} stroke="rgba(255,255,255,0.85)" strokeWidth={0.5} />
      {/* center circle + spot */}
      <circle cx={50} cy={50} r={9} fill="none" stroke="rgba(255,255,255,0.85)" strokeWidth={0.5} />
      <circle cx={50} cy={50} r={0.6} fill="rgba(255,255,255,0.85)" />
      {/* top penalty box + 6-yard box + spot */}
      <rect x={22} y={2} width={56} height={15} fill="none" stroke="rgba(255,255,255,0.85)" strokeWidth={0.5} />
      <rect x={38} y={2} width={24} height={6} fill="none" stroke="rgba(255,255,255,0.85)" strokeWidth={0.5} />
      <circle cx={50} cy={13} r={0.6} fill="rgba(255,255,255,0.85)" />
      <rect x={45} y={1} width={10} height={1} fill="rgba(255,255,255,0.85)" />
      {/* bottom penalty box + 6-yard box + spot */}
      <rect x={22} y={83} width={56} height={15} fill="none" stroke="rgba(255,255,255,0.85)" strokeWidth={0.5} />
      <rect x={38} y={92} width={24} height={6} fill="none" stroke="rgba(255,255,255,0.85)" strokeWidth={0.5} />
      <circle cx={50} cy={87} r={0.6} fill="rgba(255,255,255,0.85)" />
      <rect x={45} y={98} width={10} height={1} fill="rgba(255,255,255,0.85)" />
    </svg>
  );
}

/**
 * Phase 4-D2.1: a normal-flow sibling of the pitch (never an absolutely
 * positioned overlay inside it) — the original design placed this bar
 * inside the pitch's absolute layer at a fixed pixel offset from the edge,
 * which collided with the goalkeeper marker on narrow screens where the
 * whole pitch (and therefore the GK's actual on-screen position) shrinks
 * while the bar's fixed-pixel offset didn't. Moving it outside the pitch
 * container entirely removes that collision structurally, for every
 * viewport width, rather than tuning offsets to avoid it.
 *
 * Phase 4-D2.4: adds an explicit home/away identification badge, driven
 * ONLY by the `side` value the caller passes — never inferred from screen
 * position or team/league name. `side` is always set from the already-
 * canonical `homeSide`/`awaySide` (see `LineupPitch`'s own call sites),
 * which in turn come from `orientLineups()` matching the fixture's real
 * home team id, never raw API array order.
 *
 * Accessibility: the crafted `aria-label` (e.g. "원정팀 뉴캐슬, 포메이션
 * 4-2-3-1") is the sole accessible name for this bar — every visible child
 * span is `aria-hidden` so a screen reader announces that one clean phrase
 * instead of also separately reading the badge/name/formation text nodes
 * (a plain `aria-label` on a non-leaf container does not, by itself,
 * suppress child text nodes in browse-mode screen reader navigation, so
 * hiding the children is the deliberate, deterministic way to prevent that
 * duplicate announcement — a judgment call disclosed in the phase report).
 */
function TeamBar({ teamName, formation, side, locale }: { teamName: string; formation: string | null; side: "home" | "away"; locale: Locale }) {
  const isKo = locale === "ko";
  const badgeText = isKo ? TEAM_SIDE_LABELS.ko[side] : TEAM_SIDE_LABELS.en[side];
  const badgeColors = side === "home" ? HOME_BADGE_COLORS : AWAY_BADGE_COLORS;
  const ariaLabel = isKo
    ? `${badgeText}팀 ${teamName}${formation ? `, 포메이션 ${formation}` : ""}`
    : `${badgeText} team ${teamName}${formation ? `, formation ${formation}` : ""}`;

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        padding: "8px 14px",
        backgroundColor: "#f9fafb",
        border: "1px solid #e5e7eb",
        borderRadius: 10,
        minWidth: 0,
      }}
    >
      <span
        aria-hidden
        style={{
          flexShrink: 0,
          fontSize: 10,
          fontWeight: 800,
          padding: "2px 7px",
          borderRadius: 999,
          backgroundColor: badgeColors.background,
          color: badgeColors.text,
          border: `1px solid ${badgeColors.border}`,
          lineHeight: 1.4,
        }}
      >
        {badgeText}
      </span>
      <span
        aria-hidden
        style={{ color: "#111827", fontSize: 13, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0, flex: "0 1 auto" }}
      >
        {teamName}
      </span>
      {formation && (
        <span aria-hidden style={{ color: "#9ca3af", fontSize: 12, fontWeight: 600, flexShrink: 0 }}>
          · {formation}
        </span>
      )}
    </div>
  );
}

function SubstitutesCard({
  side, accent, fixturePlayers, t,
}: {
  side: LineupTeamSide;
  /** The team's resolved outfield jersey primary color (Phase 4-D2.2 —
   *  same palette source as the pitch markers, just reused as a flat
   *  accent here since the substitute row keeps its existing outline-circle
   *  style rather than adopting the jersey shape). */
  accent: string;
  fixturePlayers: FixturePlayerStats[];
  t: { substitutes: string; coach: string; noSubstitutes: string };
}) {
  return (
    <div style={{ backgroundColor: "#fff", border: "1px solid #e5e7eb", borderRadius: 14, overflow: "hidden" }}>
      <div style={{ padding: "10px 16px", borderBottom: "1px solid #f3f4f6", backgroundColor: "#f9fafb" }}>
        <span style={{ color: "#111827", fontSize: 13, fontWeight: 700 }}>{side.teamName}</span>
        {side.coachName && (
          <div style={{ color: "#6b7280", fontSize: 11, marginTop: 2 }}>
            {t.coach}: {side.coachName}
          </div>
        )}
      </div>
      <div style={{ padding: "6px 0" }}>
        <div style={{ padding: "6px 16px", fontSize: 10, fontWeight: 700, color: "#9ca3af", textTransform: "uppercase", letterSpacing: 0.4 }}>
          {t.substitutes}
        </div>
        {side.substitutes.length === 0 ? (
          <p style={{ padding: "0 16px 12px", fontSize: 12, color: "#9ca3af" }}>{t.noSubstitutes}</p>
        ) : (
          side.substitutes.map((player, i) => {
            const stat = findPlayerMatchStats(fixturePlayers, side.teamId, player.playerId);
            // Phase 4-D2.2: same resolveRatingBadge() the pitch markers use —
            // starting XI and substitutes never diverge on rating color/text.
            const rating = resolveRatingBadge(stat?.rating);
            return (
              <div
                key={player.playerId ?? i}
                style={{ padding: "7px 16px", display: "flex", alignItems: "center", gap: 10, borderTop: i > 0 ? "1px solid #f9fafb" : "none" }}
              >
                <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 22, height: 22, borderRadius: "50%", backgroundColor: "#f3f4f6", border: `1.5px solid ${accent}`, color: accent, fontSize: 9, fontWeight: 800, flexShrink: 0 }}>
                  {player.number ?? "-"}
                </span>
                <span style={{ color: "#1f2937", fontSize: 12.5, flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {player.name}
                </span>
                {rating && (
                  <span style={{ fontSize: 10, fontWeight: 800, color: rating.textColor, backgroundColor: rating.background, borderRadius: 5, padding: "1px 5px", flexShrink: 0 }}>
                    {rating.text}
                  </span>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

interface LineupPitchProps {
  homeSide: LineupTeamSide;
  awaySide: LineupTeamSide;
  homeTeamName: string;
  awayTeamName: string;
  fixturePlayers: FixturePlayerStats[];
  locale: Locale;
  t: { substitutes: string; coach: string; noSubstitutes: string };
}

function renderMarkers(
  startXI: LineupPlayerSlot[],
  teamId: number,
  orientation: "top" | "bottom",
  palettes: { outfield: JerseyRenderPalette; gk: JerseyRenderPalette },
  fixturePlayers: FixturePlayerStats[],
  locale: Locale,
) {
  const positions = computePitchPositions(startXI, orientation);
  return positions.map(({ player, xPct, yPct, row }) => {
    // Grid-based, not `pos`-string-based (Phase 4-D2.1 §5): the row nearest
    // this team's own goal line is the goalkeeper's row regardless of
    // whether `pos` happens to say "G". For the home side (orientation
    // "bottom", drawn near the pitch's bottom edge) that row's label must
    // flip to "top" so it points back toward the pitch center instead of
    // running off the field — the away side's default "bottom" placement
    // already points toward the center from the top half, so it never
    // needs to flip.
    const isOwnGoalRow = isNearOwnGoalRow(positions, row);
    const labelPlacement = pitchLabelPlacement(orientation, isOwnGoalRow);
    const stat = findPlayerMatchStats(fixturePlayers, teamId, player.playerId);
    // Phase 4-D2.2: resolveRatingBadge() is the single source of truth for
    // "show a badge at all, and with what text/color" — same function the
    // substitutes list uses, so the two never diverge.
    const rating = resolveRatingBadge(stat?.rating);
    const jersey = isOwnGoalRow ? palettes.gk : palettes.outfield;
    return (
      <LineupPlayerMarker
        key={player.playerId ?? `${xPct}-${yPct}`}
        playerId={player.playerId}
        name={player.name}
        number={player.number}
        rating={rating}
        captain={stat?.captain ?? false}
        locale={locale}
        jersey={jersey}
        style={{ left: `${xPct}%`, top: `${yPct}%` }}
        labelPlacement={labelPlacement}
      />
    );
  });
}

/**
 * Renders both teams' starting XI on one shared pitch. Callers must have
 * already confirmed `canRenderPitch()` for both sides — this component does
 * not re-validate; it assumes `homeSide.startXI`/`awaySide.startXI` are each
 * a real, grid-consistent set of 11.
 */
export default function LineupPitch({
  homeSide, awaySide, homeTeamName, awayTeamName, fixturePlayers, locale, t,
}: LineupPitchProps) {
  const homePalettes = resolveTeamPalettes(homeSide, HOME_FALLBACK);
  const awayPalettes = resolveTeamPalettes(awaySide, AWAY_FALLBACK);
  // Phase 4-D2.3: same-color kit clash detection/resolution, applied
  // independently to the outfield and goalkeeper palette pairs, using the
  // real fixture's actual home/away sides — never a hardcoded lookup.
  const renderPalettes = resolveMatchRenderPalettes(homePalettes, awayPalettes);

  return (
    <div className="flex flex-col gap-3">
      {/* Phase 4-D2.1: team/formation bars are normal-flow siblings of the
          pitch, never absolutely positioned inside it — see TeamBar's own
          doc comment for why. */}
      <TeamBar teamName={awayTeamName} formation={awaySide.formation} side="away" locale={locale} />

      <div style={{ position: "relative", width: "100%", aspectRatio: "0.68", borderRadius: 14, overflow: "hidden", boxShadow: "0 1px 3px rgba(0,0,0,0.15)" }}>
        <PitchMarkings />
        {renderMarkers(awaySide.startXI, awaySide.teamId, "top", renderPalettes.away, fixturePlayers, locale)}
        {renderMarkers(homeSide.startXI, homeSide.teamId, "bottom", renderPalettes.home, fixturePlayers, locale)}
      </div>

      <TeamBar teamName={homeTeamName} formation={homeSide.formation} side="home" locale={locale} />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-1">
        <SubstitutesCard side={homeSide} accent={homePalettes.outfield.primary} fixturePlayers={fixturePlayers} t={t} />
        <SubstitutesCard side={awaySide} accent={awayPalettes.outfield.primary} fixturePlayers={fixturePlayers} t={t} />
      </div>
    </div>
  );
}
