import Link from "next/link";
import type { CSSProperties } from "react";
import type { Locale } from "@/lib/i18n";
import { isValidPlayerLinkId, type JerseyRenderPalette, type RatingBadge } from "@/lib/football/match-detail";

interface LineupPlayerMarkerProps {
  playerId: number | null;
  name: string;
  number: number | null;
  rating: RatingBadge | null;
  captain: boolean;
  locale: Locale;
  jersey: JerseyRenderPalette;
  /** Absolute pitch position (0-100%). Omit for non-pitch contexts (e.g. a
   *  future reuse in a plain list) — this component itself doesn't require
   *  positioning to render correctly. */
  style?: { left: string; top: string };
  /**
   * Which side of the jersey the name/rating label renders on. Defaults to
   * "bottom" (the pre-4-D2.1 behavior). A marker sitting near the pitch's
   * bottom edge (the home goalkeeper) must use "top" so its label points
   * back toward the pitch center instead of running off the field — see
   * `isNearOwnGoalRow` for how callers decide this from grid data, never
   * from a hidden/truncated name as a workaround.
   */
  labelPlacement?: "top" | "bottom";
}

const LABELS = {
  ko: (name: string, number: number | null) => `${name}${number !== null ? ` (${number}번)` : ""} — 선수 상세`,
  en: (name: string, number: number | null) => `${name}${number !== null ? ` (#${number})` : ""} — Player profile`,
};

/**
 * A minimal jersey silhouette (body + two short sleeves), drawn with plain
 * SVG paths — no external image/CDN, no real uniform artwork (the API
 * never provides any). Purely decorative: the wrapping element already
 * carries the full accessible name via `aria-label`, so every shape here is
 * `aria-hidden`. Sized to the same ~30px footprint the previous circle
 * marker used, so it doesn't reintroduce the mobile row-overlap Phase
 * 4-D2.1 fixed.
 *
 * `palette.border`/`strokeWidth` (Phase 4-D2.3) are the FINAL resolved
 * outline — normally the real API border at the original thin width, or,
 * only when the caller's `resolveJerseyStrokes` detected a same-color kit
 * clash, a bolder outline in a color still drawn from that team's own real
 * API data whenever possible. `primary` (body fill) and `number` (digit
 * color) are never touched by that conflict handling.
 */
function Jersey({ number, palette }: { number: number | null; palette: JerseyRenderPalette }) {
  return (
    <svg
      viewBox="0 0 40 40"
      width={30}
      height={30}
      aria-hidden="true"
      style={{ filter: "drop-shadow(0 1px 2px rgba(0,0,0,0.45))", overflow: "visible" }}
    >
      <path d="M10 6 L2 10 L4 19 L10 16 Z" fill={palette.primary} stroke={palette.border} strokeWidth={palette.strokeWidth} strokeLinejoin="round" />
      <path d="M30 6 L38 10 L36 19 L30 16 Z" fill={palette.primary} stroke={palette.border} strokeWidth={palette.strokeWidth} strokeLinejoin="round" />
      <path d="M10 6 Q20 14 30 6 L30 34 Q30 36 28 36 L12 36 Q10 36 10 34 Z" fill={palette.primary} stroke={palette.border} strokeWidth={palette.strokeWidth} strokeLinejoin="round" />
      <text x="20" y="27" textAnchor="middle" fontSize="13" fontWeight="800" fill={palette.number}>
        {number ?? "-"}
      </text>
    </svg>
  );
}

/**
 * A single pitch marker: jersey silhouette with the player number, name
 * label (truncated visually but never in the accessible name), optional
 * rating badge colored by rating band, optional captain badge. Links to
 * the player-detail page only when `playerId` is a real positive integer —
 * no `?team=` query (a lineup can be from a past match, so the player's
 * *current* team can't be assumed from it), and never a synthesized id.
 */
export default function LineupPlayerMarker({
  playerId,
  name,
  number,
  rating,
  captain,
  locale,
  jersey,
  style,
  labelPlacement = "bottom",
}: LineupPlayerMarkerProps) {
  const isKo = locale === "ko";
  const hasValidId = isValidPlayerLinkId(playerId);
  const ariaLabel = (isKo ? LABELS.ko : LABELS.en)(name, number);

  const content = (
    <>
      <div style={{ position: "relative", width: 30, height: 30 }}>
        <Jersey number={number} palette={jersey} />
        {captain && (
          <span
            aria-hidden
            style={{
              position: "absolute", top: -4, right: -4, width: 14, height: 14, borderRadius: "50%",
              backgroundColor: "#fbbf24", color: "#111827", fontSize: 8, fontWeight: 900,
              display: "flex", alignItems: "center", justifyContent: "center",
              border: "1px solid #fff",
            }}
          >
            C
          </span>
        )}
        {rating && (
          <span
            aria-hidden
            style={{
              position: "absolute", bottom: -6, left: "50%", transform: "translateX(-50%)",
              fontSize: 9, fontWeight: 800, color: rating.textColor, backgroundColor: rating.background,
              borderRadius: 6, padding: "0px 4px", boxShadow: "0 1px 3px rgba(0,0,0,0.3)",
              whiteSpace: "nowrap", lineHeight: "13px",
            }}
          >
            {rating.text}
          </span>
        )}
      </div>
      <span
        style={{
          marginTop: labelPlacement === "bottom" ? 8 : 0,
          marginBottom: labelPlacement === "top" ? 8 : 0,
          fontSize: 10, fontWeight: 700, color: "#ffffff",
          textShadow: "0 1px 2px rgba(0,0,0,0.8)", maxWidth: "100%",
          overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
          textAlign: "center",
        }}
      >
        {name}
      </span>
    </>
  );

  const wrapperStyle: CSSProperties = {
    position: "absolute",
    left: style?.left,
    top: style?.top,
    transform: "translate(-50%, -50%)",
    display: "flex",
    // "column-reverse" flips which side the name renders on without
    // reordering the JSX (the jersey is always written first) — DOM/
    // accessible order is unaffected, only the CSS-painted order changes.
    flexDirection: labelPlacement === "top" ? "column-reverse" : "column",
    alignItems: "center",
    // Responsive marker width (Phase 4-D2.1 §7): scales down toward ~52px
    // on a 375px-wide viewport so 4-5 markers in one formation row don't
    // crowd each other, while staying at the original ~72px on desktop.
    width: "clamp(52px, 15vw, 72px)",
  };

  if (!hasValidId) {
    return (
      <div style={wrapperStyle} aria-label={ariaLabel}>
        {content}
      </div>
    );
  }

  return (
    <Link
      href={`/${locale}/player/${playerId}`}
      aria-label={ariaLabel}
      style={{ ...wrapperStyle, textDecoration: "none", cursor: "pointer" }}
      className="focus-visible:outline-2 focus-visible:outline-white focus-visible:outline-offset-2 rounded-lg"
    >
      {content}
    </Link>
  );
}
