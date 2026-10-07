/**
 * AdSidebar — sticky desktop sidebar rectangle.
 *
 * Env vars — see `lib/ads/config.ts` for the full activation policy:
 *   NEXT_PUBLIC_ADSENSE_SLOT_RECTANGLE → default slot ID for this unit
 *
 * slot prop is optional — defaults to NEXT_PUBLIC_ADSENSE_SLOT_RECTANGLE.
 * Renders NOTHING unless the unit resolves.
 *
 * Placement rules:
 *  - Use inside a sidebar <div> that is at least 300px wide
 *  - position: sticky; top: 24px so the ad follows the scroll naturally
 *  - Never at the very top of the sidebar — place after at least one content
 *    widget (e.g., standings card) to avoid accidental clicks on load
 */

import { getAdUnit } from "@/lib/ads/config";
import AdLabel from "./AdLabel";
import GoogleAdUnit from "./GoogleAdUnit";

interface AdSidebarProps {
  /** Defaults to NEXT_PUBLIC_ADSENSE_SLOT_RECTANGLE. */
  slot?: string;
  /** "tall" → 300×600 half-page unit when vertical space allows. */
  variant?: "medium" | "tall";
  className?: string;
}

export default function AdSidebar({ slot, variant = "medium", className = "" }: AdSidebarProps) {
  const unit = getAdUnit("rectangle", slot);
  if (!unit) return null;

  const height = variant === "tall" ? 600 : 250;

  return (
    <div
      className={className}
      style={{
        position: "sticky",
        top: 24,
        display: "flex",
        flexDirection: "column",
        gap: 4,
        alignItems: "flex-start",
      }}
    >
      <AdLabel />

      {/* Fixed-size container prevents layout shift */}
      <div
        style={{
          width: 300,
          minHeight: height,
          borderRadius: 6,
          overflow: "hidden",
          position: "relative",
          maxWidth: "100%",
        }}
      >
        <GoogleAdUnit
          clientId={unit.clientId}
          slot={unit.slot}
          format="vertical"
          style={{ minHeight: height, width: 300 }}
        />
      </div>
    </div>
  );
}
