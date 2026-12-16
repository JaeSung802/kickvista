/** Faint pitch markings for the dark "scoreboard" surfaces (match header, home featured match). Decorative only. */
export function PitchLines({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 1000 420" preserveAspectRatio="xMidYMid slice"
      className={`pointer-events-none absolute inset-0 h-full w-full ${className}`}
      fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke">
      <rect x="20" y="20" width="960" height="380" rx="4" />
      <line x1="500" y1="20" x2="500" y2="400" />
      <circle cx="500" cy="210" r="78" />
      <circle cx="500" cy="210" r="4" fill="currentColor" />
      <rect x="20" y="105" width="150" height="210" />
      <rect x="20" y="160" width="55" height="100" />
      <path d="M170 160 A 78 78 0 0 1 170 260" />
      <rect x="830" y="105" width="150" height="210" />
      <rect x="925" y="160" width="55" height="100" />
      <path d="M830 160 A 78 78 0 0 0 830 260" />
    </svg>
  );
}
