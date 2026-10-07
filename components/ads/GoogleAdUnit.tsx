"use client";

/**
 * GoogleAdUnit — renders a real AdSense <ins> element.
 * Lazy-loads via IntersectionObserver (rootMargin: 300px) so ads never
 * block the initial render and only initialise when near the viewport.
 *
 * Only ever rendered with an `AdUnit` already validated server-side by
 * `lib/ads/config.ts` — `clientId`/`slot` arrive as plain props, so this
 * client bundle never reads AdSense env vars itself.
 */

import { useEffect, useRef } from "react";

interface GoogleAdUnitProps {
  /** Validated AdSense publisher ID (ca-pub-…) */
  clientId: string;
  /** Validated AdSense data-ad-slot value */
  slot: string;
  format?: "auto" | "rectangle" | "vertical" | "horizontal" | "fluid";
  style?: React.CSSProperties;
  className?: string;
}

declare global {
  interface Window {
    adsbygoogle: unknown[];
  }
}

export default function GoogleAdUnit({
  clientId,
  slot,
  format = "auto",
  style,
  className,
}: GoogleAdUnitProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const pushed = useRef(false);

  useEffect(() => {
    if (pushed.current || !containerRef.current) return;

    const el = containerRef.current;

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0].isIntersecting || pushed.current) return;
        // AdSense marks an initialised <ins> with data-adsbygoogle-status —
        // never push twice for the same element (e.g. a dev-mode remount).
        if (el.querySelector("ins.adsbygoogle[data-adsbygoogle-status]")) {
          pushed.current = true;
          observer.disconnect();
          return;
        }
        try {
          window.adsbygoogle = window.adsbygoogle || [];
          window.adsbygoogle.push({});
          pushed.current = true;
        } catch {
          // adsbygoogle not ready yet; script's onload will handle it
        }
        observer.disconnect();
      },
      { rootMargin: "300px" }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={containerRef} className={className}>
      <ins
        className="adsbygoogle"
        style={{ display: "block", ...style }}
        data-ad-client={clientId}
        data-ad-slot={slot}
        data-ad-format={format}
        data-full-width-responsive="true"
      />
    </div>
  );
}
