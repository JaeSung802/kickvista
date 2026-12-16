/**
 * AdSlot — general-purpose ad placement.
 *
 * Renders nothing until the publisher ID and the slot are real (lib/ads/config.ts).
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
 *   NEXT_PUBLIC_ADSENSE_SLOT_RECTANGLE   → rectangle sidebar
 *   NEXT_PUBLIC_ADSENSE_SLOT_IN_CONTENT  → in-content
 */

import { AD_SLOTS } from "@/lib/ads/config";
import AdLabel from "./AdLabel";
import GoogleAdUnit from "./GoogleAdUnit";

type AdSize = "leaderboard" | "rectangle" | "skyscraper" | "banner";

interface AdSlotProps {
  slotId: string;
  size: AdSize;
  className?: string;
}

const sizeDimensions: Record<AdSize, { width: number; height: number; label: string; format: "horizontal" | "vertical" | "rectangle" | "auto" }> = {
  leaderboard: { width: 728, height: 90,  label: "728 × 90",  format: "horizontal" },
  rectangle:   { width: 300, height: 250, label: "300 × 250", format: "rectangle"  },
  skyscraper:  { width: 160, height: 600, label: "160 × 600", format: "vertical"   },
  banner:      { width: 468, height: 60,  label: "468 × 60",  format: "horizontal" },
};

/** Map size → env var slot ID so all leaderboards share one slot, etc. */
function resolveSlot(size: AdSize): string {
  switch (size) {
    case "leaderboard":
    case "banner":
      return AD_SLOTS.banner;
    case "rectangle":
    case "skyscraper":
      return AD_SLOTS.rectangle;
  }
}

export default function AdSlot({ slotId, size, className = "" }: AdSlotProps) {
  const { width, height, format } = sizeDimensions[size];
  const slot = resolveSlot(size);

  // Not configured → nothing at all (no label, no reserved space, no placeholder text).
  if (!slot) return null;

  return (
    <div className={`flex flex-col items-center gap-1 ${className}`} style={{ margin: "8px 0" }} data-ad-wrapper="" data-slot-id={slotId}>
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
          slot={slot}
          format={format}
          style={{ minHeight: height, width: "100%" }}
        />
      </div>
    </div>
  );
}
