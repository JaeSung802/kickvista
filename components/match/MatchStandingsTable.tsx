import Image from "next/image";
import type { Locale } from "@/lib/i18n";
import type {
  MatchStandingGroupView,
  MatchStandingRow,
  MatchStandingsView,
  StandingFormItem,
} from "@/lib/match/standings";

// ---------------------------------------------------------------------------
// Phase 4-D5: FotMob-style match standings. Renders the server-built
// `MatchStandingsView` (plain data) as one semantic <table> per shown group.
// Mobile (< md) keeps # / Team / P / GD / Pts; W / D / L / Form appear from
// md up — header and body cells hide together, so header↔cell mapping holds.
// Plain Server Component — no interactivity, so no "use client".
// ---------------------------------------------------------------------------

interface MatchStandingsTableProps {
  view: MatchStandingsView;
  locale: Locale;
  /** Competition name for the screen-reader caption. */
  competitionName?: string | null;
}

const LABELS = {
  ko: {
    rank: "순위", team: "팀", played: "경기", won: "승", drawn: "무", lost: "패",
    gd: "득실", pts: "승점", form: "최근 폼",
    home: "홈", away: "원정", homeFull: "홈팀", awayFull: "원정팀",
    caption: "순위표", formSr: "최근 경기 결과",
    unavailable: "순위 정보가 제공되지 않았습니다.",
    fullStandings: "전체 순위표 보기",
  },
  en: {
    rank: "#", team: "Team", played: "P", won: "W", drawn: "D", lost: "L",
    gd: "GD", pts: "Pts", form: "Form",
    home: "Home", away: "Away", homeFull: "Home team", awayFull: "Away team",
    caption: "Standings", formSr: "Recent results",
    unavailable: "Standings are unavailable.",
    fullStandings: "View full standings",
  },
} as const;

/** Full words for abbreviated EN headers (exposed via <abbr title>). */
const EN_ABBR: Partial<Record<keyof typeof LABELS.en, string>> = {
  rank: "Position", played: "Played", won: "Won", drawn: "Drawn", lost: "Lost",
  gd: "Goal difference", pts: "Points",
};

const FORM_WORD: Record<Locale, Record<"W" | "D" | "L", string>> = {
  ko: { W: "승", D: "무", L: "패" },
  en: { W: "Win", D: "Draw", L: "Loss" },
};
const FORM_UNKNOWN: Record<Locale, string> = { ko: "알 수 없음", en: "Unknown" };

const FORM_STYLE: Record<"W" | "D" | "L" | "unknown", string> = {
  W: "bg-emerald-600 text-white",
  D: "bg-gray-400 text-white",
  L: "bg-red-500 text-white",
  unknown: "bg-white text-gray-500 border border-gray-300",
};

const SIDE_STYLE = {
  home: {
    row: "bg-emerald-50",
    accent: "shadow-[inset_3px_0_0_#059669]",
    badge: "text-emerald-700 bg-emerald-100 border-emerald-300",
  },
  away: {
    row: "bg-blue-50",
    accent: "shadow-[inset_3px_0_0_#2563eb]",
    badge: "text-blue-700 bg-blue-100 border-blue-300",
  },
} as const;

const FOCUS_RING =
  "rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600";

const NUM = "px-1 py-2 text-center text-xs tabular-nums whitespace-nowrap";
const DESKTOP_ONLY = "hidden md:table-cell";

function FormCell({ form, locale }: { form: StandingFormItem[]; locale: Locale }) {
  if (form.length === 0) return <span aria-hidden="true" className="text-gray-300">-</span>;
  const words = form.map((f) => (f.result ? FORM_WORD[locale][f.result] : FORM_UNKNOWN[locale]));
  return (
    <>
      <span className="sr-only">{`${LABELS[locale].formSr}: ${words.join(", ")}`}</span>
      <span aria-hidden="true" className="inline-flex gap-0.5 align-middle">
        {form.map((f, i) => (
          <span
            key={i}
            className={`inline-flex h-[18px] w-[18px] items-center justify-center rounded-full text-[10px] font-bold leading-none ${FORM_STYLE[f.result ?? "unknown"]}`}
          >
            {f.raw}
          </span>
        ))}
      </span>
    </>
  );
}

function StandingRow({ row, locale }: { row: MatchStandingRow; locale: Locale }) {
  const t = LABELS[locale];
  const side = row.side ? SIDE_STYLE[row.side] : null;
  const isMatchTeam = side !== null;
  const nameClass = `min-w-0 truncate text-xs ${isMatchTeam ? "font-semibold" : "font-normal"} text-gray-900`;

  return (
    <tr className={`border-b border-gray-100 last:border-b-0 ${side?.row ?? ""}`}>
      <td className={`${NUM} ${side?.accent ?? ""} ${isMatchTeam ? "font-bold text-gray-900" : "text-gray-500"}`}>
        {row.rank}
      </td>
      <th scope="row" className="py-2 pl-1 pr-2 text-left font-normal">
        <div className="flex min-w-0 items-center gap-2">
          {row.logo ? (
            <Image
              src={row.logo}
              alt=""
              width={18}
              height={18}
              className="h-[18px] w-[18px] shrink-0 object-contain"
              unoptimized
            />
          ) : (
            <span aria-hidden="true" className="h-[18px] w-[18px] shrink-0" />
          )}
          {row.teamHref ? (
            <a href={row.teamHref} className={`${nameClass} hover:underline ${FOCUS_RING}`}>
              {row.teamName}
            </a>
          ) : (
            <span className={nameClass}>{row.teamName}</span>
          )}
          {side && (
            <span
              className={`shrink-0 rounded border px-1 text-[10px] font-bold leading-4 ${side.badge}`}
            >
              <span aria-hidden="true">{row.side === "home" ? t.home : t.away}</span>
              <span className="sr-only">{row.side === "home" ? t.homeFull : t.awayFull}</span>
            </span>
          )}
        </div>
      </th>
      <td className={`${NUM} text-gray-600`}>{row.played}</td>
      <td className={`${NUM} ${DESKTOP_ONLY} text-gray-600`}>{row.won}</td>
      <td className={`${NUM} ${DESKTOP_ONLY} text-gray-600`}>{row.drawn}</td>
      <td className={`${NUM} ${DESKTOP_ONLY} text-gray-600`}>{row.lost}</td>
      <td className={`${NUM} text-gray-600`}>{row.goalDifference}</td>
      <td className={`${NUM} text-sm font-extrabold text-gray-900`}>{row.points}</td>
      <td className={`${DESKTOP_ONLY} py-2 pl-2 pr-3 text-left whitespace-nowrap`}>
        <FormCell form={row.form} locale={locale} />
      </td>
    </tr>
  );
}

function HeaderCell({
  label,
  locale,
  className,
}: {
  label: keyof typeof LABELS.en;
  locale: Locale;
  className: string;
}) {
  const text = LABELS[locale][label];
  const full = locale === "en" ? EN_ABBR[label] : undefined;
  return (
    <th scope="col" className={`py-2 text-[10px] font-bold uppercase tracking-wide text-gray-500 ${className}`}>
      {full ? <abbr title={full} className="no-underline">{text}</abbr> : text}
    </th>
  );
}

function GroupTable({
  group,
  locale,
  caption,
  showTitle,
}: {
  group: MatchStandingGroupView;
  locale: Locale;
  caption: string;
  showTitle: boolean;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
      {showTitle && group.name && (
        <h4 className="border-b border-gray-200 bg-gray-50 px-3 py-2 text-xs font-bold text-gray-700">{group.name}</h4>
      )}
      <table className="w-full table-fixed border-collapse">
        <caption className="sr-only">{caption}</caption>
        <thead className="border-b border-gray-200 bg-gray-50">
          <tr>
            <HeaderCell label="rank" locale={locale} className="w-9 px-1 text-center whitespace-nowrap" />
            <HeaderCell label="team" locale={locale} className="pl-1 pr-2 text-left" />
            <HeaderCell label="played" locale={locale} className="w-9 px-1 text-center whitespace-nowrap" />
            <HeaderCell label="won" locale={locale} className={`w-8 px-1 text-center whitespace-nowrap ${DESKTOP_ONLY}`} />
            <HeaderCell label="drawn" locale={locale} className={`w-8 px-1 text-center whitespace-nowrap ${DESKTOP_ONLY}`} />
            <HeaderCell label="lost" locale={locale} className={`w-8 px-1 text-center whitespace-nowrap ${DESKTOP_ONLY}`} />
            <HeaderCell label="gd" locale={locale} className="w-10 px-1 text-center whitespace-nowrap" />
            <HeaderCell label="pts" locale={locale} className="w-10 px-1 text-center whitespace-nowrap" />
            <HeaderCell label="form" locale={locale} className={`w-[118px] pl-2 pr-3 text-left whitespace-nowrap ${DESKTOP_ONLY}`} />
          </tr>
        </thead>
        <tbody>
          {group.rows.map((row) => (
            <StandingRow key={row.key} row={row} locale={locale} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function MatchStandingsTable({ view, locale, competitionName }: MatchStandingsTableProps) {
  const t = LABELS[locale];

  if (view.status === "unavailable") {
    return (
      <div className="flex flex-col items-center gap-2 rounded-xl border border-gray-200 bg-white px-6 py-10 text-center">
        <span aria-hidden="true" className="text-3xl">📊</span>
        <p className="m-0 text-[13px] text-gray-500">{t.unavailable}</p>
      </div>
    );
  }

  const baseCaption = competitionName ? `${competitionName} ${t.caption}` : t.caption;

  return (
    <div className="flex flex-col gap-3">
      {view.groups.map((group) => (
        <GroupTable
          key={group.key}
          group={group}
          locale={locale}
          showTitle={view.multipleGroups}
          caption={view.multipleGroups && group.name ? `${baseCaption} — ${group.name}` : baseCaption}
        />
      ))}

      {view.fullStandingsHref && (
        <div className="text-right">
          <a
            href={view.fullStandingsHref}
            className={`inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline ${FOCUS_RING}`}
          >
            {t.fullStandings}
            <span aria-hidden="true">→</span>
          </a>
        </div>
      )}
    </div>
  );
}
