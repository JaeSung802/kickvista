"use client";

/**
 * AdAnchor — mobile-only sticky anchor ad at the bottom of the viewport.
 *
 * Placement rules (AdSense policy):
 *  - Only on mobile (hidden on md+ breakpoints via Tailwind `md:hidden`)
 *  - Fixed to viewport bottom so it never overlaps scrollable content mid-page
 *  - "Advertisement" label always visible above the unit
 *  - Dismiss (✕) button lets the user close it — required for good UX score
 *  - `unit` is server-resolved plain data, so SSR and client render the same
 *    markup — no client-only mount gate is needed to avoid hydration mismatch
 *  - `env(safe-area-inset-bottom)` respects iPhone notch / home-indicator area
 *
 * Rendered by the locale layout ONLY when `getAdUnit("anchor")` resolves —
 * the layout passes that plain `AdUnit` in and adds its `pb-14 md:pb-0`
 * bottom reservation only in the same case, so a missing/invalid anchor
 * config leaves no fixed wrapper, label, close button or bottom gap.
 */

import { useState } from "react";
import type { AdUnit } from "@/lib/ads/config";
import AdLabel from "./AdLabel";
import GoogleAdUnit from "./GoogleAdUnit";

interface AdAnchorProps {
  /** Server-resolved anchor unit (validated client + slot IDs). */
  unit: AdUnit;
}

export default function AdAnchor({ unit }: AdAnchorProps) {
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) return null;

  return (
    <div
      className="md:hidden"
      style={{
        position: "fixed",
        bottom: 0,
        left: 0,
        right: 0,
        zIndex: 40,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        backgroundColor: "#ffffff",
        borderTop: "1px solid #e5e7eb",
        boxShadow: "0 -2px 8px rgba(0,0,0,0.06)",
        paddingBottom: "env(safe-area-inset-bottom, 0px)",
        paddingTop: 4,
      }}
    >
      {/* Label row with dismiss button */}
      <div
        style={{
          width: "100%",
          maxWidth: 320,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          position: "relative",
          marginBottom: 2,
        }}
      >
        <AdLabel />
        <button
          onClick={() => setDismissed(true)}
          aria-label="Close advertisement"
          style={{
            position: "absolute",
            right: 0,
            top: "50%",
            transform: "translateY(-50%)",
            fontSize: 11,
            lineHeight: 1,
            color: "#9ca3af",
            background: "none",
            border: "1px solid #e5e7eb",
            borderRadius: 4,
            cursor: "pointer",
            padding: "2px 5px",
          }}
        >
          ✕
        </button>
      </div>

      {/* Ad unit — 320×50 mobile banner */}
      <div
        style={{
          width: "100%",
          maxWidth: 320,
          minHeight: 50,
          overflow: "hidden",
          borderRadius: 4,
        }}
      >
        <GoogleAdUnit
          clientId={unit.clientId}
          slot={unit.slot}
          format="horizontal"
          style={{ minHeight: 50, width: "100%", display: "block" }}
        />
      </div>
    </div>
  );
}
