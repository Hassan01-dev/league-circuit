import "server-only";
import { prisma } from "@/lib/prisma";

// Shared loaders sport modules build on.

const teamWithRoster = {
  include: {
    roster: { include: { player: true }, orderBy: [{ role: "asc" as const }, { player: { name: "asc" as const } }] },
  },
};

// fixture + both teams with rosters + the tournament (for slug, sport, settings)
export async function getFixtureForScoring(fixtureId: string) {
  return prisma.fixture.findUnique({
    where: { id: fixtureId },
    include: {
      homeTeam: teamWithRoster,
      awayTeam: teamWithRoster,
      stage: true,
      playerOfMatch: true,
      lineups: { include: { player: true }, orderBy: { order: "asc" } },
      tournament: { include: { pubg: true, codm: true, cs: true, dota: true, cricket: true, football: true } },
    },
  });
}
export type ScoringFixture = NonNullable<Awaited<ReturnType<typeof getFixtureForScoring>>>;

export function sideTeam(f: Pick<ScoringFixture, "homeTeam" | "awayTeam">, side: "HOME" | "AWAY") {
  return side === "HOME" ? f.homeTeam : f.awayTeam;
}

// players allowed on a side: lineup if one was set, else the team roster
export function sidePlayers(f: ScoringFixture, side: "HOME" | "AWAY") {
  const lineup = f.lineups.filter((l) => l.side === side);
  if (lineup.length) return lineup.map((l) => l.player);
  return (sideTeam(f, side)?.roster ?? []).map((r) => r.player);
}

export function settingsOf(t: ScoringFixture["tournament"]) {
  return t.pubg ?? t.codm ?? t.cs ?? t.dota ?? t.cricket ?? t.football ?? null;
}

export async function getTournamentBySlug(slug: string) {
  return prisma.tournament.findUnique({
    where: { slug },
    include: { pubg: true, codm: true, cs: true, dota: true, cricket: true, football: true },
  });
}
