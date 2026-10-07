/**
 * AdSlot — general-purpose ad placement.
 *
 * Renders a real GoogleAdUnit only when `lib/ads/config.ts` resolves a unit
 * for this size; otherwise renders NOTHING — no label, placeholder or
 * reserved height. `wrapperClassName` lets a call site's spacing wrapper
 * disappear together with the ad.
 *
 * For new placements prefer the semantic variants:
 *   AdBanner    — leaderboard, top of page
 *   AdInContent — between content paragraphs
 *   AdSidebar   — sticky sidebar rectangle / half-page
 *
 * AdSlot remains for backward-compat with existing page layouts.
 *
 * Slot IDs come from env vars so one env change swaps all placements:
 *   NEXT_PUBLIC_ADSENSE_SLOT_BANNER      → leaderboard / banner
 *   NEXT_PUBLIC_ADSENSE_SLOT_RECTANGLE   → rectangle / skyscraper
 */

import { getAdUnit, type AdUnitKind } from "@/lib/ads/config";
import AdLabel from "./AdLabel";
import GoogleAdUnit from "./GoogleAdUnit";

type AdSize = "leaderboard" | "rectangle" | "skyscraper" | "banner";

interface AdSlotProps {
  /** Placement name (not an AdSense slot ID) — exposed as data-ad-placement. */
  slotId: string;
  size: AdSize;
  className?: string;
  /** Outer spacing wrapper, rendered only when the ad itself renders. */
  wrapperClassName?: string;
}

const sizeDimensions: Record<AdSize, { width: number; height: number; kind: AdUnitKind; format: "horizontal" | "vertical" | "rectangle" | "auto" }> = {
  leaderboard: { width: 728, height: 90,  kind: "banner",    format: "horizontal" },
  rectangle:   { width: 300, height: 250, kind: "rectangle", format: "rectangle"  },
  skyscraper:  { width: 160, height: 600, kind: "rectangle", format: "vertical"   },
  banner:      { width: 468, height: 60,  kind: "banner",    format: "horizontal" },
};

export default function AdSlot({ slotId, size, className = "", wrapperClassName }: AdSlotProps) {
  const { width, height, kind, format } = sizeDimensions[size];
  const unit = getAdUnit(kind);
  if (!unit) return null;

  const ad = (
    <div className={`flex flex-col items-center gap-1 ${className}`} style={{ margin: "8px 0" }} data-ad-placement={slotId}>
      <AdLabel />

      <div
        style={{
          width: "100%",
          maxWidth: width,
          minHeight: height,
          borderRadius: 6,
          overflow: "hidden",
          position: "relative",
        }}
      >
        <GoogleAdUnit
          clientId={unit.clientId}
          slot={unit.slot}
          format={format}
          style={{ minHeight: height, width: "100%" }}
        />
      </div>
    </div>
  );
  return wrapperClassName ? <div className={wrapperClassName}>{ad}</div> : ad;
}
