/**
 * AdBanner — full-width leaderboard banner (728 × 90 on desktop, responsive).
 *
 * Env vars (set in Vercel Dashboard → Environment Variables):
 *   NEXT_PUBLIC_ADSENSE_ID          → publisher ID  (ca-pub-XXXXXXXXXXXXXXXX)
 *   NEXT_PUBLIC_ADSENSE_SLOT_BANNER → slot ID for this unit
 *
 * Renders nothing until both are set to real values (lib/ads/config.ts).
 *
 * Policy compliance:
 *  - "Advertisement" label always visible above the unit
 *  - 16px vertical margin isolates the ad from surrounding content
 *  - Fixed min-height reserves space before load → zero layout shift
 *  - Never placed adjacent to navigation or clickable logo areas
 */

import { AD_SLOTS } from "@/lib/ads/config";
import AdLabel from "./AdLabel";
import GoogleAdUnit from "./GoogleAdUnit";

interface AdBannerProps {
  className?: string;
}

export default function AdBanner({ className = "" }: AdBannerProps) {
  // Not configured → nothing at all (no label, no reserved space, no placeholder text).
  if (!AD_SLOTS.banner) return null;

  return (
    <div
      className={className}
      data-ad-banner=""
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 4,
        margin: "16px 0",
      }}
    >
      <AdLabel />

      {/* Reserved container — fixed min-height prevents layout shift */}
      <div
        style={{
          width: "100%",
          maxWidth: 728,
          minHeight: 90,
          borderRadius: 6,
          overflow: "hidden",
          position: "relative",
        }}
      >
        <GoogleAdUnit
          slot={AD_SLOTS.banner}
          format="horizontal"
          fullWidthResponsive={false}
          style={{ minHeight: 90, width: "100%" }}
        />
      </div>
    </div>
  );
}
