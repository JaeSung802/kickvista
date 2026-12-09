/** Standings zone legend (#63) — same colours and labels on the league overview and the standings page. Server-safe. */
import { ZONE_COLOR, ZONE_LABEL, type ZoneKey } from "@/lib/football/standingZones";

export default function ZoneLegend({ zones, locale, className = "" }: { zones: readonly ZoneKey[]; locale: "ko" | "en"; className?: string }) {
  if (zones.length === 0) return null;
  return (
    <div data-zone-legend="" className={`flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-gray-500 ${className}`}>
      <span className="font-semibold">{locale === "ko" ? "구간 안내" : "Zone Key"}:</span>
      {zones.map((z) => (
        <span key={z} data-zone-legend-item={z} className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: ZONE_COLOR[z] }} />
          {ZONE_LABEL[locale][z]}
        </span>
      ))}
    </div>
  );
}
