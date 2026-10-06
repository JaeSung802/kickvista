import type { Locale } from "@/lib/i18n";
import type { MatchStatisticsSection, TeamStatisticEntry } from "@/lib/football/match-detail";

// ---------------------------------------------------------------------------
// Phase 4-D4: grouped, home/away comparison statistics UI. Consumes the
// canonical `MatchStatisticsSection` (Phase 4-D1's `providerMatch.statistics`
// — already oriented to real home/away via `orientStatistics`, or an
// equivalent reshape of the legacy mock data — see
// `legacyStatisticsToMatchStatistics` in `lib/match/helpers.ts`) directly.
// No provider/query/cache/normalizer changes; this file only decides how to
// GROUP, LOCALIZE, and DISPLAY data that was already fetched and preserved
// verbatim. Plain Server Component — no interactivity, so no "use client".
// ---------------------------------------------------------------------------

type StatGroup = "key" | "attack" | "passing" | "defense" | "discipline" | "other";

const GROUP_ORDER: StatGroup[] = ["key", "attack", "passing", "defense", "discipline", "other"];

const GROUP_TITLES: Record<StatGroup, { ko: string; en: string }> = {
  key:        { ko: "주요 통계", en: "Key stats" },
  attack:     { ko: "공격",     en: "Attack" },
  passing:    { ko: "패스",     en: "Passing" },
  defense:    { ko: "수비",     en: "Defense" },
  discipline: { ko: "규율",     en: "Discipline" },
  other:      { ko: "기타 통계", en: "Other statistics" },
};

/**
 * Allowlist-only classification, keyed by the EXACT, case-sensitive
 * `type` string. The first 18 keys are the real API-Football values from
 * the task's confirmed table. The last 6 ("Possession", "Shots", "Shots on
 * Target", "Corners", "Passes", "Pass Accuracy") are NOT guessed real-API
 * spellings — they are the exact, already-verified strings that appear
 * verbatim in `lib/football/mock-matches.ts`'s own static legacy data,
 * added as aliases so `legacyStatisticsToMatchStatistics`'s reshape (which
 * reuses that legacy `label` text as the canonical `type`) classifies to
 * the same group/label as its real-API equivalent. Never `includes()` /
 * substring matching — an unmapped `type` always falls through to "other"
 * with its original text preserved, never dropped.
 */
const STATISTIC_ALLOWLIST: Record<string, { group: StatGroup; ko: string; en: string }> = {
  "Ball Possession":  { group: "key",        ko: "볼 점유율",   en: "Ball possession" },
  "Total Shots":      { group: "key",        ko: "전체 슈팅",   en: "Total shots" },
  "Shots on Goal":    { group: "key",        ko: "유효 슈팅",   en: "Shots on target" },
  "expected_goals":   { group: "key",        ko: "기대 득점(xG)", en: "Expected goals (xG)" },
  "Shots off Goal":   { group: "attack",     ko: "빗나간 슈팅", en: "Shots off target" },
  "Blocked Shots":    { group: "attack",     ko: "막힌 슈팅",   en: "Blocked shots" },
  "Shots insidebox":  { group: "attack",     ko: "박스 안 슈팅", en: "Shots inside the box" },
  "Shots outsidebox": { group: "attack",     ko: "박스 밖 슈팅", en: "Shots outside the box" },
  "Corner Kicks":     { group: "attack",     ko: "코너킥",     en: "Corner kicks" },
  "Offsides":         { group: "attack",     ko: "오프사이드", en: "Offsides" },
  "Total passes":     { group: "passing",    ko: "전체 패스",   en: "Total passes" },
  "Passes accurate":  { group: "passing",    ko: "정확한 패스", en: "Accurate passes" },
  "Passes %":         { group: "passing",    ko: "패스 성공률", en: "Pass accuracy" },
  "Goalkeeper Saves": { group: "defense",    ko: "골키퍼 선방", en: "Goalkeeper saves" },
  "goals_prevented":  { group: "defense",    ko: "실점 방지",   en: "Goals prevented" },
  "Fouls":            { group: "discipline", ko: "파울",       en: "Fouls" },
  "Yellow Cards":     { group: "discipline", ko: "경고",       en: "Yellow cards" },
  "Red Cards":        { group: "discipline", ko: "퇴장",       en: "Red cards" },
  // --- legacy MOCK_MATCHES label aliases (verified exact strings, not guessed) ---
  "Possession":       { group: "key",        ko: "볼 점유율",   en: "Ball possession" },
  "Shots":            { group: "key",        ko: "전체 슈팅",   en: "Total shots" },
  "Shots on Target":  { group: "key",        ko: "유효 슈팅",   en: "Shots on target" },
  "Corners":          { group: "attack",     ko: "코너킥",     en: "Corner kicks" },
  "Passes":           { group: "passing",    ko: "전체 패스",   en: "Total passes" },
  "Pass Accuracy":    { group: "passing",    ko: "패스 성공률", en: "Pass accuracy" },
};

function resolveStatisticLabel(type: string, locale: Locale): { group: StatGroup; label: string } {
  const known = STATISTIC_ALLOWLIST[type];
  if (known) return { group: known.group, label: locale === "ko" ? known.ko : known.en };
  return { group: "other", label: type };
}

interface ParsedStatValue {
  /** What to render on screen — `null` means unavailable ("-"), never a
   *  fabricated "0". A real `0`, `"0"`, or `"0%"` all produce a non-null
   *  displayText ("0"/"0%"). An unparseable-but-present string (e.g. a
   *  future API value this code doesn't recognize) keeps its original text
   *  here, but is excluded from the comparison bar via `compareValue`. */
  displayText: string | null;
  /** Numeric value usable for the comparison bar, or `null` when the value
   *  is unavailable, non-finite, or not parseable as a number. */
  compareValue: number | null;
}

export function parseStatisticValue(raw: number | string | null | undefined): ParsedStatValue {
  if (raw === null || raw === undefined) return { displayText: null, compareValue: null };
  if (typeof raw === "number") {
    if (!Number.isFinite(raw)) return { displayText: null, compareValue: null };
    return { displayText: String(raw), compareValue: raw };
  }
  const trimmed = raw.trim();
  if (trimmed === "") return { displayText: null, compareValue: null };
  const isPercent = trimmed.endsWith("%");
  const numericPart = isPercent ? trimmed.slice(0, -1).trim() : trimmed;
  const parsed = Number(numericPart);
  if (numericPart === "" || !Number.isFinite(parsed)) {
    // Can't parse as a number — the original text is still shown, but it
    // never enters the comparison bar's math.
    return { displayText: trimmed, compareValue: null };
  }
  return { displayText: isPercent ? `${String(parsed)}%` : String(parsed), compareValue: parsed };
}

interface ComparisonShare {
  homeSharePct: number;
  awaySharePct: number;
  /** `false` means at least one side is unavailable — the bar renders as a
   *  flat neutral track rather than a real home/away split, and 50/50 here
   *  is a placeholder width, not a claim that the sides are actually equal. */
  comparable: boolean;
}

export function computeComparisonShare(home: number | null, away: number | null): ComparisonShare {
  const validHome = home !== null && Number.isFinite(home) && home >= 0 ? home : null;
  const validAway = away !== null && Number.isFinite(away) && away >= 0 ? away : null;
  if (validHome === null || validAway === null) {
    return { homeSharePct: 50, awaySharePct: 50, comparable: false };
  }
  const total = validHome + validAway;
  if (!Number.isFinite(total) || total <= 0) {
    return { homeSharePct: 50, awaySharePct: 50, comparable: true };
  }
  const homeSharePct = Math.min(100, Math.max(0, (validHome / total) * 100));
  const awaySharePct = Math.min(100, Math.max(0, 100 - homeSharePct));
  return { homeSharePct, awaySharePct, comparable: true };
}

interface StatisticRow {
  /** Stable identity for this specific occurrence of `type` — `${type}::N`
   *  where N is this occurrence's 0-based position among all rows of the
   *  same `type` in the combined result (home-paired occurrences first,
   *  then any away-only leftovers continuing the same count). Used
   *  directly as the React key, so it never collides even when `type`
   *  repeats. */
  key: string;
  type: string;
  group: StatGroup;
  label: string;
  home: ParsedStatValue;
  away: ParsedStatValue;
}

/**
 * Phase 4-D4.1 fix: pairs home and away entries by OCCURRENCE, not by a
 * single `.find()` per home row (which always resolved to the SAME first
 * away match for every duplicate home `type`, and silently dropped any
 * away-only `type` or extra away occurrences beyond home's count — proven
 * with `home:[Shots=10,Shots=4,Fouls=8]` / `away:[Shots=7,Fouls=11,
 * Shots=2,Saves=5]` producing two "Shots" rows that BOTH showed away=7
 * and no "Saves" row at all before this fix).
 *
 * Algorithm: bucket `away` entries by `type`, preserving each type's own
 * original relative order. Walk `home` in its original order; for the Kth
 * home occurrence of a type, pair it with the Kth away occurrence of that
 * same type (or `undefined` → unavailable, if away has fewer). Then, for
 * any type where away had MORE occurrences than home (including types that
 * exist ONLY on the away side, i.e. home occurrence count 0), append the
 * remaining away occurrences as their own rows (home side unavailable) —
 * in away's own original order — rather than dropping them. Never merges,
 * sums, or averages duplicate occurrences; never borrows a value from a
 * different `type`. A row is omitted only when BOTH sides are unavailable
 * for that specific occurrence.
 */
export function buildStatisticRows(home: TeamStatisticEntry[], away: TeamStatisticEntry[], locale: Locale): StatisticRow[] {
  const awayByType = new Map<string, TeamStatisticEntry[]>();
  for (const entry of away) {
    const list = awayByType.get(entry.type);
    if (list) list.push(entry);
    else awayByType.set(entry.type, [entry]);
  }
  // How many away occurrences of each type have been claimed by a home
  // occurrence so far — also doubles as "this home occurrence's 0-based
  // index among same-type home entries," used for the row's stable key.
  const consumed = new Map<string, number>();

  const rows: StatisticRow[] = [];

  for (const hs of home) {
    const awayList = awayByType.get(hs.type) ?? [];
    const occurrence = consumed.get(hs.type) ?? 0;
    consumed.set(hs.type, occurrence + 1);

    const homeParsed = parseStatisticValue(hs.value);
    const awayParsed = parseStatisticValue(awayList[occurrence]?.value ?? null);
    if (homeParsed.displayText === null && awayParsed.displayText === null) continue;
    const { group, label } = resolveStatisticLabel(hs.type, locale);
    rows.push({ key: `${hs.type}::${occurrence}`, type: hs.type, group, label, home: homeParsed, away: awayParsed });
  }

  // Away-only leftovers: any type absent from home entirely, or with more
  // away occurrences than home — appended in away's own original order,
  // never dropped.
  for (const [type, list] of awayByType) {
    const used = consumed.get(type) ?? 0;
    for (let occurrence = used; occurrence < list.length; occurrence++) {
      const homeParsed = parseStatisticValue(null);
      const awayParsed = parseStatisticValue(list[occurrence].value);
      if (homeParsed.displayText === null && awayParsed.displayText === null) continue;
      const { group, label } = resolveStatisticLabel(type, locale);
      rows.push({ key: `${type}::${occurrence}`, type, group, label, home: homeParsed, away: awayParsed });
    }
  }

  return rows;
}

export function groupStatisticRows(rows: StatisticRow[]): Record<StatGroup, StatisticRow[]> {
  const grouped: Record<StatGroup, StatisticRow[]> = { key: [], attack: [], passing: [], defense: [], discipline: [], other: [] };
  for (const row of rows) grouped[row.group].push(row);
  return grouped;
}

const UI_TEXT = {
  ko: {
    preMatch: "경기 시작 후 통계가 표시됩니다.",
    unavailable: "경기 통계 정보가 제공되지 않았습니다.",
    notAvailable: "정보 없음",
  },
  en: {
    preMatch: "Match statistics will appear after kick-off.",
    unavailable: "Match statistics are unavailable.",
    notAvailable: "not available",
  },
};

/** Single accessible summary per row — a real team name (not a bare "home"/
 *  "away" word), the stat label, and both values exactly once, so a screen
 *  reader never separately re-reads the same numbers from the (aria-hidden)
 *  visible row content or the (aria-hidden) comparison bar. */
function buildStatRowAriaLabel(row: StatisticRow, homeTeamName: string, awayTeamName: string, locale: Locale): string {
  const text = UI_TEXT[locale === "ko" ? "ko" : "en"];
  const homeText = row.home.displayText ?? text.notAvailable;
  const awayText = row.away.displayText ?? text.notAvailable;
  return `${row.label}, ${homeTeamName} ${homeText}, ${awayTeamName} ${awayText}`;
}

function ComparisonBar({ share }: { share: ComparisonShare }) {
  if (!share.comparable) {
    return <div aria-hidden style={{ height: 6, backgroundColor: "#e5e7eb", borderRadius: 999 }} />;
  }
  return (
    <div aria-hidden style={{ height: 6, backgroundColor: "#f3f4f6", borderRadius: 999, overflow: "hidden", display: "flex", maxWidth: "100%" }}>
      <div style={{ height: "100%", width: `${share.homeSharePct}%`, backgroundColor: "#059669", borderRadius: "999px 0 0 999px" }} />
      <div style={{ height: "100%", width: `${share.awaySharePct}%`, backgroundColor: "#2563eb", borderRadius: "0 999px 999px 0" }} />
    </div>
  );
}

function StatisticRowView({ row, homeTeamName, awayTeamName, locale }: { row: StatisticRow; homeTeamName: string; awayTeamName: string; locale: Locale }) {
  const share = computeComparisonShare(row.home.compareValue, row.away.compareValue);
  const ariaLabel = buildStatRowAriaLabel(row, homeTeamName, awayTeamName, locale);
  return (
    <li role="listitem" aria-label={ariaLabel} style={{ padding: "10px 16px", borderTop: "1px solid #f3f4f6" }}>
      <div aria-hidden style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
        <span style={{ color: "#111827", fontSize: 13, fontWeight: 700, whiteSpace: "nowrap", flexShrink: 0, minWidth: 28 }}>
          {row.home.displayText ?? "-"}
        </span>
        <span style={{ color: "#6b7280", fontSize: 12, textAlign: "center", flex: 1, minWidth: 0, overflowWrap: "break-word" }}>
          {row.label}
        </span>
        <span style={{ color: "#111827", fontSize: 13, fontWeight: 700, whiteSpace: "nowrap", flexShrink: 0, minWidth: 28, textAlign: "right" }}>
          {row.away.displayText ?? "-"}
        </span>
      </div>
      <ComparisonBar share={share} />
    </li>
  );
}

function StatGroupSection({ group, rows, homeTeamName, awayTeamName, locale }: { group: StatGroup; rows: StatisticRow[]; homeTeamName: string; awayTeamName: string; locale: Locale }) {
  if (rows.length === 0) return null;
  const title = GROUP_TITLES[group][locale === "ko" ? "ko" : "en"];
  return (
    <section style={{ marginBottom: 4 }}>
      <h4 style={{ color: "#9ca3af", fontSize: 11, fontWeight: 800, textTransform: "uppercase", letterSpacing: 0.4, margin: 0, padding: "12px 16px 0" }}>
        {title}
      </h4>
      <ul role="list" style={{ listStyle: "none", margin: 0, padding: 0 }}>
        {rows.map((row) => (
          <StatisticRowView key={row.key} row={row} homeTeamName={homeTeamName} awayTeamName={awayTeamName} locale={locale} />
        ))}
      </ul>
    </section>
  );
}

interface KeyStatRow {
  label: string;
  labelKo: string;
  home: string | number | null;
  away: string | number | null;
  winner: "home" | "away" | "draw";
}

interface MatchStatisticsProps {
  /** Canonical section — real `providerMatch.statistics` (already oriented
   *  to home/away via Phase 4-D1's `orientStatistics`) or the legacy mock's
   *  reshape (`legacyStatisticsToMatchStatistics`). `.home`/`.away` are
   *  trusted as-is; this component never re-derives home/away by comparing
   *  team ids again. */
  statistics: MatchStatisticsSection;
  /** Decides the empty-state wording when there's nothing to show — distinct
   *  from `statistics.status` for the same reason Phase 4-D3's ticker needed
   *  it: a pre-match fixture's statistics are deliberately never fetched at
   *  all, which would otherwise be indistinguishable from a genuinely
   *  failed/empty in-progress fetch. */
  isPreMatch: boolean;
  isFinished: boolean;
  locale: Locale;
  homeTeamName: string;
  awayTeamName: string;
  statisticsTitle: string;
  /** AI-recap "Decisive Stats" highlight — sourced from `generateRecap`
   *  (Phase 4-C/4-D3, unchanged) and rendered exactly as before; this phase
   *  only rebuilds the plain statistics list above it. */
  keyStats: KeyStatRow[] | null;
}

export default function MatchStatistics({
  statistics,
  isPreMatch,
  isFinished,
  locale,
  homeTeamName,
  awayTeamName,
  statisticsTitle,
  keyStats,
}: MatchStatisticsProps) {
  const isKo = locale === "ko";
  const text = UI_TEXT[isKo ? "ko" : "en"];
  const hasData = statistics.status === "available" && statistics.home !== null && statistics.away !== null;
  const rows = hasData ? buildStatisticRows(statistics.home!.statistics, statistics.away!.statistics, locale) : [];
  const grouped = groupStatisticRows(rows);

  return (
    <>
      <section>
        <h3 style={{ color: "#111827", fontSize: 16, fontWeight: 700, margin: "0 0 16px" }}>
          {statisticsTitle}
        </h3>
        <div style={{ backgroundColor: "#ffffff", border: "1px solid #e5e7eb", borderRadius: 12, overflow: "hidden" }}>
          {rows.length === 0 ? (
            <p style={{ color: "#9ca3af", fontSize: 13, padding: "24px 20px", margin: 0, textAlign: "center" }}>
              {isPreMatch ? text.preMatch : text.unavailable}
            </p>
          ) : (
            <>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "10px 16px", backgroundColor: "#f9fafb", borderBottom: "1px solid #f3f4f6" }}>
                <span style={{ color: "#111827", fontSize: 13, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0, maxWidth: "46%" }}>
                  {homeTeamName}
                </span>
                <span style={{ color: "#111827", fontSize: 13, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0, maxWidth: "46%", textAlign: "right" }}>
                  {awayTeamName}
                </span>
              </div>
              {GROUP_ORDER.map((group) => (
                <StatGroupSection key={group} group={group} rows={grouped[group]} homeTeamName={homeTeamName} awayTeamName={awayTeamName} locale={locale} />
              ))}
            </>
          )}
        </div>
      </section>

      {/* Key Stats Comparison (from AI recap) — finished matches only.
          Unchanged from the pre-4-D4 implementation: sourced from
          `generateRecap`'s `keyStats` (Possession/Shots/Shots on Target/
          Corners/Pass Accuracy only, all "more is better" metrics), so the
          winner-color highlight here was already semantically safe before
          this phase and is left exactly as-is. */}
      {isFinished && keyStats !== null && keyStats.length > 0 && (
        <section>
          <div className="bg-white border border-gray-200 rounded-2xl p-5">
            <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-4">
              {isKo ? "승부를 가른 통계" : "Decisive Stats"}
            </p>
            <div className="flex flex-col gap-4">
              {keyStats.map((stat) => {
                const hv = (typeof stat.home === "string" ? parseFloat(stat.home) : stat.home) ?? 0;
                const av = (typeof stat.away === "string" ? parseFloat(stat.away) : stat.away) ?? 0;
                const total = hv + av || 1;
                const homePct = Math.round((hv / total) * 100);
                return (
                  <div key={stat.label}>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-sm font-bold" style={{ color: stat.winner === "home" ? "#059669" : "#374151" }}>{stat.home ?? "-"}</span>
                      <span className="text-xs text-gray-500 font-medium">{isKo ? stat.labelKo : stat.label}</span>
                      <span className="text-sm font-bold" style={{ color: stat.winner === "away" ? "#2563eb" : "#374151" }}>{stat.away ?? "-"}</span>
                    </div>
                    <div className="h-2 bg-gray-100 rounded-full overflow-hidden flex">
                      <div style={{ width: `${homePct}%`, background: stat.winner === "home" ? "linear-gradient(90deg,#059669,#059669)" : "linear-gradient(90deg,#d1d5db,#9ca3af)", borderRadius: "999px 0 0 999px" }} />
                      <div style={{ width: `${100 - homePct}%`, background: stat.winner === "away" ? "linear-gradient(90deg,#60a5fa,#2563eb)" : "linear-gradient(90deg,#d1d5db,#9ca3af)", borderRadius: "0 999px 999px 0" }} />
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center justify-between mt-4 pt-3 border-t border-gray-100">
              <span className="flex items-center gap-1.5 text-xs text-gray-500">
                <span className="inline-block w-3 h-2 rounded-full bg-emerald-500" />
                {homeTeamName}
              </span>
              <span className="flex items-center gap-1.5 text-xs text-gray-500">
                {awayTeamName}
                <span className="inline-block w-3 h-2 rounded-full bg-blue-500" />
              </span>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
