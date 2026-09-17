/**
 * Canonical player-detail domain model (Phase 4-C).
 *
 * Deliberately separate from the pre-existing `Player` type in `types.ts`
 * (which is dead code — zero imports anywhere) and from `MockPlayer` /
 * `PlayerModalData` (which model a squad-row / quick-preview shape, not a
 * full multi-competition season-stat detail). This module is the single
 * source of truth for `/player/[id]` and nothing else consumes it yet.
 */

// ─── Raw API-Football response shapes (only fields we actually read) ──────────

export interface RawPlayerProfile {
  id: number;
  name: string;
  firstname: string | null;
  lastname: string | null;
  age: number | null;
  birth: { date: string | null; place: string | null; country: string | null } | null;
  nationality: string | null;
  height: string | null;
  weight: string | null;
  injured: boolean | null;
  photo: string | null;
}

export interface RawPlayerStatistics {
  team: { id: number; name: string; logo: string | null };
  league: { id: number; name: string; country: string | null; logo: string | null; season: number };
  games: {
    appearences: number | null;
    lineups: number | null;
    minutes: number | null;
    number: number | null;
    position: string | null;
    rating: string | null;
    captain: boolean | null;
  };
  substitutes: { in: number | null; out: number | null; bench: number | null } | null;
  shots: { total: number | null; on: number | null } | null;
  goals: { total: number | null; conceded: number | null; assists: number | null; saves: number | null } | null;
  passes: { total: number | null; key: number | null; accuracy: number | null } | null;
  tackles: { total: number | null; blocks: number | null; interceptions: number | null } | null;
  duels: { total: number | null; won: number | null } | null;
  dribbles: { attempts: number | null; success: number | null; past: number | null } | null;
  fouls: { drawn: number | null; committed: number | null } | null;
  cards: { yellow: number | null; yellowred: number | null; red: number | null } | null;
  penalty: { won: number | null; commited: number | null; scored: number | null; missed: number | null; saved: number | null } | null;
}

export interface RawPlayerResponseItem {
  player: RawPlayerProfile;
  statistics: RawPlayerStatistics[];
}

// ─── UI-facing normalized types ────────────────────────────────────────────────

/** Basic biographical profile. Every field is `null` (never guessed/defaulted) when the API didn't provide it. */
export interface PlayerProfile {
  id: number;
  name: string;
  nationality: string | null;
  birthDate: string | null;
  birthPlace: string | null;
  age: number | null;
  height: string | null;
  weight: string | null;
  injured: boolean | null;
  photo: string | null;
}

/** One competition's worth of season stats for this player. `null` means "API did not report this field" — never coerced to 0. */
export interface PlayerSeasonStat {
  teamId: number;
  teamName: string;
  teamLogo: string | null;
  leagueId: number;
  leagueName: string;
  leagueLogo: string | null;
  season: number;
  appearances: number | null;
  lineups: number | null;
  substituteIn: number | null;
  substituteOut: number | null;
  minutes: number | null;
  position: string | null;
  rating: number | null;
  goals: number | null;
  assists: number | null;
  yellowCards: number | null;
  redCards: number | null;
  /** Goalkeeper-priority fields (Phase 4-C4) — shown in the GK core block when present, never invented for outfield players. */
  saves: number | null;
  conceded: number | null;
  // Optional detail block — only rendered by the UI when at least one field is non-null.
  shotsTotal: number | null;
  shotsOn: number | null;
  passesTotal: number | null;
  passesKey: number | null;
  passAccuracy: number | null;
  tacklesTotal: number | null;
  interceptions: number | null;
  dribbleAttempts: number | null;
  dribbleSuccess: number | null;
  duelsTotal: number | null;
  duelsWon: number | null;
  foulsDrawn: number | null;
  foulsCommitted: number | null;
  penaltyScored: number | null;
  penaltyMissed: number | null;
  penaltySaved: number | null;
}

export interface PlayerDetail {
  profile: PlayerProfile;
  /** One entry per team+competition the player featured for this season — never merged/collapsed. */
  seasonStats: PlayerSeasonStat[];
  season: number;
}

/**
 * Result of the current-season → previous-season fallback lookup (Phase 4-C1
 * §2). `requestedSeason` and `resolvedSeason` differ only when the current
 * season's response was completely empty and exactly one fallback attempt at
 * `requestedSeason - 1` succeeded — never further back, never merged with the
 * current season's (nonexistent) data.
 */
export interface PlayerDetailResult {
  requestedSeason: number;
  resolvedSeason: number;
  usedFallback: boolean;
  detail: PlayerDetail;
}

// ─── Normalizer ────────────────────────────────────────────────────────────────

function toNum(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const n = typeof value === "string" ? parseFloat(value) : value;
  return typeof n === "number" && !Number.isNaN(n) ? n : null;
}

export function normalizePlayerDetail(raw: RawPlayerResponseItem, season: number): PlayerDetail {
  const p = raw.player;

  const profile: PlayerProfile = {
    id: p.id,
    name: p.name,
    nationality: p.nationality ?? null,
    birthDate: p.birth?.date ?? null,
    birthPlace: p.birth?.place ?? null,
    age: p.age ?? null,
    height: p.height ?? null,
    weight: p.weight ?? null,
    injured: p.injured ?? null,
    photo: p.photo ?? null,
  };

  const seasonStats: PlayerSeasonStat[] = (raw.statistics ?? []).map((s) => ({
    teamId: s.team.id,
    teamName: s.team.name,
    teamLogo: s.team.logo ?? null,
    leagueId: s.league.id,
    leagueName: s.league.name,
    leagueLogo: s.league.logo ?? null,
    season: s.league.season,
    appearances: s.games.appearences ?? null,
    lineups: s.games.lineups ?? null,
    substituteIn: s.substitutes?.in ?? null,
    substituteOut: s.substitutes?.out ?? null,
    minutes: s.games.minutes ?? null,
    position: s.games.position ?? null,
    rating: toNum(s.games.rating),
    goals: s.goals?.total ?? null,
    assists: s.goals?.assists ?? null,
    yellowCards: s.cards?.yellow ?? null,
    redCards: s.cards?.red ?? null,
    saves: s.goals?.saves ?? null,
    conceded: s.goals?.conceded ?? null,
    shotsTotal: s.shots?.total ?? null,
    shotsOn: s.shots?.on ?? null,
    passesTotal: s.passes?.total ?? null,
    passesKey: s.passes?.key ?? null,
    passAccuracy: s.passes?.accuracy ?? null,
    tacklesTotal: s.tackles?.total ?? null,
    interceptions: s.tackles?.interceptions ?? null,
    dribbleAttempts: s.dribbles?.attempts ?? null,
    dribbleSuccess: s.dribbles?.success ?? null,
    duelsTotal: s.duels?.total ?? null,
    duelsWon: s.duels?.won ?? null,
    foulsDrawn: s.fouls?.drawn ?? null,
    foulsCommitted: s.fouls?.committed ?? null,
    penaltyScored: s.penalty?.scored ?? null,
    penaltyMissed: s.penalty?.missed ?? null,
    penaltySaved: s.penalty?.saved ?? null,
  }));

  return { profile, seasonStats, season };
}

// ─── Photo URL resolver ────────────────────────────────────────────────────────

/**
 * Resolve the photo URL to display for a player: the API's own verified
 * `photo` field when it is a non-empty, non-whitespace string — otherwise
 * `null` (renders as an initials fallback). Deliberately does NOT synthesize
 * a `media.api-sports.io/football/players/{id}.png` URL from the ID alone —
 * a numeric ID existing is not evidence that a real photo exists at that URL.
 *
 * Caveat (documented, not solved here): API-Football can return HTTP 200 with
 * a generic "image not available" placeholder graphic for a valid-looking
 * `photo` URL (confirmed for at least one K League 2 team logo in an earlier
 * phase). This resolver cannot detect that case — it only checks whether the
 * API gave us a non-empty URL string, not whether the image content behind
 * it is real. Binary/hash-based placeholder detection is out of scope here.
 */
export function getPlayerPhotoUrl(apiPhoto?: string | null): string | null {
  if (typeof apiPhoto === "string" && apiPhoto.trim().length > 0) return apiPhoto;
  return null;
}

// ─── Adult full-international ("A매치") grouping (Phase 4-C3) ─────────────────
//
// Verified live via /players?id=&season= for David Raya (19465, Spain) and
// W. Saliba (22090, France): both show separate `statistics[]` entries for
// the SAME national team + season under two different league IDs:
//   - league.id === 1  ("World Cup")   — structurally guaranteed adult/senior:
//     only national teams can ever be entered in the FIFA World Cup, so this
//     ID alone is sufficient evidence, no team-name/country heuristic needed.
//   - league.id === 10 ("Friendlies")  — NOT safe to treat as international by
//     itself (a separate "Club Friendlies"-style competition may exist under
//     an unverified, different ID; league.country for BOTH the Friendlies and
//     Champions League entries was seen as "World", proving country alone
//     cannot distinguish club vs. international). A Friendlies entry is only
//     merged into the A매치 card when it shares the exact same team.id AND
//     season as an already-verified World Cup entry for that player — i.e.
//     co-occurrence with the structurally-safe id=1 entry is the evidence,
//     not the Friendlies name/id in isolation. A player with Friendlies-only
//     records (no World Cup entry that season) keeps that entry as its own
//     individual card rather than being guessed into an A매치 group.
//
// Never expand this classification from league names, `country` fields, or
// team-name-equals-nationality matching — only from these two verified IDs
// plus the co-occurrence check above. U-20/21/23, Olympic and youth
// competitions were not observed under either ID in this investigation and
// are therefore excluded by default (an allowlist excludes anything not
// explicitly listed, so no separate youth-exclusion list is needed).

/** Verified: FIFA World Cup — senior men's national teams only, by definition of the competition. */
export const WORLD_CUP_LEAGUE_ID = 1;
/** Only treated as international when co-occurring with a WORLD_CUP_LEAGUE_ID entry for the same team+season — see module comment above. */
export const CONDITIONAL_FRIENDLIES_LEAGUE_ID = 10;

export interface AggregatedInternationalStats {
  appearances: number | null;
  lineups: number | null;
  substituteIn: number | null;
  substituteOut: number | null;
  minutes: number | null;
  position: string | null;
  rating: number | null;
  goals: number | null;
  assists: number | null;
  yellowCards: number | null;
  redCards: number | null;
  saves: number | null;
  conceded: number | null;
  shotsTotal: number | null;
  shotsOn: number | null;
  passesTotal: number | null;
  passesKey: number | null;
  tacklesTotal: number | null;
  interceptions: number | null;
  dribbleAttempts: number | null;
  dribbleSuccess: number | null;
  duelsTotal: number | null;
  duelsWon: number | null;
  foulsDrawn: number | null;
  foulsCommitted: number | null;
  penaltyScored: number | null;
  penaltyMissed: number | null;
  penaltySaved: number | null;
  // NOTE: no passAccuracy/ratio fields here — see sumOrNull/module docs:
  // the API only gives a pre-rounded percentage per entry, not the raw
  // numerator, so an exact recombination across merged entries is not
  // possible and the field is deliberately omitted rather than approximated.
}

export type DisplayStatCard =
  | { kind: "single"; stat: PlayerSeasonStat }
  | {
      kind: "international";
      teamId: number;
      teamName: string;
      teamLogo: string | null;
      season: number;
      /** De-duplicated competition names, in first-seen order (e.g. ["World Cup", "Friendlies"]). */
      competitions: string[];
      agg: AggregatedInternationalStats;
    };

/**
 * Whether the requested team's current squad actually contains a given
 * player. The `team=` query param is only a navigation hint (any registered
 * slug can be typed into the URL by hand) — it is NEVER sufficient on its
 * own to justify showing a "current team" card, only real squad membership
 * is (Phase 4-C4.3). Three states, never collapsed to a boolean:
 *
 *  - "member":     a normal, non-empty squad response was obtained and the
 *                   player's ID is in it. Synthesizing a card is allowed.
 *  - "not-member": a normal, non-empty squad response was obtained and the
 *                   player's ID is NOT in it (the requested team is not the
 *                   player's actual club — a cross-team query mismatch).
 *                   Synthesizing a card is forbidden.
 *  - "unknown":    the squad couldn't be confirmed either way — API error,
 *                   malformed response, empty response, no squad data for
 *                   this team at all. Never treated as "not-member": lack of
 *                   data is not evidence of non-membership. Synthesizing a
 *                   card is forbidden (fails safe).
 */
export type SquadMembershipStatus = "member" | "not-member" | "unknown";

/** Team context resolved from a verified TEAM_REGISTRY entry (never from a
 *  raw/unverified query value) — see resolveCurrentTeamBanner(). The `team=`
 *  query only identifies WHICH team to check; `membershipStatus` (resolved
 *  separately, via an actual squad lookup) is what actually gates whether a
 *  "no stats for this team" banner may be shown (Phase 4-C4.3 — a registered
 *  slug alone is not proof the player belongs to that team). */
export interface CurrentTeamContext {
  teamId: number;
  teamName: string;
  leagueId: number | null;
  /** The REQUESTED season (not a resolved-fallback season) — the context
   *  card always describes "does the current team have a record for the
   *  season actually being requested", independent of whether the rest of
   *  the page ended up showing fallback-season data instead. */
  season: number;
  /** Only consulted when no real matching card exists (Case A/B already
   *  short-circuit before this matters). Must be "member" for the "no stats
   *  for this team" banner to be shown — "not-member" and "unknown" both
   *  suppress it. */
  membershipStatus: SquadMembershipStatus;
}

/** True when `cards` already contains a REAL "single" card for this exact
 *  team+league+season — the only condition under which no banner (and no
 *  membership lookup) is ever needed. Exported so page.tsx can run the same
 *  check up front to decide whether the membership API call can be skipped
 *  entirely (Phase 4-C4.3 §6). */
export function hasRealTeamMatch(cards: DisplayStatCard[], teamId: number, leagueId: number | null, season: number): boolean {
  return cards.some((c) => c.kind === "single" && c.stat.teamId === teamId && c.stat.leagueId === leagueId && c.stat.season === season);
}

/** Enough to render the compact "no stats for this team" banner — a plain
 *  name, never a fabricated stat. Deliberately NOT a DisplayStatCard: it is
 *  never inserted into the competition selector or eligible for default
 *  selection (Phase 4-C4.4) — real records must never be displaced by this
 *  informational note. */
export interface CurrentTeamBannerInfo {
  teamName: string;
}

/**
 * Decides whether to show a "this player has no stats for the requested
 * current team" banner — separately from, and never mixed into, the real
 * `DisplayStatCard[]` array (Phase 4-C4.4). Returns `null` (no banner) when:
 * `context` is absent (Case D), a REAL matching card already exists for this
 * team+league+season (Case A/B — the real record speaks for itself), or
 * `context.membershipStatus` is not `"member"` (`"not-member"`/`"unknown"`
 * — a registered team slug in the URL is never, by itself, treated as proof
 * of squad membership). Only returns non-null (Case C) when membership has
 * been positively confirmed and no real record exists — carrying nothing but
 * the team name, never a numeric field.
 */
export function resolveCurrentTeamBanner(cards: DisplayStatCard[], context: CurrentTeamContext | null): CurrentTeamBannerInfo | null {
  if (!context) return null;
  if (hasRealTeamMatch(cards, context.teamId, context.leagueId, context.season)) return null;
  if (context.membershipStatus !== "member") return null;
  return { teamName: context.teamName };
}

/** Sums only the non-null values; returns null if every value is null (never coerces an all-null set to 0). Real 0s are preserved via `!== null`, not `||`. */
function sumOrNull(values: Array<number | null>): number | null {
  const nums = values.filter((v): v is number => v !== null);
  if (nums.length === 0) return null;
  return nums.reduce((a, b) => a + b, 0);
}

/** Minutes-weighted average rating across entries that have BOTH a valid rating and minutes > 0. Null if no entry qualifies — never averages ratings alone or assumes a weight. */
function weightedRating(entries: Array<{ rating: number | null; minutes: number | null }>): number | null {
  const valid = entries.filter((e): e is { rating: number; minutes: number } => e.rating !== null && e.minutes !== null && e.minutes > 0);
  if (valid.length === 0) return null;
  const totalMinutes = valid.reduce((sum, e) => sum + e.minutes, 0);
  if (totalMinutes === 0) return null;
  const weighted = valid.reduce((sum, e) => sum + e.rating * e.minutes, 0);
  return weighted / totalMinutes;
}

function buildInternationalCard(entries: PlayerSeasonStat[]): DisplayStatCard {
  const first = entries[0];
  const competitions: string[] = [];
  for (const e of entries) {
    if (!competitions.includes(e.leagueName)) competitions.push(e.leagueName);
  }

  // Primary position: from whichever merged entry has the most minutes (falls
  // back to appearances if minutes are all null) — never guessed/defaulted.
  const byMinutes = [...entries].sort((a, b) => (b.minutes ?? -1) - (a.minutes ?? -1));
  const byApps = [...entries].sort((a, b) => (b.appearances ?? -1) - (a.appearances ?? -1));
  const primary = (byMinutes[0]?.minutes != null ? byMinutes[0] : byApps[0]) ?? first;

  return {
    kind: "international",
    teamId: first.teamId,
    teamName: first.teamName,
    teamLogo: first.teamLogo,
    season: first.season,
    competitions,
    agg: {
      appearances: sumOrNull(entries.map((e) => e.appearances)),
      lineups: sumOrNull(entries.map((e) => e.lineups)),
      substituteIn: sumOrNull(entries.map((e) => e.substituteIn)),
      substituteOut: sumOrNull(entries.map((e) => e.substituteOut)),
      minutes: sumOrNull(entries.map((e) => e.minutes)),
      goals: sumOrNull(entries.map((e) => e.goals)),
      assists: sumOrNull(entries.map((e) => e.assists)),
      yellowCards: sumOrNull(entries.map((e) => e.yellowCards)),
      redCards: sumOrNull(entries.map((e) => e.redCards)),
      saves: sumOrNull(entries.map((e) => e.saves)),
      conceded: sumOrNull(entries.map((e) => e.conceded)),
      shotsTotal: sumOrNull(entries.map((e) => e.shotsTotal)),
      shotsOn: sumOrNull(entries.map((e) => e.shotsOn)),
      passesTotal: sumOrNull(entries.map((e) => e.passesTotal)),
      passesKey: sumOrNull(entries.map((e) => e.passesKey)),
      tacklesTotal: sumOrNull(entries.map((e) => e.tacklesTotal)),
      interceptions: sumOrNull(entries.map((e) => e.interceptions)),
      dribbleAttempts: sumOrNull(entries.map((e) => e.dribbleAttempts)),
      dribbleSuccess: sumOrNull(entries.map((e) => e.dribbleSuccess)),
      duelsTotal: sumOrNull(entries.map((e) => e.duelsTotal)),
      duelsWon: sumOrNull(entries.map((e) => e.duelsWon)),
      foulsDrawn: sumOrNull(entries.map((e) => e.foulsDrawn)),
      foulsCommitted: sumOrNull(entries.map((e) => e.foulsCommitted)),
      penaltyScored: sumOrNull(entries.map((e) => e.penaltyScored)),
      penaltyMissed: sumOrNull(entries.map((e) => e.penaltyMissed)),
      penaltySaved: sumOrNull(entries.map((e) => e.penaltySaved)),
      rating: weightedRating(entries.map((e) => ({ rating: e.rating, minutes: e.minutes }))),
      position: primary.position,
    },
  };
}

/**
 * Groups a player's raw per-competition season stats into display cards:
 * verified adult-international entries sharing the same national team.id +
 * season are merged into ONE "A매치"/"International" card (see module
 * comment for the exact, narrowly-verified classification rule); every other
 * entry (all club competitions, and any Friendlies entry that never
 * co-occurs with a World Cup entry for the same team+season) passes through
 * unchanged as its own "single" card. Card order is stable: a merged card
 * appears at the position of its first contributing entry; later entries
 * that fold into an already-emitted merge are skipped rather than
 * re-ordering the list.
 */
export function groupSeasonStatsForDisplay(seasonStats: PlayerSeasonStat[]): DisplayStatCard[] {
  const worldCupKeys = new Set(
    seasonStats
      .filter((s) => s.leagueId === WORLD_CUP_LEAGUE_ID)
      .map((s) => `${s.teamId}:${s.season}`)
  );

  const groupKey = (s: PlayerSeasonStat): string | null => {
    const key = `${s.teamId}:${s.season}`;
    if (s.leagueId === WORLD_CUP_LEAGUE_ID) return key;
    if (s.leagueId === CONDITIONAL_FRIENDLIES_LEAGUE_ID && worldCupKeys.has(key)) return key;
    return null;
  };

  const entriesByKey = new Map<string, PlayerSeasonStat[]>();
  for (const s of seasonStats) {
    const key = groupKey(s);
    if (key === null) continue;
    if (!entriesByKey.has(key)) entriesByKey.set(key, []);
    entriesByKey.get(key)!.push(s);
  }

  const cards: DisplayStatCard[] = [];
  const emittedKeys = new Set<string>();
  for (const s of seasonStats) {
    const key = groupKey(s);
    if (key === null) {
      cards.push({ kind: "single", stat: s });
      continue;
    }
    if (emittedKeys.has(key)) continue; // already emitted at its first-occurrence position
    emittedKeys.add(key);
    cards.push(buildInternationalCard(entriesByKey.get(key)!));
  }
  return cards;
}

// ─── Display-only formatters (Phase 4-C4) ──────────────────────────────────────
// These format an already-computed value for UI output only — they never
// touch the underlying data, so A매치 weighted-average precision (and any
// other internal calculation) stays untouched at the data layer.

/**
 * Formats a rating for display: exactly one decimal place, always shown
 * (7.6 -> "7.6", 7 -> "7.0", 0 -> "0.0") — rounded, never truncated
 * (`toFixed` rounds; 6.95 -> "7.0", not "6.9"). Returns null for anything
 * that isn't a finite number — never renders NaN/undefined as a fabricated
 * value. Applies uniformly to every DisplayStatCard (club, A매치, current-
 * team-context) — no player/league-specific branching.
 */
export function formatRating(rating: number | null | undefined): string | null {
  if (rating === null || rating === undefined || !Number.isFinite(rating)) return null;
  return rating.toFixed(1);
}

const POSITION_KO: Record<string, string> = {
  goalkeeper: "골키퍼",
  defender: "수비수",
  midfielder: "미드필더",
  attacker: "공격수",
  forward: "공격수",
};

/**
 * Localizes a raw API position string ("Goalkeeper", "Defender", ...) for
 * display — KO only; EN keeps the original API string unchanged. Unknown
 * values are never guessed/translated — the original string passes through
 * as-is. Does not mutate the underlying API data, only the rendered label.
 */
export function localizePosition(position: string | null | undefined, locale: "ko" | "en"): string | null {
  if (!position || position.trim().length === 0) return null;
  if (locale !== "ko") return position;
  const known = POSITION_KO[position.trim().toLowerCase()];
  return known ?? position;
}

export type PositionKind = "gk" | "outfield" | "unknown";

/**
 * Classifies a raw position string for the core/detail stat split (Phase
 * 4-C4 §8). Null/empty -> "unknown" (renders only the common core fields,
 * never guessing goalkeeper- or outfield-specific stats). Any other
 * non-empty value defaults to "outfield" except goalkeeper spellings.
 */
export function classifyPositionKind(position: string | null | undefined): PositionKind {
  if (!position || position.trim().length === 0) return "unknown";
  const p = position.trim().toLowerCase();
  if (p === "goalkeeper" || p === "gk" || p.startsWith("goalkeep")) return "gk";
  return "outfield";
}
