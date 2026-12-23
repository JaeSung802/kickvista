import { redirect } from "next/navigation";
import type { Locale } from "@/lib/i18n";
import { LEAGUE_BY_SLUG } from "@/lib/football/constants";
import { getTeamNameKo } from "@/lib/football/teamRegistry";
import {
  PAGE_SIZE, applyView, formatPlainDate, kstToday, pageCount, seasonLabel, transfersHref,
  type TransferItem, type TransferKind, type TransferParams, type TransferTeam,
} from "@/lib/football/transfers";
import { checkTeam, loadTransferScope, registryById, type ScopeLists, type ScopeTeam } from "@/lib/football/transfers-query";
import TeamLogo from "./TeamLogo";
import { PlayerPhoto } from "@/components/ui/PlayerPhoto";

// ─── names, links, labels ─────────────────────────────────────────────────────

/** Shown name: KickVista's name for a registered team id, else the Korean name table, else the provider's name. */
export function teamName(t: { id: number; name: string }, isKo: boolean): string {
  const reg = registryById(t.id);
  if (isKo) return reg?.nameKo ?? getTeamNameKo(t.name) ?? t.name;
  return reg?.nameEn ?? t.name;
}
/** Korean names used by search in addition to the provider's names. */
function koNames(t: TransferTeam): string[] {
  const n = registryById(t.id)?.nameKo ?? getTeamNameKo(t.name);
  return n ? [n] : [];
}

export const KIND: Record<TransferKind, { ko: string; en: string; cls: string }> = {
  fee:           { ko: "이적료",    en: "Fee",           cls: "bg-emerald-600 text-white" },
  transfer:      { ko: "이적",      en: "Transfer",      cls: "bg-emerald-50 text-emerald-700" },
  free:          { ko: "자유 계약", en: "Free transfer", cls: "bg-sky-50 text-sky-700" },
  loan:          { ko: "임대",      en: "Loan",          cls: "bg-amber-50 text-amber-700" },
  "loan-return": { ko: "임대 복귀", en: "End of loan",   cls: "bg-violet-50 text-violet-700" },
  undisclosed:   { ko: "금액 미공개", en: "Undisclosed fee", cls: "bg-gray-100 text-gray-600" },
  unknown:       { ko: "정보 없음", en: "Not available", cls: "bg-gray-100 text-gray-500" },
  other:         { ko: "기타",      en: "Other",         cls: "bg-gray-100 text-gray-600" },
};

/** What the fee column says. A fee string that could not be read is shown as given, never as a number. */
function feeText(t: TransferItem, isKo: boolean): { main: string; note: string | null } {
  if (t.kind === "fee") return t.fee ? { main: t.fee.label, note: null } : { main: t.rawType ?? "", note: isKo ? "금액 형식 확인 불가" : "Amount format not recognised" };
  if (t.kind === "other") return { main: t.rawType ?? "", note: isKo ? "공급자 표기 그대로" : "As given by the provider" };
  return { main: isKo ? KIND[t.kind].ko : KIND[t.kind].en, note: null };
}

function kstDateTime(iso: string, isKo: boolean): string {
  const d = new Date(new Date(iso).getTime() + 9 * 3_600_000).toISOString();
  return `${formatPlainDate(d.slice(0, 10), isKo)} ${d.slice(11, 16)} KST`;
}

const T = {
  ko: {
    count: (n: number) => `${n.toLocaleString("ko-KR")}건`,
    partialTitle: (failed: number, total: number) => `팀 ${total}개 중 ${failed}개의 기록을 불러오지 못했습니다.`,
    partialBody: "아래 목록은 불러온 팀의 기록만 담고 있어 전체가 아닙니다. 그래서 건수를 표시하지 않습니다.",
    failedTeams: "불러오지 못한 팀",
    errorTitle: "이적 기록을 불러오지 못했습니다.",
    errorBody: (n: number) => `선택한 범위의 팀 ${n}개 모두 데이터 공급자 응답을 받지 못했습니다. 잠시 후 다시 시도해 주세요.`,
    retry: "다시 시도",
    unavailableTitle: "지금은 이적 기록을 제공할 수 없습니다.",
    unavailableBody: "이적 데이터 공급자가 연결되어 있지 않습니다.",
    emptyTitle: "조건에 맞는 이적이 없습니다.",
    emptyBody: "기간을 늘리거나 유형·검색어를 지워 보세요.",
    clearSearch: "검색어 지우기",
    longerPeriod: "최근 2년으로 보기",
    searchScope: (q: string, scope: string) => `‘${q}’ 검색 결과 — ${scope}에서 불러온 기록 안에서만 찾았습니다.`,
    feeSort: "이적료순은 유로(€)로 표시된 금액끼리만 비교합니다. 다른 통화(£, $)와 금액을 알 수 없는 이적은 그 뒤에 최신순으로 이어집니다. 환율 변환은 하지 않습니다.",
    lastFetched: (t: string) => `마지막 데이터 조회: ${t} (가장 오래 전에 조회한 팀 기준)`,
    teamsFetched: (t: string) => `참가 팀 목록 조회: ${t}`,
    teamsErrorTitle: "참가 팀 목록을 불러오지 못했습니다.",
    teamsErrorBody: (what: string) => `${what} 참가 팀 목록 조회에 실패해 이적 기록을 표시하지 않습니다. 잠시 후 다시 시도해 주세요.`,
    teamUnknownTitle: "선택한 팀을 확인할 수 없습니다.",
    teamUnknownBody: (what: string) => `${what} 참가 팀 목록 일부를 불러오지 못해, 선택한 팀이 참가 팀인지 확인할 수 없습니다.`,
    listPartialTitle: (names: string) => `참가 팀 목록을 불러오지 못한 리그: ${names}`,
    listPartialBody: "아래 목록에는 이 리그 참가 팀의 기록이 없어 전체가 아닙니다. 그래서 건수를 표시하지 않습니다.",
    dropped: (n: number) => `날짜가 없거나 이전 팀과 새 팀이 같은 기록 ${n}건은 제외했습니다.`,
    date: "이적일", player: "선수", move: "이동", type: "유형·이적료",
    upcoming: "예정",
    merged: (n: number) => `같은 이적으로 보이는 공급자 기록 ${n}건을 묶어 표시`,
    noType: "유형 없음",
    noFee: "금액 미표기",
    noName: "이름 정보 없음",
    noTeam: "팀 정보 없음",
    prev: "이전", next: "다음", pagination: "페이지",
    page: (a: number, b: number) => `${a} / ${b} 페이지`,
    pageNoTotal: (a: number) => `${a} 페이지`,
    teamLink: (n: string) => `${n} 팀 페이지`,
    loading: "이적 기록을 불러오는 중…",
  },
  en: {
    count: (n: number) => `${n.toLocaleString("en-GB")} transfers`,
    partialTitle: (failed: number, total: number) => `Records for ${failed} of ${total} teams could not be loaded.`,
    partialBody: "The list below only covers the teams that loaded, so it is not complete and no total is shown.",
    failedTeams: "Teams not loaded",
    errorTitle: "Transfer records could not be loaded.",
    errorBody: (n: number) => `The data provider did not answer for any of the ${n} teams in this selection. Try again in a moment.`,
    retry: "Try again",
    unavailableTitle: "Transfer records are not available right now.",
    unavailableBody: "No transfer data provider is connected.",
    emptyTitle: "No transfers match these filters.",
    emptyBody: "Try a longer period, or clear the type or search.",
    clearSearch: "Clear search",
    longerPeriod: "Show the last 2 years",
    searchScope: (q: string, scope: string) => `Results for “${q}” — searched only within the records loaded for ${scope}.`,
    feeSort: "Fee order compares euro (€) amounts only. Other currencies (£, $) and transfers without a readable amount follow, newest first. No currency conversion is applied.",
    lastFetched: (t: string) => `Data last fetched: ${t} (oldest team in this view)`,
    teamsFetched: (t: string) => `Team list fetched: ${t}`,
    teamsErrorTitle: "The team list could not be loaded.",
    teamsErrorBody: (what: string) => `The team list for ${what} could not be loaded, so no transfer records are shown. Try again in a moment.`,
    teamUnknownTitle: "The selected team cannot be checked.",
    teamUnknownBody: (what: string) => `Part of the ${what} team lists could not be loaded, so it is not known whether the selected team takes part.`,
    listPartialTitle: (names: string) => `Team lists not loaded: ${names}`,
    listPartialBody: "The list below has no records for teams of these leagues, so it is not complete and no total is shown.",
    dropped: (n: number) => `${n} records without a date, or with the same club as both teams, were left out.`,
    date: "Date", player: "Player", move: "Move", type: "Type / fee",
    upcoming: "Scheduled",
    merged: (n: number) => `${n} provider records that look like one move, grouped for display`,
    noType: "no type",
    noFee: "No fee given",
    noName: "Name not available",
    noTeam: "Team not available",
    prev: "Previous", next: "Next", pagination: "Pages",
    page: (a: number, b: number) => `Page ${a} of ${b}`,
    pageNoTotal: (a: number) => `Page ${a}`,
    teamLink: (n: string) => `${n} team page`,
    loading: "Loading transfer records…",
  },
};

/** "2026-27 시즌 프리미어리그 참가 팀 20개" — the season and the current-season teams the records are linked to. */
export function scopeLabel(p: TransferParams, isKo: boolean, lists: ScopeLists, selected: ScopeTeam | null): string {
  const season = seasonLabel(lists.season);
  const lname = (l: string) => { const x = LEAGUE_BY_SLUG[l as keyof typeof LEAGUE_BY_SLUG]; return isKo ? x.nameKo : x.name; };
  if (selected) return isKo ? `${season} 시즌 ${lname(selected.league)} 참가 팀 ${teamName(selected, true)}` : `${teamName(selected, false)}, ${season} ${lname(selected.league)}`;
  const n = lists.ok.reduce((k, l) => k + l.teams.length, 0);
  if (p.league === "all") {
    const which = lists.failed.length ? (isKo ? `${lists.ok.length}개 리그` : `${lists.ok.length} leagues`) : (isKo ? "5개 리그" : "5 leagues");
    return isKo ? `${season} 시즌 ${which} 참가 팀 ${n}개` : `${n} ${season} teams in ${which}`;
  }
  return isKo ? `${season} 시즌 ${lname(p.league)} 참가 팀 ${n}개` : `${n} teams in the ${season} ${lname(p.league)}`;
}
/** The same label while the team lists load: season and league(s), no team count. */
export function scopeLabelPending(p: TransferParams, isKo: boolean, season: number): string {
  const s = seasonLabel(season);
  if (p.league === "all") return isKo ? `${s} 시즌 5개 리그 참가 팀` : `${s} teams in 5 leagues`;
  const x = LEAGUE_BY_SLUG[p.league as keyof typeof LEAGUE_BY_SLUG];
  return isKo ? `${s} 시즌 ${x.nameKo} 참가 팀` : `${s} ${x.name} teams`;
}

// ─── pieces ───────────────────────────────────────────────────────────────────

function TeamCell({ team, loc, align = "start" }: { team: TransferTeam | null; loc: Locale; align?: "start" | "end" }) {
  const isKo = loc === "ko";
  const box = `flex min-w-0 items-center gap-2 ${align === "end" ? "flex-row-reverse text-right" : ""}`;
  if (!team) return <span className={`${box} text-gray-400`}>{T[loc].noTeam}</span>;
  const name = teamName(team, isKo);
  const reg = registryById(team.id);
  const body = (
    <>
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white ring-1 ring-gray-200/80">
        <TeamLogo src={team.logo} name={name} size={22} />
      </span>
      <span className="min-w-0 leading-tight break-keep line-clamp-2">{name}</span>
    </>
  );
  // Only clubs with a KickVista team page are links.
  return reg
    ? <a href={`/${loc}/team/${reg.slug}`} aria-label={T[loc].teamLink(name)} className={`tap ${box} font-semibold text-gray-800 no-underline hover:text-emerald-700`} data-transfer-team-link={reg.slug}>{body}</a>
    : <span className={`${box} text-gray-600`}>{body}</span>;
}

function KindBadge({ t, loc }: { t: TransferItem; loc: Locale }) {
  const k = KIND[t.kind];
  return <span className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${k.cls}`} data-transfer-kind={t.kind}>{loc === "ko" ? k.ko : k.en}</span>;
}

function Row({ t, loc, today }: { t: TransferItem; loc: Locale; today: string }) {
  const isKo = loc === "ko";
  const fee = feeText(t, isKo);
  // Grouped provider records: every original date is shown (none is presented as "the" transfer date),
  // with a note that the grouping is for display and the original records on demand.
  const recs = t.records;
  const dates = recs ? [...new Set(recs.map((r) => r.date))] : [t.date];
  const date = (
    <span className={`tabular-nums ${recs ? "whitespace-normal" : "whitespace-nowrap"}`} data-transfer-date={t.date}>
      {dates.map((d) => formatPlainDate(d, isKo)).join(" / ")}
      {dates.some((d) => d > today) && <span className="ml-1 rounded bg-gray-100 px-1 text-[10px] font-semibold text-gray-500">{T[loc].upcoming}</span>}
      {recs && (
        <details className="mt-0.5 text-[10px] font-normal leading-tight text-gray-400" data-transfer-merged={recs.length}>
          <summary className="cursor-pointer">{T[loc].merged(recs.length)}</summary>
          <ul className="mt-0.5">
            {recs.map((r, i) => <li key={i}>{formatPlainDate(r.date, isKo)} · {r.rawType ?? T[loc].noType}</li>)}
          </ul>
        </details>
      )}
    </span>
  );
  const name = t.playerName ?? <span className="font-normal text-gray-400">{T[loc].noName}</span>;
  return (
    <li className="card flex flex-col gap-3 p-4 transition-colors hover:border-gray-300" data-transfer-row={t.key}>
      <div className="flex items-start gap-3">
        <PlayerPhoto id={t.playerId} size={44} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-bold text-gray-900" data-transfer-player="">{name}</p>
          <div className="mt-0.5 text-xs text-gray-500">{date}</div>
        </div>
        <KindBadge t={t} loc={loc} />
      </div>

      {/* from → to */}
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 rounded-xl bg-gray-50 px-3 py-2.5 text-[13px]">
        <TeamCell team={t.from} loc={loc} />
        <span aria-hidden="true" className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-600 text-white">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
        </span>
        <TeamCell team={t.to} loc={loc} align="end" />
      </div>

      {(t.kind === "fee" || t.kind === "other" || t.kind === "transfer") && (
        <div className="flex items-baseline justify-between gap-3 border-t border-gray-100 pt-2.5">
          <span className="text-xs text-gray-500">{isKo ? "이적료" : "Fee"}</span>
          {t.kind === "fee" && t.fee
            ? <span className="font-score text-xl font-bold leading-none text-gray-900 tabular-nums" data-transfer-fee="">{fee.main}</span>
            : <span className="text-right text-xs text-gray-600">{t.kind === "transfer" ? T[loc].noFee : fee.main}{fee.note && <span className="block text-[11px] text-gray-400">{fee.note}</span>}</span>}
        </div>
      )}
    </li>
  );
}

function Box({ state, title, body, children }: { state: string; title: string; body?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div role={state === "error" || state === "unavailable" || state === "teams-error" ? "alert" : "status"} data-transfers-state={state} className="card flex flex-col items-center gap-2 px-6 py-10 text-center">
      <p className="text-sm font-bold text-gray-800">{title}</p>
      {body && <p className="max-w-md text-[13px] leading-relaxed text-gray-500">{body}</p>}
      {children && <div className="mt-2 flex flex-wrap justify-center gap-3 text-sm font-semibold">{children}</div>}
    </div>
  );
}

export function ResultsSkeleton({ loc }: { loc: Locale }) {
  return (
    <div aria-busy="true" data-transfers-state="loading">
      <p className="sr-only">{T[loc].loading}</p>
      <p className="pb-3 text-xs text-gray-400" aria-hidden="true">{T[loc].loading}</p>
      <ul className="grid animate-pulse gap-3 motion-reduce:animate-none sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <li key={i} className="card flex flex-col gap-3 p-4">
            <span className="flex items-center gap-3"><span className="h-11 w-11 rounded-full bg-gray-100" /><span className="h-3 w-32 rounded bg-gray-100" /></span>
            <span className="h-12 rounded-xl bg-gray-50" />
          </li>
        ))}
      </ul>
    </div>
  );
}

// ─── results ──────────────────────────────────────────────────────────────────

export default async function TransferResults({ loc, p, lists: listsPromise, available }: {
  loc: Locale; p: TransferParams; lists: Promise<ScopeLists>; available: boolean;
}) {
  const isKo = loc === "ko"; const tx = T[loc];
  const href = transfersHref(loc, p);
  if (!available) return <Box state="unavailable" title={tx.unavailableTitle} body={tx.unavailableBody} />;

  // The team lists started by the page (one load shared with the team select and the scope label).
  // A team in the URL must be in them: not there → the same URL without the team, spelled differently →
  // the canonical spelling; this runs while the page streams, so it is a client-side redirect.
  const lists = await listsPromise;
  const { selected, team } = checkTeam(lists, p.team);
  if (team !== p.team) redirect(transfersHref(loc, team === null ? { ...p, team: null, page: 1 } : { ...p, team }));

  const season = seasonLabel(lists.season);
  const lname = (l: string) => { const x = LEAGUE_BY_SLUG[l as keyof typeof LEAGUE_BY_SLUG]; return isKo ? x.nameKo : x.name; };
  const retry = <a href={href} className="rounded-lg bg-emerald-600 px-4 py-2 text-white hover:bg-emerald-700">{tx.retry}</a>;
  // No team list → no records at all (not "no transfers"), and no registry fallback.
  if (!lists.ok.length) {
    const what = `${season} ${isKo ? "시즌 " : ""}${lists.failed.map(lname).join(", ")}`;
    return <Box state="teams-error" title={tx.teamsErrorTitle} body={tx.teamsErrorBody(what)}>{retry}</Box>;
  }
  // A team in the URL that could not be checked because a list failed.
  if (p.team && !selected) {
    return <Box state="teams-error" title={tx.teamUnknownTitle} body={tx.teamUnknownBody(`${season}${isKo ? " 시즌" : ""}`)}>{retry}</Box>;
  }

  const result = await loadTransferScope(selected ? [selected] : lists.ok.flatMap((l) => l.teams));
  if (result.status === "unavailable") return <Box state="unavailable" title={tx.unavailableTitle} body={tx.unavailableBody} />;
  if (result.status === "error") {
    return (
      <Box state="error" title={tx.errorTitle} body={tx.errorBody(result.teams.length)}>
        <a href={href} className="rounded-lg bg-emerald-600 px-4 py-2 text-white hover:bg-emerald-700">{tx.retry}</a>
      </Box>
    );
  }

  const today = kstToday();
  const view = applyView(result.items, p, today, koNames);
  // Partial: some teams' records or (all leagues) some leagues' team lists are missing.
  const listsPartial = lists.failed.length > 0 && !selected;
  const partial = result.status === "partial" || listsPartial;
  const last = pageCount(view.length);
  if (p.page > last) redirect(transfersHref(loc, { ...p, page: last }));
  const rows = view.slice((p.page - 1) * PAGE_SIZE, p.page * PAGE_SIZE);
  const scope = scopeLabel(p, isKo, lists, selected);
  const teamsFetchedAt = lists.ok.map((l) => l.fetchedAt).sort()[0];

  const pageHref = (n: number) => transfersHref(loc, { ...p, page: n });
  // A partial result shows only previous/next: numbered pages would imply a complete total.
  const nums = partial ? [] : Array.from({ length: last }, (_, i) => i + 1).filter((n) => n === 1 || n === last || Math.abs(n - p.page) <= 2);

  return (
    <div className="flex flex-col gap-3" data-transfers-state={partial ? "partial" : view.length ? "ok" : "empty"} data-transfers-source={result.status}>
      {listsPartial && (
        <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-900" data-transfers-list-failed={lists.failed.join(",")}>
          <p className="font-bold">{tx.listPartialTitle(lists.failed.map((l) => `${lname(l)} ${season}`).join(", "))}</p>
          <p className="mt-0.5">{tx.listPartialBody}</p>
          <a href={href} className="mt-1.5 inline-block text-xs font-bold text-amber-900 underline">{tx.retry}</a>
        </div>
      )}
      {result.status === "partial" && (
        <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-900" data-transfers-partial={`${result.failed.length}/${result.teams.length}`}>
          <p className="font-bold">{tx.partialTitle(result.failed.length, result.teams.length)}</p>
          <p className="mt-0.5">{tx.partialBody}</p>
          <p className="mt-1 text-xs text-amber-800">{tx.failedTeams}: {result.failed.map((t) => teamName(t, isKo)).join(", ")}</p>
          <a href={href} className="mt-1.5 inline-block text-xs font-bold text-amber-900 underline">{tx.retry}</a>
        </div>
      )}

      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-xs text-gray-500">
        <span data-transfers-count={partial ? "" : String(view.length)}>
          {!partial && <strong className="mr-1.5 text-sm text-gray-800">{tx.count(view.length)}</strong>}
          {scope}
        </span>
        <span className="flex flex-col items-end gap-0.5 text-right">
          {result.oldestFetchedAt && <span data-transfers-fetched="">{tx.lastFetched(kstDateTime(result.oldestFetchedAt, isKo))}</span>}
          {teamsFetchedAt && <span data-transfers-teams-fetched={teamsFetchedAt}>{tx.teamsFetched(kstDateTime(teamsFetchedAt, isKo))}</span>}
        </span>
      </div>
      {p.q && <p className="text-xs text-gray-600" data-transfers-search-scope="">{tx.searchScope(p.q, scope)}</p>}
      {p.sort === "fee" && <p className="text-xs text-gray-600" data-transfers-fee-note="">{tx.feeSort}</p>}

      {view.length === 0 ? (
        <Box state="empty" title={tx.emptyTitle} body={tx.emptyBody}>
          {p.q && <a href={transfersHref(loc, { ...p, q: "", page: 1 })} className="text-emerald-700 hover:text-emerald-800">{tx.clearSearch}</a>}
          {p.period !== "2y" && <a href={transfersHref(loc, { ...p, period: "2y", page: 1 })} className="text-emerald-700 hover:text-emerald-800">{tx.longerPeriod}</a>}
        </Box>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" data-transfers-list={`${p.page}/${last}`}>
          {rows.map((t) => <Row key={t.key} t={t} loc={loc} today={today} />)}
        </ul>
      )}

      {last > 1 && (
        <nav aria-label={tx.pagination} className="flex flex-col items-center gap-2 pt-1" data-transfers-pagination={`${p.page}/${last}`}>
          <div className="flex flex-wrap items-center justify-center gap-1">
            {p.page > 1 && <a href={pageHref(p.page - 1)} rel="prev" className="rounded-full bg-white px-3.5 py-2 text-xs font-semibold text-gray-600 ring-1 ring-gray-200 hover:text-gray-900">{tx.prev}</a>}
            {nums.map((n, i) => (
              <span key={n} className="flex items-center gap-1">
                {i > 0 && n - nums[i - 1] > 1 && <span className="px-1 text-xs text-gray-400" aria-hidden="true">…</span>}
                <a href={pageHref(n)} aria-current={n === p.page ? "page" : undefined}
                  className={`flex h-9 min-w-9 items-center justify-center rounded-full px-2.5 text-xs font-semibold ${n === p.page ? "bg-emerald-600 text-white" : "bg-white text-gray-600 ring-1 ring-gray-200 hover:text-gray-900"}`}>{n}</a>
              </span>
            ))}
            {p.page < last && <a href={pageHref(p.page + 1)} rel="next" className="rounded-full bg-white px-3.5 py-2 text-xs font-semibold text-gray-600 ring-1 ring-gray-200 hover:text-gray-900">{tx.next}</a>}
          </div>
          <p className="text-xs text-gray-400">{partial ? tx.pageNoTotal(p.page) : tx.page(p.page, last)}</p>
        </nav>
      )}

      {result.dropped > 0 && <p className="text-[11px] text-gray-400" data-transfers-dropped={result.dropped}>{tx.dropped(result.dropped)}</p>}
    </div>
  );
}

