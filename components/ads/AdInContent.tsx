/**
 * AdInContent — medium rectangle (336 × 280) inserted between content blocks.
 *
 * Env vars — see `lib/ads/config.ts` for the full activation policy:
 *   NEXT_PUBLIC_ADSENSE_SLOT_IN_CONTENT  → default slot ID for this unit
 *
 * slot prop is optional — defaults to NEXT_PUBLIC_ADSENSE_SLOT_IN_CONTENT.
 * Renders NOTHING unless the unit resolves.
 *
 * Placement rules (AdSense policy):
 *  - Insert after paragraph 1 and paragraph 3 in long-form articles
 *  - Never between a question and its answer or inside a code block
 *  - 24px top/bottom margin clearly separates the ad from surrounding text
 */

import { getAdUnit } from "@/lib/ads/config";
import AdLabel from "./AdLabel";
import GoogleAdUnit from "./GoogleAdUnit";

interface AdInContentProps {
  /** Defaults to NEXT_PUBLIC_ADSENSE_SLOT_IN_CONTENT. */
  slot?: string;
  className?: string;
}

export default function AdInContent({ slot, className = "" }: AdInContentProps) {
  const unit = getAdUnit("inContent", slot);
  if (!unit) return null;

  return (
    <div
      className={className}
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 4,
        margin: "24px auto",
        width: "100%",
        maxWidth: 336,
      }}
    >
      <AdLabel />

      {/* Reserved space — 280px height prevents layout shift */}
      <div
        style={{
          width: "100%",
          minHeight: 280,
          borderRadius: 6,
          overflow: "hidden",
          position: "relative",
        }}
      >
        <GoogleAdUnit
          clientId={unit.clientId}
          slot={unit.slot}
          format="rectangle"
          style={{ minHeight: 280, width: "100%" }}
        />
      </div>
    </div>
  );
}
