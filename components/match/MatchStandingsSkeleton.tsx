import type { MatchStandingsView } from "@/lib/match/standings";

// ---------------------------------------------------------------------------
// Suspense fallback for MatchStandingsTable. Reserves the same vertical space
// using only the shape of the already-built view (group count, row count per
// group, group-title presence, full-standings link presence) — no team data,
// no fixed per-league heights. Cells reuse the real table's padding/font
// classes so row and header heights come from the same CSS at every
// breakpoint. Purely decorative: aria-hidden, no links/buttons/focus targets,
// static (no animation).
// ---------------------------------------------------------------------------

const NUM = "px-1 py-2 text-center text-xs whitespace-nowrap";
const DESKTOP_ONLY = "hidden md:table-cell";
const HEAD = "py-2 text-[10px] font-bold uppercase tracking-wide";
const BAR = "inline-block h-3 rounded bg-gray-200 align-middle";

export default function MatchStandingsSkeleton({ view }: { view: MatchStandingsView }) {
  if (view.status !== "available" || view.groups.length === 0) return null;
  return (
    <div aria-hidden="true" data-standings-skeleton="" className="flex flex-col gap-3">
      {view.groups.map((group) => (
        <div key={group.key} className="overflow-hidden rounded-xl border border-gray-200 bg-white">
          {view.multipleGroups && group.name && (
            <div className="border-b border-gray-200 bg-gray-50 px-3 py-2 text-xs font-bold">
              <span className={`${BAR} w-20`} />
            </div>
          )}
          <table className="w-full table-fixed border-collapse" role="presentation">
            <thead className="border-b border-gray-200 bg-gray-50">
              <tr>
                <th className={`${HEAD} w-9 px-1 text-center`}><span className={`${BAR} h-2 w-4`} /></th>
                <th className={`${HEAD} pl-1 pr-2 text-left`}><span className={`${BAR} h-2 w-8`} /></th>
                <th className={`${HEAD} w-9 px-1 text-center`}><span className={`${BAR} h-2 w-4`} /></th>
                <th className={`${HEAD} w-8 px-1 text-center ${DESKTOP_ONLY}`}><span className={`${BAR} h-2 w-3`} /></th>
                <th className={`${HEAD} w-8 px-1 text-center ${DESKTOP_ONLY}`}><span className={`${BAR} h-2 w-3`} /></th>
                <th className={`${HEAD} w-8 px-1 text-center ${DESKTOP_ONLY}`}><span className={`${BAR} h-2 w-3`} /></th>
                <th className={`${HEAD} w-10 px-1 text-center`}><span className={`${BAR} h-2 w-5`} /></th>
                <th className={`${HEAD} w-10 px-1 text-center`}><span className={`${BAR} h-2 w-5`} /></th>
                <th className={`${HEAD} w-[118px] pl-2 pr-3 text-left ${DESKTOP_ONLY}`}><span className={`${BAR} h-2 w-10`} /></th>
              </tr>
            </thead>
            <tbody>
              {group.rows.map((row) => (
                <tr key={row.key} className="border-b border-gray-100 last:border-b-0">
                  <td className={NUM}><span className={`${BAR} w-4`} /></td>
                  <td className="py-2 pl-1 pr-2 text-left">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="h-[18px] w-[18px] shrink-0 rounded-full bg-gray-200" />
                      <span className={`${BAR} w-24`} />
                    </div>
                  </td>
                  <td className={NUM}><span className={`${BAR} w-4`} /></td>
                  <td className={`${NUM} ${DESKTOP_ONLY}`}><span className={`${BAR} w-3`} /></td>
                  <td className={`${NUM} ${DESKTOP_ONLY}`}><span className={`${BAR} w-3`} /></td>
                  <td className={`${NUM} ${DESKTOP_ONLY}`}><span className={`${BAR} w-3`} /></td>
                  <td className={NUM}><span className={`${BAR} w-5`} /></td>
                  <td className={`${NUM} text-sm`}><span className={`${BAR} w-5`} /></td>
                  <td className={`${DESKTOP_ONLY} py-2 pl-2 pr-3 text-left whitespace-nowrap`}>
                    <span className="inline-block h-[18px] w-[98px] rounded bg-gray-200 align-middle" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
      {view.fullStandingsHref && (
        <div className="text-right">
          <span className={`${BAR} w-24`} />
        </div>
      )}
    </div>
  );
}
