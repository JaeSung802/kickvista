/**
 * One match row, used by every match list (home, league fixtures/results, team overview/matches) so they read alike.
 * Symmetric around the centre (score or kick-off time): home team right-aligned, away team left-aligned. A narrow
 * lead column on the left shows the status (FT / minute / postponed) unless the caller passes its own `lead`
 * (team pages: W/D/L badge or date). Team names wrap to two lines instead of being cut off.
 */
import type { ReactNode } from "react";
import type { MatchViewModel } from "@/lib/football/adapters";
import { TeamLogo } from "@/components/ui/TeamLogo";

export type MatchRowData = Pick<
  MatchViewModel,
  "id" | "homeTeam" | "awayTeam" | "homeLogo" | "awayLogo" | "homeScore" | "awayScore" | "status" | "time" | "minute" | "finishKind" | "date"
>;

export function statusLabel(match: MatchRowData, isKo: boolean): string | null {
  switch (match.status) {
    case "finished":
      if (match.finishKind === "AET") return isKo ? "연장" : "AET";
      if (match.finishKind === "PEN") return isKo ? "PK" : "PEN";
      return isKo ? "종료" : "FT";
    case "live":      return typeof match.minute === "number" ? `${match.minute}'` : "LIVE";
    case "postponed": return isKo ? "연기" : "PST";
    case "cancelled": return isKo ? "취소" : "CANC";
    default:          return null;
  }
}

const RESULT_STYLE = { W: "bg-emerald-600 text-white", D: "bg-gray-200 text-gray-700", L: "bg-red-500 text-white" } as const;
const RESULT_KO = { W: "승", D: "무", L: "패" } as const;

/** Lead column for a team's list: W/D/L badge over the date for a result, the date alone for a fixture. */
export function TeamMatchLead({ match, teamName, isKo }: { match: MatchRowData; teamName: string; isKo: boolean }) {
  const date = match.date
    ? new Date(match.date + "T12:00:00").toLocaleDateString(isKo ? "ko-KR" : "en-GB", { month: "numeric", day: "numeric" })
    : null;
  const finished = match.status === "finished" && match.homeScore != null && match.awayScore != null;
  if (!finished) return <span className="text-[11px] font-medium text-gray-500 tabular-nums">{date ?? statusLabel(match, isKo)}</span>;
  const isHome = match.homeTeam === teamName;
  const diff = (isHome ? 1 : -1) * ((match.homeScore ?? 0) - (match.awayScore ?? 0));
  const r = diff > 0 ? "W" : diff < 0 ? "L" : "D";
  return (
    <span className="flex flex-col items-start gap-1">
      <span className={`inline-flex h-5 min-w-5 items-center justify-center rounded px-1 text-[11px] font-bold ${RESULT_STYLE[r]}`}>
        {isKo ? RESULT_KO[r] : r}
      </span>
      {date && <span className="text-[10px] text-gray-400 tabular-nums">{date}</span>}
    </span>
  );
}

export function MatchRow({
  match,
  locale,
  lead,
  focusTeam,
}: {
  match: MatchRowData;
  locale: "ko" | "en";
  /** Replaces the status in the left column. */
  lead?: ReactNode;
  /** Team pages: this team is bold instead of the winner. */
  focusTeam?: string;
}) {
  const isKo     = locale === "ko";
  const isLive   = match.status === "live";
  const hasScore = (match.status === "live" || match.status === "finished") && match.homeScore != null && match.awayScore != null;
  const homeBold = focusTeam ? match.homeTeam === focusTeam : hasScore && (match.homeScore ?? 0) > (match.awayScore ?? 0);
  const awayBold = focusTeam ? match.awayTeam === focusTeam : hasScore && (match.awayScore ?? 0) > (match.homeScore ?? 0);
  const status   = statusLabel(match, isKo);
  const centre   = hasScore ? `${match.homeScore} – ${match.awayScore}` : match.status === "upcoming" ? (match.time ?? "—") : "–";
  const a11y     = `${match.homeTeam} ${hasScore ? `${match.homeScore} : ${match.awayScore}` : centre} ${match.awayTeam}${status ? `, ${status}` : ""}`;
  const name     = "text-[13px] leading-tight break-keep wrap-break-word hyphens-auto line-clamp-2";

  return (
    <a
      href={`/${locale}/match/${match.id}`}
      data-match-row={match.id}
      data-match-status={match.status}
      aria-label={a11y}
      className="grid grid-cols-[2.25rem_minmax(0,1fr)_3.25rem_minmax(0,1fr)] items-center gap-1.5 px-3 py-2.5 sm:grid-cols-[2.75rem_minmax(0,1fr)_3.75rem_minmax(0,1fr)] sm:gap-2 no-underline transition-colors hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600 sm:px-4"
    >
      {lead ?? (
        <span data-match-state="" className={`truncate text-[11px] font-semibold tabular-nums ${isLive ? "text-red-600" : "text-gray-400"}`}>
          {status ?? ""}
        </span>
      )}

      <span className="flex min-w-0 items-center justify-end gap-1.5">
        <span className={`${name} text-right ${homeBold ? "font-bold text-gray-900" : "text-gray-700"}`}>{match.homeTeam}</span>
        <TeamLogo logo={match.homeLogo} name={match.homeTeam} size={18} />
      </span>

      <span
        className={`whitespace-nowrap text-center font-score text-[17px] leading-none tabular-nums ${
          hasScore ? `font-bold ${isLive ? "text-red-600" : "text-gray-900"}` : "font-semibold text-gray-500"
        }`}
      >
        {centre}
      </span>

      <span className="flex min-w-0 items-center gap-1.5">
        <TeamLogo logo={match.awayLogo} name={match.awayTeam} size={18} />
        <span className={`${name} ${awayBold ? "font-bold text-gray-900" : "text-gray-700"}`}>{match.awayTeam}</span>
      </span>
    </a>
  );
}
