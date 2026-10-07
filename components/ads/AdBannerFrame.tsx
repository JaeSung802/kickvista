/**
 * AdBannerFrame — presentational leaderboard banner for an already-resolved
 * `AdUnit`. Reads no env vars, so it is safe in both Server and Client
 * Components; `AdBanner` (server) resolves the unit and renders this.
 *
 * Policy compliance:
 *  - "Advertisement" label always visible above the unit
 *  - 16px vertical margin isolates the ad from surrounding content
 *  - Fixed min-height reserves space before load → zero layout shift
 */

import type { AdUnit } from "@/lib/ads/config";
import AdLabel from "./AdLabel";
import GoogleAdUnit from "./GoogleAdUnit";

interface AdBannerFrameProps {
  unit: AdUnit;
  className?: string;
}

export default function AdBannerFrame({ unit, className = "" }: AdBannerFrameProps) {
  return (
    <div
      className={className}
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
          clientId={unit.clientId}
          slot={unit.slot}
          format="horizontal"
          style={{ minHeight: 90, width: "100%" }}
        />
      </div>
    </div>
  );
}
