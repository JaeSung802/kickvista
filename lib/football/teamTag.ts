import { TEAM_REGISTRY } from "./teamRegistry";

/** What the tag next to a nickname needs. Built on the server, so the team list itself is not sent to every reader. */
export interface TeamTagData { slug: string; ko: string; en: string; color: string }

const COLORS: Record<string, string> = { "🔴": "#dc2626", "🔵": "#2563eb", "⚪": "#e5e7eb", "⚫": "#111827", "🟣": "#7e22ce", "🟡": "#facc15", "🟢": "#16a34a", "🟠": "#f97316", "🟤": "#78350f", "🩷": "#f472b6" };

/** null for no team, or a slug this app does not know. */
export function teamTag(slug: string | null | undefined): TeamTagData | null {
  const t = slug && Object.hasOwn(TEAM_REGISTRY, slug) ? TEAM_REGISTRY[slug] : null;
  return t && { slug: t.slug, ko: t.nameKo, en: t.nameEn, color: COLORS[t.flag] ?? "#9ca3af" };
}
