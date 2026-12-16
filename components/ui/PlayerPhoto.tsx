"use client";

import { useState } from "react";

/**
 * API-Football player photo (150px source, so keep `size` at or under ~96 for sharp retina rendering), with a
 * neutral silhouette when there is no id or the image fails. Decorative: the name is always written next to it.
 */
export function PlayerPhoto({ id, size = 44 }: { id: number | null | undefined; size?: number }) {
  const [failed, setFailed] = useState(false);
  const box = { width: size, height: size };
  if (!id || failed) {
    return (
      <span aria-hidden="true" style={box} className="flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-gray-100">
        <svg viewBox="0 0 36 36" width={size * 0.62} height={size * 0.62} fill="none">
          <circle cx="18" cy="13" r="6" fill="var(--text-dim)" />
          <path d="M5 34c0-7.2 5.8-13 13-13s13 5.8 13 13" fill="var(--text-dim)" />
        </svg>
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`https://media.api-sports.io/football/players/${id}.png`}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      style={box}
      className="shrink-0 rounded-full bg-gray-100 object-cover"
      ref={(el) => { if (el && el.complete && el.naturalWidth === 0) setFailed(true); }}
      onError={() => setFailed(true)}
    />
  );
}
