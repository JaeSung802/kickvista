import Link from "next/link";
import type { CSSProperties } from "react";
import type { Locale } from "@/lib/i18n";
import type { MatchEventItem } from "@/lib/football/match-detail";
import { isValidPlayerLinkId } from "@/lib/football/match-detail";

// ---------------------------------------------------------------------------
// Phase 4-D3: event timeline. Consumes the canonical `MatchEventItem[]`
// (Phase 4-D1's `providerMatch.events.items`, or an equivalent reshape of
// the legacy mock data — see `legacyEventsToMatchEvents` in
// `lib/match/helpers.ts`) directly. No provider/query/cache/normalizer
// changes; this file only decides how to DISPLAY data that was already
// fetched and classified.
// ---------------------------------------------------------------------------

/**
 * Finer event categorization than the canonical `type` field alone can
 * express. `normaliseEvent` (Phase 4-D1, shared with the AI recap and left
 * untouched here) already collapses "Card" events into just "yellow-card"
 * or "red-card" by checking whether the raw `detail` contains "red" — so a
 * "Second Yellow card" (detail contains "yellow", not "red") lands in
 * "yellow-card" at that coarse layer. This function re-examines the
 * canonical `detail` string (preserved verbatim on `MatchEventItem`,
 * untouched by the coarse collapse) to recover that distinction, and to
 * split the "goal" family into normal/penalty/own-goal/missed-penalty —
 * all from the SAME already-fetched fields, never a new API call.
 */
export type TickerEventCategory =
  | "goal"
  | "penalty-goal"
  | "own-goal"
  | "penalty-missed"
  | "yellow-card"
  | "second-yellow"
  | "red-card"
  | "substitution"
  | "var"
  | "other";

export function classifyMatchEvent(event: Pick<MatchEventItem, "type" | "detail">): TickerEventCategory {
  const detail = (event.detail ?? "").toLowerCase();

  if (event.type === "goal") {
    if (detail.includes("own")) return "own-goal";
    if (detail.includes("missed")) return "penalty-missed";
    if (detail.includes("penalty")) return "penalty-goal";
    return "goal";
  }
  if (event.type === "yellow-card" || event.type === "red-card") {
    if (detail.includes("second yellow")) return "second-yellow";
    return event.type === "red-card" ? "red-card" : "yellow-card";
  }
  if (event.type === "substitution") return "substitution";
  if (event.type === "var") return "var";
  return "other";
}

export type TickerSide = "home" | "away" | "neutral";

/** Never guesses: an event whose `teamId` matches neither the fixture's
 *  real home nor away id (e.g. the canonical normalizer's `0` fallback when
 *  the API omitted a team object) is "neutral" — displayed centered, never
 *  forced onto either side. */
export function resolveTickerSide(teamId: number, homeTeamId: number, awayTeamId: number): TickerSide {
  if (teamId === homeTeamId) return "home";
  if (teamId === awayTeamId) return "away";
  return "neutral";
}

/**
 * `minute`/`extraMinute` sort, ascending, with a stable tie-break on the
 * original array index — spelled out explicitly (rather than relying on
 * `Array.prototype.sort`'s stability alone) so the tie-break is visible and
 * independently testable. Never fabricates a time for a missing value:
 * `minute` is always a real number on the canonical type (the fetch layer's
 * own `?? 0` fallback, unchanged here), so there is nothing to invent.
 */
export function sortTickerEvents(events: MatchEventItem[]): MatchEventItem[] {
  return events
    .map((event, index) => ({ event, index }))
    .sort((a, b) => {
      if (a.event.minute !== b.event.minute) return a.event.minute - b.event.minute;
      const aExtra = a.event.extraMinute ?? 0;
      const bExtra = b.event.extraMinute ?? 0;
      if (aExtra !== bExtra) return aExtra - bExtra;
      return a.index - b.index;
    })
    .map(({ event }) => event);
}

/** `10′`, `45+2′`, `90+6′` — the extra-time suffix only appears when
 *  `extraMinute` is an actual positive number, never a synthesized `+0`. */
export function formatEventMinute(minute: number, extraMinute: number | null): string {
  const base = Math.max(0, Math.trunc(minute));
  const extra = typeof extraMinute === "number" && Number.isFinite(extraMinute) && extraMinute > 0
    ? Math.trunc(extraMinute)
    : null;
  return extra !== null ? `${base}+${extra}′` : `${base}′`;
}

const CATEGORY_LABELS: Record<TickerEventCategory, { ko: string; en: string }> = {
  goal:              { ko: "득점",           en: "Goal" },
  "penalty-goal":    { ko: "페널티 득점",     en: "Penalty" },
  "own-goal":        { ko: "자책골",         en: "Own goal" },
  "penalty-missed":  { ko: "페널티 실축",     en: "Penalty missed" },
  "yellow-card":     { ko: "경고",           en: "Yellow card" },
  "second-yellow":   { ko: "경고 누적 퇴장",  en: "Second yellow" },
  "red-card":        { ko: "퇴장",           en: "Red card" },
  substitution:      { ko: "교체",           en: "Substitution" },
  var:               { ko: "VAR",           en: "VAR" },
  other:             { ko: "경기 이벤트",     en: "Match event" },
};

const UI_TEXT = {
  ko: {
    assist: "도움",
    subIn: "들어온 선수",
    subOut: "나간 선수",
    neutralTeam: "중립",
    preMatch: "경기 시작 후 주요 이벤트가 표시됩니다.",
    unavailable: "이벤트 정보가 제공되지 않았습니다.",
  },
  en: {
    assist: "Assist",
    subIn: "On",
    subOut: "Off",
    neutralTeam: "Neutral",
    preMatch: "Match events will appear after kick-off.",
    unavailable: "Event information is unavailable.",
  },
};

/** Card categories get a colored pill (text + background, never color
 *  alone); every other category gets a plain colored text label. */
function categoryAccentColor(category: TickerEventCategory): string {
  switch (category) {
    case "yellow-card":
      return "#92400e";
    case "second-yellow":
    case "red-card":
    case "own-goal":
    case "penalty-missed":
      return "#b91c1c";
    case "var":
      return "#6b7280";
    case "goal":
    case "penalty-goal":
      return "#059669";
    default:
      return "#6b7280";
  }
}

function categoryPillBackground(category: TickerEventCategory): string | null {
  switch (category) {
    case "yellow-card":
      return "#fef3c7";
    case "second-yellow":
    case "red-card":
      return "#fee2e2";
    default:
      return null;
  }
}

const EVENT_ICONS: Record<TickerEventCategory, string> = {
  goal: "⚽",
  "penalty-goal": "⚽",
  "own-goal": "⚽",
  "penalty-missed": "❌",
  "yellow-card": "🟨",
  "second-yellow": "🟨",
  "red-card": "🟥",
  substitution: "🔄",
  var: "📺",
  other: "•",
};

/**
 * Phase 4-D3.1: allowlist-only display-layer localization for the free-text
 * VAR `detail`/`comments` string. The canonical `MatchEventItem.detail`
 * value itself is never touched anywhere — this only decides what STRING
 * `EventBody`/`buildEventAriaLabel` render, and only for an exact,
 * previously-confirmed original value (K League 1 fixture 1507069's real
 * "Goal confirmed", found via manual QA). No substring/`includes()`
 * matching and no case-folding: an exact, case-sensitive match only. Any
 * other value — an unconfirmed VAR phrase, or text already in Korean — is
 * returned completely unchanged, since a wrong guess is worse than showing
 * the raw original text. EN always returns the original untouched.
 */
const VAR_DETAIL_TRANSLATIONS: Record<string, string> = {
  "Goal confirmed": "득점 인정",
};

export function localizeEventDetail(note: string, locale: Locale): string {
  if (locale !== "ko") return note;
  return VAR_DETAIL_TRANSLATIONS[note] ?? note;
}

/**
 * Builds the single accessible summary read for one event, so a screen
 * reader announces time + team + category + player(s) exactly once (Phase
 * 4-D3 §11) — every visible sub-element inside the row is `aria-hidden`
 * except the player-name link(s), which keep their own name from their own
 * text content (see `PlayerNameLink`). Uses the event's real `teamName`
 * (already on the canonical type) rather than a bare "home"/"away" word, so
 * side is conveyed by more than left/right position or color.
 */
function buildEventAriaLabel(
  event: MatchEventItem,
  category: TickerEventCategory,
  side: TickerSide,
  locale: Locale,
): string {
  const isKo = locale === "ko";
  const text = UI_TEXT[isKo ? "ko" : "en"];
  const timeText = formatEventMinute(event.minute, event.extraMinute);
  const categoryLabel = CATEGORY_LABELS[category][isKo ? "ko" : "en"];
  const teamPart = side !== "neutral" && event.teamName ? event.teamName : text.neutralTeam;

  if (category === "substitution") {
    const inName = event.assistName ?? "";
    const outName = event.playerName;
    return isKo
      ? `${timeText}, ${teamPart}, ${categoryLabel}, ${text.subIn} ${inName}, ${text.subOut} ${outName}`
      : `${timeText}, ${teamPart}, ${categoryLabel}, ${text.subIn} ${inName}, ${text.subOut} ${outName}`;
  }

  const assistPart = (category === "goal" || category === "penalty-goal") && event.assistName
    ? (isKo ? `, ${text.assist} ${event.assistName}` : `, ${text.assist} by ${event.assistName}`)
    : "";
  const varNote = event.detail || event.comments;
  const varPart = category === "var" && varNote ? `, ${localizeEventDetail(varNote, locale)}` : "";

  return `${timeText}, ${teamPart}, ${categoryLabel}, ${event.playerName}${assistPart}${varPart}`;
}

/**
 * `playerId`/`assistId` link exactly like `LineupPlayerMarker` does: a real
 * positive integer id only, no `?team=` (a past fixture's roster can't be
 * assumed to be a player's CURRENT team), never a synthesized id, never a
 * re-parsed name string. Text content IS the accessible name — no separate
 * `aria-label` needed since nothing is truncated here.
 */
function PlayerNameLink({ playerId, name, locale, weight = 700 }: { playerId: number | null; name: string; locale: Locale; weight?: number }) {
  if (!isValidPlayerLinkId(playerId)) {
    return <span style={{ fontWeight: weight, color: "#111827" }}>{name}</span>;
  }
  return (
    <Link
      href={`/${locale}/player/${playerId}`}
      style={{ fontWeight: weight, color: "#111827", textDecoration: "none" }}
      className="hover:underline focus-visible:outline-2 focus-visible:outline-emerald-600 focus-visible:outline-offset-2 rounded"
    >
      {name}
    </Link>
  );
}

function CategoryLabel({ category, locale }: { category: TickerEventCategory; locale: Locale }) {
  const text = CATEGORY_LABELS[category][locale === "ko" ? "ko" : "en"];
  const pillBg = categoryPillBackground(category);
  const color = categoryAccentColor(category);
  if (pillBg) {
    return (
      <span aria-hidden style={{ fontSize: 10, fontWeight: 800, color, backgroundColor: pillBg, borderRadius: 5, padding: "1px 6px", display: "inline-block" }}>
        {text}
      </span>
    );
  }
  return (
    <span aria-hidden style={{ fontSize: 10, fontWeight: 800, color, textTransform: "uppercase", letterSpacing: 0.3 }}>
      {text}
    </span>
  );
}

function EventBody({ event, category, locale }: { event: MatchEventItem; category: TickerEventCategory; locale: Locale }) {
  const isKo = locale === "ko";
  const text = UI_TEXT[isKo ? "ko" : "en"];

  if (category === "substitution") {
    return (
      <div aria-hidden style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 4, minWidth: 0 }}>
          <span style={{ color: "#059669", fontSize: 12, flexShrink: 0 }}>↑</span>
          <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0, fontSize: 13 }}>
            <PlayerNameLink playerId={event.assistId} name={event.assistName ?? "-"} locale={locale} />
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 4, minWidth: 0 }}>
          <span style={{ color: "#9ca3af", fontSize: 12, flexShrink: 0 }}>↓</span>
          <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0, fontSize: 12, color: "#6b7280" }}>
            <PlayerNameLink playerId={event.playerId} name={event.playerName} locale={locale} weight={500} />
          </div>
        </div>
        <CategoryLabel category={category} locale={locale} />
      </div>
    );
  }

  if (category === "var") {
    const note = event.detail || event.comments;
    const displayNote = note ? localizeEventDetail(note, locale) : null;
    return (
      <div aria-hidden style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
        <CategoryLabel category={category} locale={locale} />
        {displayNote && (
          <div style={{ fontSize: 11.5, color: "#374151", overflow: "hidden", textOverflow: "ellipsis", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" as const }}>
            {displayNote}
          </div>
        )}
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
      <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0, fontSize: 13 }}>
        <PlayerNameLink playerId={event.playerId} name={event.playerName} locale={locale} />
      </div>
      <div aria-hidden>
        <CategoryLabel category={category} locale={locale} />
      </div>
      {(category === "goal" || category === "penalty-goal") && event.assistName && (
        <div aria-hidden style={{ fontSize: 11, color: "#9ca3af", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 }}>
          {text.assist}: <PlayerNameLink playerId={event.assistId} name={event.assistName} locale={locale} weight={500} />
        </div>
      )}
    </div>
  );
}

const HOME_ACCENT = "#059669"; // same KickVista home (emerald) family as Phase 4-D2.4's home badge — defined independently here, jersey/rating files untouched
const AWAY_ACCENT = "#2563eb"; // same KickVista away (blue) family as Phase 4-D2.4's away badge — defined independently here

function EventRow({ event, index, homeTeamId, awayTeamId, locale }: { event: MatchEventItem; index: number; homeTeamId: number; awayTeamId: number; locale: Locale }) {
  const category = classifyMatchEvent(event);
  const side = resolveTickerSide(event.teamId, homeTeamId, awayTeamId);
  const ariaLabel = buildEventAriaLabel(event, category, side, locale);
  const timeText = formatEventMinute(event.minute, event.extraMinute);
  const accent = side === "home" ? HOME_ACCENT : side === "away" ? AWAY_ACCENT : "#9ca3af";

  const centerCell = (
    <div style={{ position: "relative", display: "flex", justifyContent: "center", alignItems: "center", minHeight: 44 }}>
      <span
        aria-hidden
        style={{
          position: "relative", zIndex: 1, fontSize: 11, fontWeight: 800, color: "#374151",
          backgroundColor: "#ffffff", border: "1px solid #e5e7eb", borderRadius: 999,
          padding: "3px 8px", whiteSpace: "nowrap",
        }}
      >
        {timeText}
      </span>
    </div>
  );

  const cardStyle = (justify: "flex-end" | "flex-start"): CSSProperties => ({
    display: "flex",
    justifyContent: justify,
    minWidth: 0,
  });

  const cardInner = (
    <div
      style={{
        display: "flex", alignItems: "center", gap: 8, minWidth: 0, maxWidth: "100%",
        backgroundColor: "#ffffff", border: "1px solid #e5e7eb",
        borderRight: side === "home" ? `3px solid ${accent}` : undefined,
        borderLeft: side === "away" ? `3px solid ${accent}` : undefined,
        borderRadius: 10, padding: "8px 10px",
      }}
    >
      {side === "away" && <span aria-hidden style={{ fontSize: 16, flexShrink: 0 }}>{EVENT_ICONS[category]}</span>}
      <div style={{ minWidth: 0, flex: 1 }}>
        <EventBody event={event} category={category} locale={locale} />
      </div>
      {side === "home" && <span aria-hidden style={{ fontSize: 16, flexShrink: 0 }}>{EVENT_ICONS[category]}</span>}
    </div>
  );

  if (side === "neutral") {
    return (
      <li role="listitem" aria-label={ariaLabel} style={{ padding: "6px 4px" }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
          {centerCell}
          <div style={{ maxWidth: "80%" }}>{cardInner}</div>
        </div>
      </li>
    );
  }

  return (
    <li
      key={index}
      role="listitem"
      aria-label={ariaLabel}
      style={{ display: "grid", gridTemplateColumns: "1fr 64px 1fr", alignItems: "center", padding: "4px 0" }}
    >
      <div style={side === "home" ? cardStyle("flex-end") : { minWidth: 0 }}>
        {side === "home" ? cardInner : null}
      </div>
      {centerCell}
      <div style={side === "away" ? cardStyle("flex-start") : { minWidth: 0 }}>
        {side === "away" ? cardInner : null}
      </div>
    </li>
  );
}

interface MatchTickerProps {
  events: MatchEventItem[];
  homeTeamId: number;
  awayTeamId: number;
  /** Whether the fixture hasn't kicked off yet — decides which of the two
   *  empty-state messages to show (Phase 4-D3 §10); distinct from the
   *  events section's own fetch status, since a pre-match fixture's events
   *  are deliberately never fetched at all (see `fetchMatchDetail`'s
   *  pre-match branch) and would otherwise be indistinguishable from a
   *  genuinely failed/empty in-progress fetch. */
  isPreMatch: boolean;
  locale: Locale;
  tickerTitle: string;
}

export default function MatchTicker({ events, homeTeamId, awayTeamId, isPreMatch, locale, tickerTitle }: MatchTickerProps) {
  const isKo = locale === "ko";
  const text = UI_TEXT[isKo ? "ko" : "en"];
  const sorted = sortTickerEvents(events);

  return (
    <section>
      <h3 style={{ color: "#111827", fontSize: 16, fontWeight: 700, margin: "0 0 16px" }}>
        {tickerTitle}
      </h3>
      <div style={{ backgroundColor: "#f9fafb", border: "1px solid #e5e7eb", borderRadius: 12, padding: sorted.length === 0 ? 0 : "12px 10px", overflow: "hidden" }}>
        {sorted.length === 0 ? (
          <p style={{ color: "#9ca3af", fontSize: 13, padding: "24px 20px", margin: 0, textAlign: "center" }}>
            {isPreMatch ? text.preMatch : text.unavailable}
          </p>
        ) : (
          <ol role="list" style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 2 }}>
            {sorted.map((event, index) => (
              <EventRow key={index} event={event} index={index} homeTeamId={homeTeamId} awayTeamId={awayTeamId} locale={locale} />
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
