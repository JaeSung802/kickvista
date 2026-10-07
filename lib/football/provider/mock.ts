import type { Fixture, Standings, MatchDetail, Team, H2HData, H2HRecord, TeamStatistics, FixturePlayerStats, LineupPlayer } from "../types";
import type { IFootballProvider } from "./types";
import type { PlayerDetail } from "../player";
import type { MatchLineups, LineupPlayerSlot } from "../match-detail";
import { MOCK_FIXTURES, MOCK_STANDINGS, MOCK_SQUADS } from "../mock-data";
import { LEAGUE_BY_SLUG, SUPPORTED_LEAGUES, FINISHED_STATUSES } from "../constants";
import { TEAM_REGISTRY, getTeamSlugById } from "../teamRegistry";

const FINISHED_SET = new Set(FINISHED_STATUSES);

export class MockFootballProvider implements IFootballProvider {
  readonly name = "mock";
  readonly isMockMode = true;

  async fetchFixtures(leagueId: number, _date?: string, _season?: number): Promise<Fixture[]> {
    void _date; void _season;
    if (!leagueId) return [...MOCK_FIXTURES];
    return MOCK_FIXTURES.filter((f) => f.leagueId === leagueId);
  }

  async fetchStandings(leagueId: number, season: number): Promise<Standings | null> {
    // Resolve the league by its numeric ID
    const league = SUPPORTED_LEAGUES.find((l) => l.id === leagueId);
    if (!league) return null;

    const table = MOCK_STANDINGS[league.slug] ?? [];
    return {
      leagueId: league.id,
      leagueSlug: league.slug,
      season,
      // Static mock tables are single, unnamed tables — no group is invented.
      groups: [{ name: null, entries: table }],
      updatedAt: new Date().toISOString(),
    };
  }

  /**
   * Phase 4-D1: builds the same canonical `MatchDetail` shape the real
   * provider returns, using ONLY values `MOCK_FIXTURES` actually holds. Its
   * `lineupHome`/`lineupAway` (name/number/pos only, populated for 6 of the
   * mock fixtures) are mapped into `MatchLineups`' richer per-team
   * structure with `playerId`/`grid`/`formation`/`coachName`/`colors`/
   * `substitutes` all `null`/empty rather than fabricated — mock data
   * simply doesn't have them, and this must never pretend otherwise.
   * `events`/`statistics`/`players` are "unavailable": MOCK_FIXTURES never
   * carried real values for them, and inventing plausible-looking ones
   * here would defeat the purpose of a build/UI-regression fixture (it
   * must reveal that this data is missing, not hide it).
   */
  async fetchMatchDetail(fixtureId: number): Promise<MatchDetail | null> {
    const fixture = MOCK_FIXTURES.find((f) => f.id === fixtureId);
    if (!fixture) return null;

    const toSlot = (p: LineupPlayer): LineupPlayerSlot => ({
      playerId: null,
      name: p.name,
      number: p.number ?? null,
      pos: p.pos ?? null,
      grid: null,
    });

    const homeXI = fixture.lineupHome ?? [];
    const awayXI = fixture.lineupAway ?? [];
    const lineups: MatchLineups =
      homeXI.length > 0 && awayXI.length > 0
        ? {
            status: "available",
            home: {
              teamId: fixture.homeTeam.id,
              teamName: fixture.homeTeam.name,
              teamLogo: fixture.homeTeam.logo ?? null,
              formation: null,
              coachName: null,
              colors: null,
              startXI: homeXI.map(toSlot),
              substitutes: [],
            },
            away: {
              teamId: fixture.awayTeam.id,
              teamName: fixture.awayTeam.name,
              teamLogo: fixture.awayTeam.logo ?? null,
              formation: null,
              coachName: null,
              colors: null,
              startXI: awayXI.map(toSlot),
              substitutes: [],
            },
          }
        : { status: "unavailable", home: null, away: null };

    return {
      ...fixture,
      lineups,
      events: { status: "unavailable", items: [] },
      statistics: { status: "unavailable", home: null, away: null },
      players: { status: "unavailable", items: [] },
    };
  }

  async fetchTeam(teamId: number): Promise<Team | null> {
    // Search MOCK_FIXTURES for a team with the given ID
    for (const fixture of MOCK_FIXTURES) {
      if (fixture.homeTeam.id === teamId) return { ...fixture.homeTeam };
      if (fixture.awayTeam.id === teamId) return { ...fixture.awayTeam };
    }

    // Also scan MOCK_STANDINGS
    for (const slug of Object.keys(MOCK_STANDINGS) as Array<keyof typeof MOCK_STANDINGS>) {
      for (const entry of (MOCK_STANDINGS[slug] ?? [])) {
        if (entry.team.id === teamId) return { ...entry.team };
      }
    }

    // Fallback: return a minimal mock team
    return {
      id: teamId,
      name: `Team #${teamId}`,
      shortName: `T${teamId}`,
      flag: "⚽",
    };
  }

  async fetchResults(leagueId: number, _season: number, limit?: number): Promise<Fixture[]> {
    const filtered = MOCK_FIXTURES.filter(
      (f) => f.leagueId === leagueId && FINISHED_SET.has(f.status)
    );
    const sorted = [...filtered].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    );
    return limit !== undefined && limit > 0 ? sorted.slice(0, limit) : sorted;
  }

  async fetchFixturesRange(leagueId: number, _from: string, _to: string, _season?: number): Promise<Fixture[]> {
    void _from; void _to; void _season;
    return this.fetchFixtures(leagueId);
  }

  async fetchFixturesLast(leagueId: number, _season: number, n: number): Promise<Fixture[]> {
    return (await this.fetchFixtures(leagueId)).slice(0, n);
  }

  async fetchFixturesNext(leagueId: number, _season: number, n: number): Promise<Fixture[]> {
    return (await this.fetchFixtures(leagueId)).slice(0, n);
  }

  async fetchTeamResults(teamId: number, n: number): Promise<Fixture[]> {
    return [...MOCK_FIXTURES]
      .filter((f) => (f.homeTeam.id === teamId || f.awayTeam.id === teamId) && FINISHED_SET.has(f.status))
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, n);
  }

  async fetchTeamFixturesNext(teamId: number, n: number): Promise<Fixture[]> {
    return [...MOCK_FIXTURES]
      .filter((f) => (f.homeTeam.id === teamId || f.awayTeam.id === teamId) && (f.status === "NS" || f.status === "PST"))
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
      .slice(0, n);
  }

  async fetchHeadToHead(team1Id: number, team2Id: number): Promise<H2HData> {
    const isArsenalManCity =
      (team1Id === 42 && team2Id === 50) || (team1Id === 50 && team2Id === 42);

    if (!isArsenalManCity) {
      return { team1Id, team2Id, matches: [], summary: { team1Wins: 0, team2Wins: 0, draws: 0 } };
    }

    // 7 deterministic records — A~G (literal IDs, same records for both call directions)
    const records: H2HRecord[] = [
      // A: current fixture — NS, null scores
      {
        fixtureId: 1001, status: "NS",  date: "2026-09-15T15:00:00+00:00",
        leagueId: 39, leagueName: "Premier League",
        homeTeamId: 42, homeTeam: "Arsenal",    homeTeamLogoUrl: null,
        awayTeamId: 50, awayTeam: "Manchester City", awayTeamLogoUrl: null,
        homeScore: null, awayScore: null,
      },
      // B: another NS future match — null scores
      {
        fixtureId: 9001, status: "NS",  date: "2026-10-01T15:00:00+00:00",
        leagueId: 39, leagueName: "Premier League",
        homeTeamId: 42, homeTeam: "Arsenal",    homeTeamLogoUrl: null,
        awayTeamId: 50, awayTeam: "Manchester City", awayTeamLogoUrl: null,
        homeScore: null, awayScore: null,
      },
      // C: Arsenal home win 3-1
      {
        fixtureId: 9002, status: "FT",  date: "2026-04-20T14:00:00+00:00",
        leagueId: 39, leagueName: "Premier League",
        homeTeamId: 42, homeTeam: "Arsenal",    homeTeamLogoUrl: null,
        awayTeamId: 50, awayTeam: "Manchester City", awayTeamLogoUrl: null,
        homeScore: 3, awayScore: 1, result: "home",
      },
      // D: ManCity home win 2-0 (historical positions preserved)
      {
        fixtureId: 9003, status: "FT",  date: "2025-12-07T17:30:00+00:00",
        leagueId: 39, leagueName: "Premier League",
        homeTeamId: 50, homeTeam: "Manchester City", homeTeamLogoUrl: null,
        awayTeamId: 42, awayTeam: "Arsenal",    awayTeamLogoUrl: null,
        homeScore: 2, awayScore: 0, result: "home",
      },
      // E: draw 1-1 — unsupported competition (FA Cup, leagueId=9999 not in SUPPORTED_LEAGUES)
      {
        fixtureId: 9004, status: "FT",  date: "2025-08-25T11:30:00+00:00",
        leagueId: 9999, leagueName: "FA Cup",
        homeTeamId: 42, homeTeam: "Arsenal",    homeTeamLogoUrl: null,
        awayTeamId: 50, awayTeam: "Manchester City", awayTeamLogoUrl: null,
        homeScore: 1, awayScore: 1, result: "draw",
      },
      // F: Arsenal away win 0-2 (historical positions preserved)
      {
        fixtureId: 9005, status: "FT",  date: "2025-03-12T20:00:00+00:00",
        leagueId: 39, leagueName: "Premier League",
        homeTeamId: 50, homeTeam: "Manchester City", homeTeamLogoUrl: null,
        awayTeamId: 42, awayTeam: "Arsenal",    awayTeamLogoUrl: null,
        homeScore: 0, awayScore: 2, result: "away",
      },
      // G: third-party match (home=999) — included in raw but excluded by exact pair check
      {
        fixtureId: 9006, status: "FT",  date: "2024-11-05T20:00:00+00:00",
        leagueId: 2, leagueName: "UEFA Champions League",
        homeTeamId: 999, homeTeam: "Unknown FC",    homeTeamLogoUrl: null,
        awayTeamId: 42,  awayTeam: "Arsenal",       awayTeamLogoUrl: null,
        homeScore: 1, awayScore: 0, result: "home",
      },
    ];

    // Provider-level summary: exact pair check + score-based winId (no else team2Wins++)
    let team1Wins = 0, team2Wins = 0, draws = 0;
    for (const m of records) {
      const isPair =
        (m.homeTeamId === team1Id && m.awayTeamId === team2Id) ||
        (m.homeTeamId === team2Id && m.awayTeamId === team1Id);
      if (!isPair) continue;
      if (m.status !== "FT" && m.status !== "AET" && m.status !== "PEN") continue;
      if (m.homeScore === null || m.awayScore === null) continue;

      if (m.homeScore === m.awayScore) {
        draws++;
      } else {
        const winId = m.homeScore > m.awayScore ? m.homeTeamId : m.awayTeamId;
        if (winId === team1Id)      team1Wins++;
        else if (winId === team2Id) team2Wins++;
      }
    }

    return { team1Id, team2Id, matches: records, summary: { team1Wins, team2Wins, draws } };
  }

  async fetchTeamStatistics(_leagueId: number, _season: number, _teamId: number): Promise<TeamStatistics | null> {
    void _leagueId; void _season; void _teamId;
    return null;
  }

  async fetchFixturePlayers(_fixtureId: number): Promise<FixturePlayerStats[]> {
    void _fixtureId;
    return [];
  }

  /**
   * Mock player detail — built from MOCK_SQUADS, identified by player ID
   * (never by name or array position). Only fields MOCK_SQUADS actually
   * curates (goals/assists/appearances/nationality/height/weight/age) are
   * populated; everything the mock data doesn't have (birth date/place,
   * rating, minutes, cards, shots, passes, tackles, photo, injured) stays
   * `null` rather than being invented. Returns null if no mock squad
   * contains this player ID.
   */
  async fetchPlayerProfile(playerId: number, season: number): Promise<PlayerDetail | null> {
    void season; // mock data has no per-season variation

    for (const teamSlug of Object.keys(MOCK_SQUADS)) {
      const found = MOCK_SQUADS[teamSlug].find((p) => p.id === playerId);
      if (!found) continue;

      const entry = TEAM_REGISTRY[teamSlug];
      const league = entry ? LEAGUE_BY_SLUG[entry.leagueSlug] : undefined;

      return {
        profile: {
          id: found.id,
          name: found.name,
          nationality: found.nationality ?? null,
          birthDate: null,
          birthPlace: null,
          age: found.age ?? null,
          height: found.height ?? null,
          weight: found.weight ?? null,
          injured: null,
          photo: null,
        },
        seasonStats: [
          {
            teamId: entry?.id ?? 0,
            teamName: entry?.nameEn ?? teamSlug,
            teamLogo: null,
            leagueId: league?.id ?? 0,
            leagueName: league?.name ?? "",
            leagueLogo: null,
            season: league?.season ?? season,
            appearances: found.appearances ?? null,
            lineups: null,
            substituteIn: null,
            substituteOut: null,
            minutes: null,
            position: found.position,
            rating: null,
            goals: found.goals ?? null,
            assists: found.assists ?? null,
            yellowCards: null,
            redCards: null,
            saves: null,
            conceded: null,
            shotsTotal: null,
            shotsOn: null,
            passesTotal: null,
            passesKey: null,
            passAccuracy: null,
            tacklesTotal: null,
            interceptions: null,
            dribbleAttempts: null,
            dribbleSuccess: null,
            duelsTotal: null,
            duelsWon: null,
            foulsDrawn: null,
            foulsCommitted: null,
            penaltyScored: null,
            penaltyMissed: null,
            penaltySaved: null,
          },
        ],
        season: league?.season ?? season,
      };
    }

    return null;
  }

  /**
   * Mock squad membership (Phase 4-C4.3) — mirrors RealFootballProvider's
   * contract exactly: `null` means "can't judge" (no MOCK_SQUADS entry for
   * this team, or an empty one), never a stand-in for "not a member". Uses
   * only the numeric team ID via getTeamSlugById -> MOCK_SQUADS lookup, the
   * same reverse-lookup helper already used elsewhere (e.g.
   * PlayerSeasonStats.tsx) — never a name comparison, never a fabricated
   * membership.
   */
  async fetchTeamSquadPlayerIds(teamId: number): Promise<number[] | null> {
    const slug = getTeamSlugById(teamId);
    if (!slug) return null;

    const squad = MOCK_SQUADS[slug];
    if (!squad || squad.length === 0) return null;

    return squad.map((p) => p.id);
  }
}

// Re-export LEAGUE_BY_SLUG so consumers can resolve slugs without importing constants directly
export { LEAGUE_BY_SLUG };
