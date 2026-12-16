/** Small line icons used in place of emoji (decorative: the text next to them carries the meaning). Server-safe. */
type P = { className?: string };

export function ChevronRightIcon({ className = "h-3.5 w-3.5" }: P) {
  return (
    <svg className={className} viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <path fillRule="evenodd" d="M7.2 14.8a.75.75 0 0 1 0-1.06L10.94 10 7.2 6.26a.75.75 0 1 1 1.06-1.06l4.27 4.27a.75.75 0 0 1 0 1.06l-4.27 4.27a.75.75 0 0 1-1.06 0Z" clipRule="evenodd" />
    </svg>
  );
}

export function CommentIcon({ className = "h-3.5 w-3.5" }: P) {
  return (
    <svg className={className} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
      <path strokeLinejoin="round" d="M3.5 5.5A2 2 0 0 1 5.5 3.5h9a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H9l-3.5 3v-3a2 2 0 0 1-2-2v-6Z" />
    </svg>
  );
}

export function EyeIcon({ className = "h-3.5 w-3.5" }: P) {
  return (
    <svg className={className} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
      <path d="M1.75 10S4.75 4.25 10 4.25 18.25 10 18.25 10 15.25 15.75 10 15.75 1.75 10 1.75 10Z" />
      <circle cx="10" cy="10" r="2.5" />
    </svg>
  );
}

export function PinIcon({ className = "h-3.5 w-3.5" }: P) {
  return (
    <svg className={className} viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <path d="M12.6 2.6a1 1 0 0 1 1.4 0l3.4 3.4a1 1 0 0 1 0 1.4l-.7.7a1 1 0 0 1-1.1.2l-2.7 2.7.3 3a1 1 0 0 1-.3.8l-.7.7a1 1 0 0 1-1.4 0L8 12.7l-4.3 4.3a.75.75 0 1 1-1.1-1.1L6.9 11.6 4.1 8.8a1 1 0 0 1 0-1.4l.7-.7a1 1 0 0 1 .8-.3l3 .3 2.7-2.7a1 1 0 0 1 .2-1.1l.7-.7Z" />
    </svg>
  );
}

export function PencilIcon({ className = "h-4 w-4" }: P) {
  return (
    <svg className={className} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="m12.5 4.5 3 3M4 16l.8-3.6L13.6 3.6a1.4 1.4 0 0 1 2 0l.8.8a1.4 1.4 0 0 1 0 2l-8.8 8.8L4 16Z" />
    </svg>
  );
}

export function FlameIcon({ className = "h-3.5 w-3.5" }: P) {
  return (
    <svg className={className} viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <path d="M10.6 1.9a.75.75 0 0 0-1.2.1C8.2 4 6.8 5.3 5.7 6.6 4.5 8 3.75 9.5 3.75 11.5a6.25 6.25 0 0 0 12.5 0c0-2.2-1-4-2.2-5.4-.3-.35-.85-.2-.95.25-.2.9-.6 1.6-1.2 2.1.1-2.2-.4-4.4-1.3-6.55ZM10 17a2.75 2.75 0 0 1-2.75-2.75c0-1.4.9-2.4 1.9-3.3.3-.25.75-.1.8.3.1.7.45 1.2 1 1.5.2-.5.35-1 .4-1.6.04-.35.45-.5.7-.27.8.8 1.7 1.95 1.7 3.37A2.75 2.75 0 0 1 10 17Z" />
    </svg>
  );
}

/** KickVista points coin (amber disc with "P"). */
export function CoinIcon({ className = "h-4 w-4" }: P) {
  return (
    <svg className={className} viewBox="0 0 20 20" aria-hidden="true">
      <circle cx="10" cy="10" r="8.5" fill="#F59E0B" />
      <circle cx="10" cy="10" r="6.5" fill="none" stroke="#FCD34D" strokeWidth="1" />
      <path d="M8.2 14V6.2h2.6a2.3 2.3 0 0 1 0 4.6H8.2" fill="none" stroke="#fff" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function SparkleIcon({ className = "h-4 w-4" }: P) {
  return (
    <svg className={className} viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <path d="M10 2.5c.3 0 .55.2.62.5l.7 2.8a3.5 3.5 0 0 0 2.55 2.55l2.8.7a.64.64 0 0 1 0 1.24l-2.8.7a3.5 3.5 0 0 0-2.55 2.55l-.7 2.8a.64.64 0 0 1-1.24 0l-.7-2.8a3.5 3.5 0 0 0-2.55-2.55l-2.8-.7a.64.64 0 0 1 0-1.24l2.8-.7A3.5 3.5 0 0 0 8.68 5.8l.7-2.8A.64.64 0 0 1 10 2.5Z" />
    </svg>
  );
}

export function TrophyIcon({ className = "h-5 w-5" }: P) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M8 4h8v5a4 4 0 0 1-8 0V4ZM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4" />
    </svg>
  );
}

export function UserIcon({ className = "h-5 w-5" }: P) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
      <circle cx="12" cy="8.5" r="3.75" />
      <path strokeLinecap="round" d="M4.75 20a7.25 7.25 0 0 1 14.5 0" />
    </svg>
  );
}

export function ThumbUpIcon({ className = "h-3.5 w-3.5" }: P) {
  return (
    <svg className={className} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M6.5 9 9.6 2.9a1.6 1.6 0 0 1 2.2 1.5V7.5h3.6a1.7 1.7 0 0 1 1.7 2l-1 5.6a1.7 1.7 0 0 1-1.7 1.4H6.5M6.5 9v7.5M6.5 9H3.2v7.5h3.3" />
    </svg>
  );
}
