/**
 * One rule for standings zones, shared by the league overview table and the standings page (#63).
 *
 * Only the API's `description` of a row decides its zone ("Promotion - Champions League (League phase: )",
 * "Relegation - Championship", …). There is deliberately NO position fallback: how many places qualify or go down
 * differs per league and season, so a rank alone is not evidence of a zone. A table without descriptions shows no zones.
 */
export type ZoneKey = "cl" | "el" | "ecl" | "rel";

/** Legend order. */
export const ZONE_ORDER: readonly ZoneKey[] = ["cl", "el", "ecl", "rel"];

export function descriptionToZone(desc?: string | null): ZoneKey | null {
  if (!desc) return null;
  const d = desc.toLowerCase();
  if (d.includes("relegation")) return "rel"; // must be first — "Relegation - Championship" contains "champion"
  if (d.includes("champions league")) return "cl";
  if (d.includes("champions")) return "cl";
  if (d.includes("conference")) return "ecl";
  if (d.includes("europa")) return "el";
  return null;
}

export const ZONE_COLOR: Record<ZoneKey, string> = {
  cl: "#3b82f6",
  el: "#f59e0b",
  ecl: "#06b6d4",
  rel: "#ef4444",
};

export const ZONE_LABEL: Record<"ko" | "en", Record<ZoneKey, string>> = {
  ko: { cl: "챔피언스리그", el: "유로파리그", ecl: "컨퍼런스리그", rel: "강등권" },
  en: { cl: "Champions League", el: "Europa League", ecl: "Conference League", rel: "Relegation" },
};

/** Zones that actually occur in the table, in legend order (the legend never lists a zone no row has). */
export function zonesPresent(rows: readonly { description?: string | null }[]): ZoneKey[] {
  const seen = new Set<ZoneKey>();
  for (const r of rows) {
    const z = descriptionToZone(r.description);
    if (z) seen.add(z);
  }
  return ZONE_ORDER.filter((z) => seen.has(z));
}
