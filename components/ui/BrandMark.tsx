import { useId } from "react";

/**
 * KickVista mark: the pitch's centre circle and halfway line on a night-green tile, with an emerald centre spot.
 * Same drawing as app/icon.svg (favicon) and public/apple-touch-icon.png — keep them in step.
 */
export function BrandMark({ size = 28, className }: { size?: number; className?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true" className={className}>
      <defs>
        <radialGradient id={`${id}g`} cx="50%" cy="0%" r="100%">
          <stop offset="0%" stopColor="#047857" />
          <stop offset="100%" stopColor="#022C22" />
        </radialGradient>
        <clipPath id={`${id}c`}><rect width="32" height="32" rx="8" /></clipPath>
      </defs>
      <g clipPath={`url(#${id}c)`}>
        <rect width="32" height="32" fill={`url(#${id}g)`} />
        <path d="M16 0v32" stroke="#fff" strokeOpacity=".9" strokeWidth="2.2" />
        <circle cx="16" cy="16" r="8" fill="#022C22" stroke="#fff" strokeWidth="2.4" />
        <circle cx="16" cy="16" r="3.2" fill="#34D399" />
      </g>
    </svg>
  );
}
