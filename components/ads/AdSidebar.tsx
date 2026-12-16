/**
 * AdSidebar — sticky desktop sidebar rectangle.
 *
 * Env vars (set in Vercel Dashboard → Environment Variables):
 *   NEXT_PUBLIC_ADSENSE_ID             → publisher ID
 *   NEXT_PUBLIC_ADSENSE_SLOT_RECTANGLE → slot ID for this unit
 *
 * Renders nothing until both are set to real values (lib/ads/config.ts).
 *
 * Placement rules:
 *  - Use inside a sidebar <div> that is at least 300px wide
 *  - position: sticky; top: 24px so the ad follows the scroll naturally
 *  - Never at the very top of the sidebar — place after at least one content
 *    widget (e.g., standings card) to avoid accidental clicks on load
 */

import { AD_SLOTS } from "@/lib/ads/config";
import AdLabel from "./AdLabel";
import GoogleAdUnit from "./GoogleAdUnit";

interface AdSidebarProps {
  /** "tall" → 300×600 half-page unit when vertical space allows. */
  variant?: "medium" | "tall";
  className?: string;
}

export default function AdSidebar({ variant = "medium", className = "" }: AdSidebarProps) {
  const height = variant === "tall" ? 600 : 250;

  // Not configured → nothing at all (no label, no reserved space, no placeholder text).
  if (!AD_SLOTS.rectangle) return null;

  return (
    <div
      className={className}
      data-ad-wrapper=""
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
          slot={AD_SLOTS.rectangle}
          format="vertical"
          style={{ minHeight: height, width: 300 }}
        />
      </div>
    </div>
  );
}
