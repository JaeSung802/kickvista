import { getRank } from "@/lib/ranks";
import { FRAMES, NAMES, TITLES, nameHash, type AvatarLook } from "@/lib/cosmetics";
import type { TeamTagData } from "@/lib/football/teamTag";
import { Character } from "@/components/ui/Character";

/**
 * How a member looks everywhere (community, my page, header, shop preview): their character's face, with the frame,
 * nickname colour and title from the point shop. No member-supplied picture URLs: an outside image address would see every
 * reader's visit.
 */
const TINTS = ["#a7f3d0", "#bae6fd", "#c7d2fe", "#fde68a", "#fecdd3", "#99f6e4"];

export function UserAvatar({ name, avatar, border, size = 32 }: { name: string; avatar?: AvatarLook | null; border?: string | null; size?: number }) {
  const ring = size >= 40 ? 3 : 2;
  const frame = border ? FRAMES[border] : undefined;
  return (
    <span aria-hidden="true" data-avatar-border={border ?? ""} className="relative inline-flex shrink-0 rounded-full" style={{ width: size, height: size }}>
      {frame && <span className={`absolute rounded-full ${frame.spin ? "motion-safe:animate-[kv-spin_6s_linear_infinite]" : ""}`} style={{ inset: 1 - ring * 2, background: frame.bg }} />}
      <span
        className="relative h-full w-full select-none overflow-hidden rounded-full"
        style={{
          backgroundColor: TINTS[nameHash(name) % TINTS.length],
          boxShadow: frame ? `0 0 0 ${ring - 1}px #fff` : border?.startsWith("#") ? `0 0 0 ${ring - 1}px #fff, 0 0 0 ${ring * 2 - 1}px ${border}` : undefined,
        }}
      >
        <Character name={name} look={avatar} className="h-full w-full" />
      </span>
    </span>
  );
}

/** Nickname in the colour bought in the point shop (plain text without one). `onDark` = on a profile card. */
export function MemberName({ name, look, onDark = false }: { name: string; look?: string | null; onDark?: boolean }) {
  const n = look ? NAMES[look] : undefined;
  if (!n) return <>{name}</>;
  return (
    <span data-name-style={look} className={`bg-clip-text text-transparent ${n.move ? "bg-[length:200%_100%] motion-safe:animate-[shimmer_12s_linear_infinite]" : ""}`}
      style={{ backgroundImage: `linear-gradient(90deg, ${onDark ? n.dark : n.light})` }}>{name}</span>
  );
}

/** The member's team: its name as plain text with a dot in its colour (no crest). Readable on light and dark cards. */
export function TeamTag({ team, isKo }: { team?: TeamTagData | null; isKo: boolean }) {
  if (!team) return null;
  return (
    <span data-team-tag={team.slug} className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-md bg-white px-1.5 py-0.5 text-[11px] font-semibold leading-none text-gray-700 ring-1 ring-inset ring-gray-200">
      <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full ring-1 ring-inset ring-black/15" style={{ backgroundColor: team.color }} />
      <span className="truncate leading-normal">{isKo ? team.ko : team.en}</span>
    </span>
  );
}

/** Title bought in the point shop; nothing for the default "Rookie". */
export function TitleBadge({ title, isKo }: { title?: string | null; isKo: boolean }) {
  const t = title ? TITLES[title] : undefined;
  if (!t) return null;
  return <span data-title-badge={title} className={`inline-block shrink-0 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-bold leading-none ${t.cls}`}>{isKo ? t.ko : t.en}</span>;
}

/** Points rank: a colour dot + its name (the colours alone are too light to read as text). `staff`: the site admin, shown as such instead. */
export function RankLabel({ points, isKo, staff, className = "text-gray-500" }: { points: number; isKo: boolean; staff?: boolean; className?: string }) {
  const r = getRank(points);
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-medium ${className}`}>
      <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ backgroundColor: staff ? "var(--brand-emerald)" : r.color }} />
      {staff ? (isKo ? "운영자" : "Admin") : isKo ? r.label.ko : r.label.en}
    </span>
  );
}
