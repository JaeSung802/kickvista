import type { Locale } from "@/lib/i18n";
import { formatMatchDateTime } from "@/lib/football/date-helpers";
import type { MatchEventItem, MatchStatisticsSection } from "@/lib/football/match-detail";

export function normaliseEvent(
  e: unknown,
  homeId: number
): { minute: number; type: string; team: "home" | "away"; player: string; assist: string | undefined } | null {
  if (!e || typeof e !== "object") return null;
  const ev = e as Record<string, unknown>;

  const minute: number =
    typeof ev.minute === "number"
      ? ev.minute
      : ((ev.time as Record<string, unknown> | undefined)?.elapsed as number | undefined) ?? 0;

  const rawType = String(ev.type ?? "").toLowerCase();
  const detail  = String(ev.detail ?? "").toLowerCase();
  let type: string;
  if (rawType === "goal")         type = "goal";
  else if (rawType === "card")    type = detail.includes("red") ? "red-card" : "yellow-card";
  else if (rawType === "subst")   type = "substitution";
  else                             type = rawType;

  let team: "home" | "away";
  if (typeof ev.team === "string") {
    team = ev.team === "home" ? "home" : "away";
  } else {
    const teamId = (ev.team as Record<string, unknown> | undefined)?.id as number | undefined;
    team = teamId === homeId ? "home" : "away";
  }

  const player: string =
    typeof ev.player === "string"
      ? ev.player
      : typeof ev.playerName === "string"
      ? ev.playerName
      : (ev.player as Record<string, unknown> | undefined)?.name as string | undefined
      ?? "Unknown";

  const rawAssist = ev.assist ?? ev.assistName;
  const assist: string | undefined =
    typeof rawAssist === "string"
      ? rawAssist || undefined
      : (rawAssist as Record<string, unknown> | undefined)?.name as string | undefined || undefined;

  return { minute, type, team, player, assist };
}

export const STAT_LABEL_MAP: Record<string, { en: string; ko: string }> = {
  "ball possession":    { en: "Possession",       ko: "점유율"      },
  "shots on goal":      { en: "Shots on Target",   ko: "유효슈팅"    },
  "total shots":        { en: "Shots",             ko: "슈팅"        },
  "corner kicks":       { en: "Corners",           ko: "코너킥"      },
  "total passes":       { en: "Passes",            ko: "패스"        },
  "passes %":           { en: "Pass Accuracy",     ko: "패스 성공률" },
  "yellow cards":       { en: "Yellow Cards",      ko: "경고"        },
  "red cards":          { en: "Red Cards",         ko: "퇴장"        },
  "fouls":              { en: "Fouls",             ko: "반칙"        },
  "offsides":           { en: "Offsides",          ko: "오프사이드"  },
};

export function flattenApiStats(
  raw: unknown,
  homeId: number
): Array<{ label: string; labelKo: string; home: string | number; away: string | number }> {
  if (!Array.isArray(raw)) return [];
  const isApiFormat = (raw[0] as Record<string, unknown> | undefined)?.statistics !== undefined;
  if (!isApiFormat) return [];

  const homeTeamEntry = raw.find((entry) => {
    const t = (entry as Record<string, unknown>).team as Record<string, unknown> | undefined;
    return t?.id === homeId;
  }) as Record<string, unknown> | undefined;
  const awayTeamEntry = raw.find((entry) => {
    const t = (entry as Record<string, unknown>).team as Record<string, unknown> | undefined;
    return t?.id !== homeId;
  }) as Record<string, unknown> | undefined;

  if (!homeTeamEntry || !awayTeamEntry) return [];

  const homeStats = homeTeamEntry.statistics as Array<{ type: string; value: unknown }> ?? [];
  const awayStats = awayTeamEntry.statistics as Array<{ type: string; value: unknown }> ?? [];

  return homeStats
    .map((hs) => {
      const as_ = awayStats.find((a) => a.type === hs.type);
      const key = hs.type.toLowerCase();
      const meta = STAT_LABEL_MAP[key];
      if (!meta) return null;
      return {
        label:   meta.en,
        labelKo: meta.ko,
        home: hs.value ?? 0,
        away: as_?.value ?? 0,
      } as { label: string; labelKo: string; home: string | number; away: string | number };
    })
    .filter((s): s is NonNullable<typeof s> => s !== null);
}

export function formatMatchTime(dateStr: string, locale: Locale): string {
  return formatMatchDateTime(dateStr, locale);
}

/**
 * Converts canonical `MatchEventItem[]` (Phase 4-D1, already-classified via
 * `normaliseEvent` at normalization time) into the flat shape `MatchTicker`
 * expects. A pure re-shape — no new classification logic, no fabricated
 * fields. Kept in this file (not match-detail.ts) since it only depends on
 * a plain object shape, avoiding a component-type import into a data-layer
 * module.
 */
export function canonicalEventsToTickerEvents(
  items: Array<{ minute: number; teamId: number; playerName: string; assistName: string | null; type: string }>,
  homeTeamId: number
): Array<{ team: "home" | "away"; player: string; assist?: string; type: string; minute: number }> {
  return items.map((e) => ({
    minute: e.minute,
    type: e.type,
    team: e.teamId === homeTeamId ? "home" : "away",
    player: e.playerName,
    assist: e.assistName ?? undefined,
  }));
}

/**
 * Phase 4-D3: reshapes the legacy `MOCK_MATCHES` events array (its own
 * pre-existing ad-hoc shape — `team: "home"|"away"` string, no numeric ids,
 * no extra time/detail/comments) into the SAME canonical `MatchEventItem`
 * shape `providerMatch.events.items` already uses, so the new timeline
 * component (`MatchTicker`) can consume one shape regardless of which
 * branch built it. A pure re-shape — every field this legacy data doesn't
 * actually carry (extraMinute, playerId, assistId, detail, comments) is
 * left `null`, never fabricated. `team` is already an unambiguous
 * "home"|"away" string in this data (unlike the real API's raw team
 * object), so no id-matching/guessing is needed to resolve it.
 */
export function legacyEventsToMatchEvents(
  rawEvents: Array<{ minute: number; type: "goal" | "yellow-card" | "red-card" | "substitution"; team: "home" | "away"; player: string; assist?: string }>,
  homeTeam: { id: number; name: string },
  awayTeam: { id: number; name: string }
): MatchEventItem[] {
  return rawEvents.map((e) => {
    const isHome = e.team === "home";
    return {
      minute: e.minute,
      extraMinute: null,
      teamId: isHome ? homeTeam.id : awayTeam.id,
      teamName: isHome ? homeTeam.name : awayTeam.name,
      playerId: null,
      playerName: e.player,
      assistId: null,
      assistName: e.assist ?? null,
      type: e.type,
      detail: null,
      comments: null,
    };
  });
}

/**
 * Phase 4-D4: reshapes the legacy `MOCK_MATCHES` statistics array (its own
 * pre-existing flat, ALREADY-labeled shape — `{label, labelKo, home, away}`,
 * no raw `type`/per-team split) into the SAME canonical `MatchStatisticsSection`
 * shape `providerMatch.statistics` already uses, so the new grouped/
 * comparison statistics UI can consume one shape regardless of which branch
 * built it. The legacy `label` (English) becomes the canonical `type` field
 * — not a guess: it is one of a small, fixed, already-verified set of exact
 * strings ("Possession", "Shots", "Shots on Target", "Corners", "Fouls",
 * "Yellow Cards", "Red Cards", "Offsides", "Passes", "Pass Accuracy") that
 * literally appear in `mock-matches.ts`'s own static data, matched by the
 * statistics UI's allowlist as legacy-spelling aliases of the real API's
 * equivalent types. Every legacy match's statistics are non-empty in
 * today's data, but an empty array is still handled the same way
 * `normalizeStatistics` handles zero API entries — `unavailable`, never a
 * fabricated available-but-empty state. `labelKo` is intentionally dropped
 * here (the canonical `TeamStatisticEntry` has no room for a pre-localized
 * label) since the statistics UI's own allowlist already provides the KO
 * label for every legacy alias type — never a second, competing source of
 * translation for the same value.
 */
export function legacyStatisticsToMatchStatistics(
  rawStats: Array<{ label: string; labelKo: string; home: string | number; away: string | number }>,
  homeTeam: { id: number; name: string },
  awayTeam: { id: number; name: string }
): MatchStatisticsSection {
  if (rawStats.length === 0) return { status: "unavailable", home: null, away: null };
  return {
    status: "available",
    home: { teamId: homeTeam.id, teamName: homeTeam.name, statistics: rawStats.map((s) => ({ type: s.label, value: s.home })) },
    away: { teamId: awayTeam.id, teamName: awayTeam.name, statistics: rawStats.map((s) => ({ type: s.label, value: s.away })) },
  };
}
