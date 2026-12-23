import type { Fixture, Standings, MatchDetail, Team, H2HData, TeamStatistics, FixturePlayerStats } from "../types";
import type { FootballFetchOptions } from "./errors";

/**
 * IFootballProvider
 *
 * Common interface for all football data providers (mock and real).
 * Consumers should always depend on this interface, never on a concrete class.
 */
export interface IFootballProvider {
  /** Human-readable identifier for the provider (e.g. "mock", "api-football") */
  name: string;

  /** True when the provider returns static/mock data instead of live API data */
  isMockMode: boolean;

  /**
   * Fetch fixtures for a given league, optionally filtered by date and season.
   * @param leagueId  Numeric league ID (e.g. 39 for Premier League)
   * @param date      ISO date string "YYYY-MM-DD" – defaults to today
   * @param season    4-digit season year – defaults to the league's current season
   */
  fetchFixtures(leagueId: number, date?: string, season?: number): Promise<Fixture[]>;

  /**
   * Fetch the standings table for a given league and season.
   * Returns null if the data cannot be retrieved.
   */
  fetchStandings(leagueId: number, season: number, opts?: FootballFetchOptions): Promise<Standings | null>;

  /**
   * Fetch full match detail (events, statistics, lineups) for a single fixture.
   * Returns null if the fixture is not found or the request fails.
   */
  fetchMatchDetail(fixtureId: number, opts?: FootballFetchOptions): Promise<MatchDetail | null>;

  /**
   * Fetch team information by its numeric ID.
   * Returns null if the team is not found or the request fails.
   */
  fetchTeam(teamId: number): Promise<Team | null>;

  /**
   * Fetch finished results (FT / AET / PEN) for a league season.
   * @param limit  Optional cap on the number of results returned
   */
  fetchResults(leagueId: number, season: number, limit?: number, opts?: FootballFetchOptions): Promise<Fixture[]>;

  /**
   * Fetch fixtures within a date range (inclusive) with KST timezone.
   * More reliable than single-date query for cross-midnight kick-offs.
   * With `{ strict: true }` a failed request throws FootballApiError instead of returning [].
   */
  fetchFixturesRange(leagueId: number, from: string, to: string, season?: number, opts?: FootballFetchOptions): Promise<Fixture[]>;

  /**
   * Fetch the N most recent finished fixtures for a league.
   * Fallback when the date-range query returns nothing.
   */
  fetchFixturesLast(leagueId: number, season: number, n: number): Promise<Fixture[]>;

  /**
   * Fetch the N next scheduled (NS) fixtures for a league.
   * Fallback when the date-range query returns nothing.
   * With `{ strict: true }` a failed request throws FootballApiError instead of returning [].
   */
  fetchFixturesNext(leagueId: number, season: number, n: number, opts?: FootballFetchOptions): Promise<Fixture[]>;

  /**
   * Fetch head-to-head record between two teams (last 10 matches).
   */
  fetchHeadToHead(team1Id: number, team2Id: number): Promise<H2HData>;

  /**
   * Fetch aggregated team statistics for a league season.
   * Returns null if unavailable.
   */
  fetchTeamStatistics(leagueId: number, season: number, teamId: number): Promise<TeamStatistics | null>;

  /**
   * Fetch per-player statistics for a finished fixture (ratings, goals, etc.).
   * Used for automatic Man of the Match selection.
   */
  fetchFixturePlayers(fixtureId: number): Promise<FixturePlayerStats[]>;

  /**
   * Fetch the last N finished fixtures for a specific team in a league season.
   * More precise than fetchResults — filtered by team ID at the API level.
   * With `{ strict: true }` a failed request throws FootballApiError instead of returning [].
   */
  fetchTeamResults(teamId: number, leagueId: number, season: number, n: number, opts?: FootballFetchOptions): Promise<Fixture[]>;

  /**
   * Fetch the next N scheduled fixtures for a specific team in a league season.
   * With `{ strict: true }` a failed request throws FootballApiError instead of returning [].
   */
  fetchTeamFixturesNext(teamId: number, leagueId: number, season: number, n: number, opts?: FootballFetchOptions): Promise<Fixture[]>;

  /**
   * Raw `response` array of GET /transfers?team=<id> (every recorded transfer of players linked
   * to the team; no date filter in the API). Always strict: a failed request throws
   * FootballApiError. Not cached here — the caller caches the trimmed, normalised result
   * (the raw response can be large).
   */
  fetchTeamTransfers(teamId: number): Promise<unknown[]>;

  /**
   * Raw `response` array of GET /teams?league=<id>&season=<year>: the teams taking part in that league
   * season ([{ team: { id, name, logo, ... }, venue }]). Always strict: a failed request throws
   * FootballApiError. Not cached here — the caller caches the normalised list per league and season.
   */
  fetchLeagueTeams(leagueId: number, season: number): Promise<unknown[]>;

  /**
   * Raw `response` array of GET /players/squads?team=<id> ([{ team, players: [...] }]): the current
   * squad list. Always strict (a failed request throws FootballApiError, no automatic retry);
   * a valid answer is cached for CACHE_TTL.SQUAD.
   */
  fetchTeamSquad(teamId: number): Promise<unknown[]>;

  /**
   * One page of GET /players?team=<id>&season=<y>&page=<n> (season statistics of a team's players).
   * Always strict, cached like fetchTeamSquad.
   */
  fetchTeamPlayersPage(teamId: number, season: number, page: number): Promise<{ response: unknown[]; paging: { current: number; total: number } }>;

  /** First entry of GET /players?id=<id>&season=<y> (player + statistics), or null. Always strict. */
  fetchPlayerSeason(playerId: number, season: number): Promise<unknown | null>;

  /** Raw `response` of GET /fixtures?team=<id>&last=<n> (every competition, KST dates). Always strict. */
  fetchTeamLastFixtures(teamId: number, n: number): Promise<unknown[]>;

  /** Raw `response` of GET /trophies?player=<id> ([{ league, country, season, place }]). Always strict. */
  fetchPlayerTrophies(playerId: number): Promise<unknown[]>;

  /** Raw `response` of GET /transfers?player=<id> ([{ player, update, transfers: [...] }]). Always strict. */
  fetchPlayerTransfers(playerId: number): Promise<unknown[]>;

  /**
   * Top scorers for a league season (GET /players/topscorers?league=<id>&season=<y>).
   * Returns raw response array — the caller normalises it.
   */
  fetchTopScorers(leagueId: number, season: number): Promise<unknown[]>;

  /**
   * Top assist providers for a league season (GET /players/topassists?league=<id>&season=<y>).
   * Returns raw response array — the caller normalises it.
   */
  fetchTopAssists(leagueId: number, season: number): Promise<unknown[]>;
}
