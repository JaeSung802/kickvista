/**
 * Ad configuration (public build-time values only). An ad renders only when the AdSense client ID and
 * that unit's slot ID are both real; otherwise the component renders nothing — no label, no reserved
 * space, no placeholder — so the site shows plain content until the ad units exist.
 * The AdSense script itself needs only the client ID (app/layout.tsx): the site review looks for it.
 */
const ADSENSE_CLIENT_ID = process.env.NEXT_PUBLIC_ADSENSE_ID ?? "";

/** The slot ID, or "" when it is missing or not a real one (names, stray characters, 0000000000). */
export function realSlot(value: string | undefined): string {
  const slot = value?.trim() ?? "";
  return /^(?!(\d)\1+$)\d{6,}$/.test(slot) ? slot : "";
}

const slotOf = (value: string | undefined) => (ADSENSE_CLIENT_ID ? realSlot(value) : "");

// Written out in full: Next.js inlines NEXT_PUBLIC_* only for literal process.env.NAME reads.
export const AD_SLOTS = {
  banner:    slotOf(process.env.NEXT_PUBLIC_ADSENSE_SLOT_BANNER),
  rectangle: slotOf(process.env.NEXT_PUBLIC_ADSENSE_SLOT_RECTANGLE),
  inContent: slotOf(process.env.NEXT_PUBLIC_ADSENSE_SLOT_IN_CONTENT),
  anchor:    slotOf(process.env.NEXT_PUBLIC_ADSENSE_SLOT_ANCHOR),
};
