import "server-only";
import { prisma } from "@/lib/prisma";
import type { Kind, Side } from "./engine";

// One shape for a CS map, Dota game, CODM map or TDM round, so the scorecard,
// stats and roll-up share code. Game-only fields are null for the other games.
export interface PlayerLine {
  playerId: string;
  name: string;
  photoUrl: string | null;
  side: Side;
  kills: number;
  deaths: number;
  assists: number | null;
  adr: number | null;
  hero: string | null;
  netWorth: number | null;
}

export interface SeriesMap {
  id: string;
  fixtureId: string;
  homeTeamId: string | null;
  awayTeamId: string | null;
  number: number;
  mapName: string | null;
  mode: string | null; // CODM
  pickedBy: Side | null; // CS (null = decider)
  radiant: Side | null; // Dota
  durationMin: number | null; // Dota
  scoreHome: number | null; // rounds / kills / mode score
  scoreAway: number | null;
  winner: Side | null;
  stats: PlayerLine[];
}

type Scope = { fixtureId: string } | { tournamentId: string };

const higher = (h: number, a: number): Side | null => (h > a ? "HOME" : a > h ? "AWAY" : null);

// players are on one team per tournament, so a stat row's side comes from the roster
async function playerTeams(scope: Scope) {
  const tournamentId =
    "tournamentId" in scope
      ? scope.tournamentId
      : (await prisma.fixture.findUniqueOrThrow({ where: { id: scope.fixtureId }, select: { tournamentId: true } })).tournamentId;
  const rows = await prisma.teamPlayer.findMany({ where: { team: { tournamentId } }, select: { playerId: true, teamId: true } });
  return new Map(rows.map((r) => [r.playerId, r.teamId]));
}

export async function loadMaps(kind: Kind, scope: Scope): Promise<SeriesMap[]> {
  const where = "fixtureId" in scope ? { fixtureId: scope.fixtureId } : { fixture: { tournamentId: scope.tournamentId } };
  const orderBy = [{ fixtureId: "asc" as const }, { number: "asc" as const }];
  const fixture = { select: { homeTeamId: true, awayTeamId: true } };
  const stats = { include: { player: true } };
  const teams = await playerTeams(scope);

  type Raw = { playerId: string; kills: number; deaths: number; player: { name: string; nickname: string | null; photoUrl: string | null } };
  const line = (awayTeamId: string | null, s: Raw, extra: Partial<PlayerLine>): PlayerLine => ({
    playerId: s.playerId,
    name: s.player.nickname || s.player.name,
    photoUrl: s.player.photoUrl,
    side: awayTeamId && teams.get(s.playerId) === awayTeamId ? "AWAY" : "HOME",
    kills: s.kills,
    deaths: s.deaths,
    assists: null,
    adr: null,
    hero: null,
    netWorth: null,
    ...extra,
  });
  const base = { mapName: null, mode: null, pickedBy: null, radiant: null, durationMin: null };

  switch (kind) {
    case "CS":
      return (await prisma.csMap.findMany({ where, orderBy, include: { fixture, stats } })).map((m) => ({
        ...base,
        id: m.id,
        fixtureId: m.fixtureId,
        homeTeamId: m.fixture.homeTeamId,
        awayTeamId: m.fixture.awayTeamId,
        number: m.number,
        mapName: m.mapName,
        pickedBy: m.pickedBy,
        scoreHome: m.scoreHome,
        scoreAway: m.scoreAway,
        winner: higher(m.scoreHome, m.scoreAway),
        stats: m.stats.map((s) => line(m.fixture.awayTeamId, s, { assists: s.assists, adr: s.adr })),
      }));
    case "DOTA":
      return (await prisma.dotaGame.findMany({ where, orderBy, include: { fixture, stats } })).map((m) => ({
        ...base,
        id: m.id,
        fixtureId: m.fixtureId,
        homeTeamId: m.fixture.homeTeamId,
        awayTeamId: m.fixture.awayTeamId,
        number: m.number,
        radiant: m.radiant,
        durationMin: m.durationMin,
        scoreHome: m.killsHome,
        scoreAway: m.killsAway,
        winner: m.winner,
        stats: m.stats.map((s) => line(m.fixture.awayTeamId, s, { assists: s.assists, hero: s.hero, netWorth: s.netWorth })),
      }));
    case "CODM":
      return (await prisma.codmMap.findMany({ where, orderBy, include: { fixture, stats } })).map((m) => ({
        ...base,
        id: m.id,
        fixtureId: m.fixtureId,
        homeTeamId: m.fixture.homeTeamId,
        awayTeamId: m.fixture.awayTeamId,
        number: m.number,
        mapName: m.mapName,
        mode: m.mode,
        scoreHome: m.scoreHome,
        scoreAway: m.scoreAway,
        winner: higher(m.scoreHome, m.scoreAway),
        stats: m.stats.map((s) => line(m.fixture.awayTeamId, s, { assists: s.assists })),
      }));
    case "TDM":
      return (await prisma.pubgTdmRound.findMany({ where, orderBy, include: { fixture, stats } })).map((m) => ({
        ...base,
        id: m.id,
        fixtureId: m.fixtureId,
        homeTeamId: m.fixture.homeTeamId,
        awayTeamId: m.fixture.awayTeamId,
        number: m.number,
        mapName: m.map,
        scoreHome: m.killsHome,
        scoreAway: m.killsAway,
        winner: higher(m.killsHome, m.killsAway),
        stats: m.stats.map((s) => line(m.fixture.awayTeamId, s, {})),
      }));
  }
}

export const MODE_LABEL: Record<string, string> = {
  HARDPOINT: "Hardpoint",
  SEARCH_AND_DESTROY: "Search & Destroy",
  CONTROL: "Control",
  DOMINATION: "Domination",
  TEAM_DEATHMATCH: "Team Deathmatch",
};

export const UNIT: Record<Kind, { map: string; score: string }> = {
  CS: { map: "Map", score: "Rounds" },
  DOTA: { map: "Game", score: "Kills" },
  CODM: { map: "Map", score: "Score" },
  TDM: { map: "Round", score: "Kills" },
};

// per-player stat columns on the scoring form (input name = `${key}_${playerId}`)
export interface StatCol {
  key: string;
  label: string;
  field: "kills" | "deaths" | "assists" | "adr" | "hero" | "netWorth";
  text?: boolean;
  decimal?: boolean;
}
const K: StatCol = { key: "k", label: "K", field: "kills" };
const D: StatCol = { key: "d", label: "D", field: "deaths" };
const A: StatCol = { key: "a", label: "A", field: "assists" };
export const STAT_COLS: Record<Kind, StatCol[]> = {
  CS: [K, D, A, { key: "adr", label: "ADR", field: "adr", decimal: true }],
  DOTA: [{ key: "hero", label: "Hero", field: "hero", text: true }, K, D, A, { key: "nw", label: "NW", field: "netWorth" }],
  CODM: [K, D, A],
  TDM: [K, D],
};
