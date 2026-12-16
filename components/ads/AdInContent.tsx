/**
 * AdInContent — medium rectangle (336 × 280) inserted between content blocks.
 *
 * Env vars (set in Vercel Dashboard → Environment Variables):
 *   NEXT_PUBLIC_ADSENSE_ID               → publisher ID
 *   NEXT_PUBLIC_ADSENSE_SLOT_IN_CONTENT  → slot ID for this unit
 *
 * Renders nothing until both are set to real values (lib/ads/config.ts).
 *
 * Placement rules (AdSense policy):
 *  - Insert after paragraph 1 and paragraph 3 in long-form articles
 *  - Never between a question and its answer or inside a code block
 *  - 24px top/bottom margin clearly separates the ad from surrounding text
 */

import { AD_SLOTS } from "@/lib/ads/config";
import AdLabel from "./AdLabel";
import GoogleAdUnit from "./GoogleAdUnit";

interface AdInContentProps {
  className?: string;
}

export default function AdInContent({ className = "" }: AdInContentProps) {
  // Not configured → nothing at all (no label, no reserved space, no placeholder text).
  if (!AD_SLOTS.inContent) return null;

  return (
    <div
      className={className}
      data-ad-wrapper=""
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
          slot={AD_SLOTS.inContent}
          format="rectangle"
          style={{ minHeight: 280, width: "100%" }}
        />
      </div>
    </div>
  );
}
