/**
 * AdBanner — full-width leaderboard banner (728 × 90 on desktop, responsive).
 *
 * Env vars — see `lib/ads/config.ts` for the full activation policy:
 *   NEXT_PUBLIC_ADSENSE_SLOT_BANNER → default slot ID for this unit
 *
 * slot prop is optional — defaults to NEXT_PUBLIC_ADSENSE_SLOT_BANNER.
 * Renders NOTHING (no label, wrapper or reserved space) unless the unit
 * resolves; `wrapperClassName` lets a call site's spacing wrapper disappear
 * together with the ad instead of being left behind empty.
 */

import { getAdUnit } from "@/lib/ads/config";
import AdBannerFrame from "./AdBannerFrame";

interface AdBannerProps {
  /**
   * AdSense slot ID. Defaults to NEXT_PUBLIC_ADSENSE_SLOT_BANNER env var.
   * Pass explicitly only when you need a different slot on the same page.
   */
  slot?: string;
  className?: string;
  /** Outer spacing wrapper, rendered only when the ad itself renders. */
  wrapperClassName?: string;
}

export default function AdBanner({ slot, className = "", wrapperClassName }: AdBannerProps) {
  const unit = getAdUnit("banner", slot);
  if (!unit) return null;

  const ad = <AdBannerFrame unit={unit} className={className} />;
  return wrapperClassName ? <div className={wrapperClassName}>{ad}</div> : ad;
}
