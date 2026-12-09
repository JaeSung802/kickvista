/**
 * Ad configuration (public build-time values only). An ad renders only when the AdSense client ID and
 * the unit's slot are both set; otherwise the component renders nothing — no label, no reserved space,
 * no placeholder text — so an unconfigured build (local, preview without ads) shows plain content.
 */
export const ADSENSE_CLIENT_ID = process.env.NEXT_PUBLIC_ADSENSE_ID ?? "";

export function isAdConfigured(slot: string | undefined | null): boolean {
  return Boolean(ADSENSE_CLIENT_ID) && Boolean(slot);
}
