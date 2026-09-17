"use client";

/**
 * PlayerPhoto — displays a player's photo from API-Football CDN (or the
 * API's own verified `photo` URL when available via getPlayerPhotoUrl()).
 * Falls back to an initials circle when:
 *   - No photo URL is available, or
 *   - The image fails to load (onError).
 *
 * Known limitation (documented, not solved here): API-Football can return
 * HTTP 200 with a generic "image not available" placeholder graphic for a
 * technically-valid photo URL. `onError` never fires for that case, so this
 * component cannot detect or fall back for it — only a genuine network/HTTP
 * failure triggers the initials fallback.
 */

import Image from "next/image";
import { useState } from "react";

interface PlayerPhotoProps {
  photoUrl: string | null;
  name: string;
  size?: number; // px, default 40
  /** Set only for an above-the-fold, LCP-critical instance (e.g. the player
   *  detail page header) — never for list/grid usages like the squad list,
   *  which must stay lazy. Maps to next/image's `priority`, which implies
   *  eager loading + preload; `loading` and `priority` are mutually
   *  exclusive on next/image, so this component never sets both. */
  eager?: boolean;
}

export function PlayerPhoto({ photoUrl, name, size = 40, eager = false }: PlayerPhotoProps) {
  const [failed, setFailed] = useState(false);
  // Reset the failed state whenever the photo source changes (e.g. navigating
  // from one player to another while this component instance is reused), so a
  // previous player's load failure never sticks to the next player. Adjusting
  // state during render (React's recommended pattern for "derived from a
  // changed prop") rather than in a useEffect avoids an extra render pass.
  const [trackedUrl, setTrackedUrl] = useState(photoUrl);
  if (photoUrl !== trackedUrl) {
    setTrackedUrl(photoUrl);
    setFailed(false);
  }

  const initials = name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");

  if (!photoUrl || failed) {
    return (
      <span
        style={{ width: size, height: size, fontSize: size * 0.36 }}
        className="inline-flex items-center justify-center rounded-full bg-gray-200 text-gray-600 font-bold shrink-0 select-none"
        title={name}
      >
        {initials}
      </span>
    );
  }

  return (
    <Image
      src={photoUrl}
      alt={name}
      width={size}
      height={size}
      // Tailwind preflight (`img { height: auto }`) overrides next/image's
      // height attribute while leaving width alone, which triggers Next's
      // "width or height modified, but not the other" warning (same root
      // cause as TeamLogo.tsx/LeagueLogo.tsx). Inline style wins over the
      // stylesheet rule, so both stay pinned at `size` as intended.
      style={{ width: size, height: size }}
      className="rounded-full object-cover shrink-0 bg-gray-100 border border-gray-200"
      onError={() => setFailed(true)}
      {...(eager ? { priority: true } : { loading: "lazy" as const })}
    />
  );
}
