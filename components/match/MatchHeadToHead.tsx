import Image from "next/image";
import Link from "next/link";
import type { H2HData, Team } from "@/lib/football/types";
import type { Locale } from "@/lib/i18n";
import { buildMatchH2HView, type H2HPerspectiveResult, type H2HRowView, type H2HTeamView } from "@/lib/match/h2h";

// ---------------------------------------------------------------------------
// Phase 4-D6: H2H tab. All data/judgement comes from `buildMatchH2HView`
// (outcomes via resolveH2HOutcome, KST dates, localized names, gated links,
// ready-made aria sentences) — this file only renders it. Server Component.
// ---------------------------------------------------------------------------

interface MatchHeadToHeadProps {
  data: H2HData;
  homeTeam: Team;
  awayTeam: Team;
  locale: Locale;
}

const RESULT_BADGE: Record<Locale, Record<H2HPerspectiveResult, string>> = {
  ko: { win: "승", draw: "무", loss: "패" },
  en: { win: "W", draw: "D", loss: "L" },
};
const RESULT_STYLE: Record<H2HPerspectiveResult, string> = {
  win: "bg-emerald-600 text-white",
  draw: "bg-gray-200 text-gray-700",
  loss: "bg-red-500 text-white",
};

function Logo({ team }: { team: H2HTeamView }) {
  return team.logo ? (
    <Image src={team.logo} alt="" width={18} height={18} className="h-[18px] w-[18px] shrink-0 object-contain" unoptimized />
  ) : (
    <span className="h-[18px] w-[18px] shrink-0" />
  );
}

function RowContent({ row, locale }: { row: H2HRowView; locale: Locale }) {
  return (
    <div aria-hidden="true" className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 px-4 py-3">
      {/* Historical home side */}
      <div className="flex min-w-0 items-center gap-1.5">
        <Logo team={row.home} />
        <span className={`min-w-0 truncate text-xs text-gray-900 ${row.homeWon ? "font-semibold" : "font-normal"}`}>{row.home.name}</span>
      </div>

      {/* Score / status / date / league */}
      <div className="flex shrink-0 flex-col items-center gap-0.5 whitespace-nowrap">
        <div className="flex items-center gap-1.5">
          {row.perspectiveResult && (
            <span className={`inline-flex h-4 min-w-4 items-center justify-center rounded px-1 text-[10px] font-bold leading-none ${RESULT_STYLE[row.perspectiveResult]}`}>
              {RESULT_BADGE[locale][row.perspectiveResult]}
            </span>
          )}
          <span className="text-sm font-bold tabular-nums tracking-wide text-gray-900">
            {row.homeScoreText}–{row.awayScoreText}
          </span>
        </div>
        {row.statusLabel && (
          <span className="rounded-full bg-gray-100 px-1.5 text-[10px] font-semibold leading-4 text-gray-600">
            {row.statusLabel}
            {row.penaltyScore && <span className="tabular-nums"> {row.penaltyScore.home}–{row.penaltyScore.away}</span>}
          </span>
        )}
        <span className="text-[10px] tabular-nums text-gray-400">{row.dateText}</span>
        <span className="max-w-[7rem] truncate text-[9px] text-gray-400">{row.leagueName}</span>
      </div>

      {/* Historical away side */}
      <div className="flex min-w-0 items-center justify-end gap-1.5">
        <span className={`min-w-0 truncate text-right text-xs text-gray-900 ${row.awayWon ? "font-semibold" : "font-normal"}`}>{row.away.name}</span>
        <Logo team={row.away} />
      </div>
    </div>
  );
}

// Label wraps as one text flow (whole words / Korean eojeol), up to 2 lines; all
// three share the 2-line min height so the numbers stay aligned.
function SummaryStat({ count, label, className }: { count: number; label: string; className: string }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center">
      <span className={`shrink-0 text-[28px] font-extrabold leading-tight tabular-nums ${className}`}>{count}</span>
      <span className="mt-1 line-clamp-2 min-h-8 w-full break-keep wrap-break-word text-center text-[11px] leading-4 text-gray-500">
        {label}
      </span>
    </div>
  );
}

export default function MatchHeadToHead({ data, homeTeam, awayTeam, locale }: MatchHeadToHeadProps) {
  const ko = locale === "ko";
  const view = buildMatchH2HView({ data, currentHomeTeam: homeTeam, currentAwayTeam: awayTeam, locale });
  const winsSuffix = ko ? " 승" : " wins";

  if (view.matchCount === 0 || view.rows.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2.5 rounded-xl border border-gray-200 bg-white px-6 py-10 text-center">
        <span aria-hidden="true" className="text-[32px]">⚽</span>
        <p className="m-0 text-[13px] text-gray-400">
          {ko ? "표시할 역대 맞대결 기록이 없습니다." : "No head-to-head records are available."}
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Summary — numbers + text labels carry the meaning; the bar is decorative. */}
      <div className="rounded-xl border border-gray-200 bg-white px-6 py-5">
        <p className="mb-3.5 mt-0 text-[11px] font-bold uppercase tracking-wide text-gray-400">{view.summaryTitle}</p>
        <div className="flex items-start gap-3">
          <SummaryStat count={view.homeWins} label={`${view.homeTeam.name}${winsSuffix}`} className="text-emerald-600" />
          <SummaryStat count={view.draws} label={ko ? "무승부" : "Draws"} className="text-gray-500" />
          <SummaryStat count={view.awayWins} label={`${view.awayTeam.name}${winsSuffix}`} className="text-blue-600" />
        </div>
        <div aria-hidden="true" className="mt-4 flex h-1.5 overflow-hidden rounded-full bg-gray-100">
          <div className="bg-emerald-600" style={{ width: `${view.ratios.homeWins}%` }} />
          <div className="bg-gray-300" style={{ width: `${view.ratios.draws}%` }} />
          <div className="bg-blue-600" style={{ width: `${view.ratios.awayWins}%` }} />
        </div>
      </div>

      {/* Matches — historical home/away positions preserved */}
      <ul role="list" className="m-0 list-none divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-200 bg-white p-0">
        {view.rows.map((row) => (
          <li key={row.key}>
            {row.href ? (
              <Link
                href={row.href}
                aria-label={row.ariaLabel}
                className="block text-inherit no-underline hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-emerald-600"
              >
                <RowContent row={row} locale={locale} />
              </Link>
            ) : (
              <div role="group" aria-label={row.ariaLabel}>
                <RowContent row={row} locale={locale} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
