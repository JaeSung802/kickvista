"use client";

/**
 * AdAnchor — mobile-only sticky anchor ad at the bottom of the viewport.
 *
 * Placement rules (AdSense policy):
 *  - Only on mobile (hidden on md+ breakpoints via Tailwind `md:hidden`)
 *  - Fixed to viewport bottom so it never overlaps scrollable content mid-page
 *  - "Advertisement" label always visible above the unit
 *  - Dismiss (✕) button lets the user close it — required for good UX score
 *  - `useEffect` mounts on client only → zero SSR output, no hydration mismatch
 *  - `env(safe-area-inset-bottom)` respects iPhone notch / home-indicator area
 *
 * Space reservation: a spacer after the anchor's position in the layout (the
 * very end of the page, after the footer) takes the anchor's measured height,
 * so the last content is never covered. A ResizeObserver keeps it in sync
 * while the ad loads or the width changes; it drops to 0 whenever the anchor
 * is not displayed (e.g. collapsed by globals.css when the unit is unfilled),
 * and the spacer goes away when the user dismisses the anchor.
 */

import { useState, useEffect, useRef } from "react";
import AdLabel from "./AdLabel";
import GoogleAdUnit from "./GoogleAdUnit";

interface AdAnchorProps {
  /**
   * AdSense slot ID. Defaults to NEXT_PUBLIC_ADSENSE_SLOT_ANCHOR env var.
   * NEXT_PUBLIC_* vars are inlined at build time — safe to use in client components.
   */
  slot?: string;
}

// Evaluated at build time (Next.js inlines NEXT_PUBLIC_* into the client bundle).
const CLIENT_ID    = process.env.NEXT_PUBLIC_ADSENSE_ID           ?? "";
const DEFAULT_SLOT = process.env.NEXT_PUBLIC_ADSENSE_SLOT_ANCHOR  ?? "";

export default function AdAnchor({ slot = DEFAULT_SLOT }: AdAnchorProps) {
  const [mounted, setMounted] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [space, setSpace] = useState(0);
  const anchorRef = useRef<HTMLDivElement>(null);

  // Render nothing on the server — avoids hydration mismatch and SSR ad calls
  useEffect(() => {
    setMounted(true);
  }, []);

  // Reserve exactly the anchor's rendered height (0 while it is hidden).
  useEffect(() => {
    const el = anchorRef.current;
    if (!el) return;
    // ResizeObserver reports the current size as soon as observation starts.
    const observer = new ResizeObserver(() => setSpace(Math.ceil(el.getBoundingClientRect().height)));
    observer.observe(el);
    return () => observer.disconnect();
  }, [mounted, dismissed]);

  if (!mounted || dismissed) return null;
  // Not configured → nothing at all: no anchor, no placeholder text, and no bottom spacer.
  if (!(Boolean(CLIENT_ID) && Boolean(slot))) return null;

  return (
    <>
    <div
      ref={anchorRef}
      // display lives in the class list: an inline `display` would override `md:hidden` and show the
      // mobile anchor on desktop as well.
      className="flex md:hidden"
      data-ad-anchor=""
      style={{
        position: "fixed",
        // Above the mobile bottom nav (MobileBottomNav publishes its height; 0 when absent/hidden).
        bottom: "var(--kv-bottom-nav-h, 0px)",
        left: 0,
        right: 0,
        zIndex: 40,
        flexDirection: "column",
        alignItems: "center",
        backgroundColor: "#ffffff",
        borderTop: "1px solid var(--card-border)",
        boxShadow: "0 -2px 8px rgba(0,0,0,0.06)",
        // The bottom nav pads the safe area when present (it sets --kv-anchor-safe-pad: 0px).
        paddingBottom: "var(--kv-anchor-safe-pad, env(safe-area-inset-bottom, 0px))",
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
            color: "var(--text-dim)",
            background: "none",
            border: "1px solid var(--card-border)",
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
          slot={slot}
          format="horizontal"
          fullWidthResponsive={false}
          style={{ minHeight: 50, width: "100%", display: "block" }}
        />
      </div>
    </div>
    <div aria-hidden="true" data-ad-anchor-spacer="" style={{ height: space }} />
    </>
  );
}
