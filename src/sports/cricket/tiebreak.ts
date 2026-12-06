import "server-only";
import { prisma } from "@/lib/prisma";
import { DEFAULT_SETTINGS, toBall } from "./data";
import { innings, netRunRate, type NrrTally } from "./engine";

// net run rate per team over the stage's completed (played) fixtures; super overs excluded
export async function cricketTiebreak(stageId: string): Promise<Map<string, number>> {
  const fixtures = await prisma.fixture.findMany({
    where: { stageId, status: "COMPLETED", outcome: { in: ["DECIDED", "DRAW"] } },
    include: {
      cricket: true,
      lineups: { select: { side: true } },
      homeTeam: { select: { _count: { select: { roster: true } } } },
      awayTeam: { select: { _count: { select: { roster: true } } } },
      innings: { where: { isSuperOver: false }, include: { balls: { orderBy: { seq: "asc" } } } },
      tournament: { select: { cricket: true } },
    },
  });
  const tally = new Map<string, NrrTally>();
  const get = (id: string) => tally.get(id) ?? tally.set(id, { runsFor: 0, ballsFor: 0, runsAgainst: 0, ballsAgainst: 0 }).get(id)!;
  let bpo = DEFAULT_SETTINGS.ballsPerOver;

  for (const f of fixtures) {
    if (!f.homeTeamId || !f.awayTeamId) continue;
    const s = f.tournament.cricket ?? DEFAULT_SETTINGS;
    bpo = s.ballsPerOver;
    for (const inn of f.innings) {
      const side = inn.battingSide;
      const team = side === "HOME" ? f.homeTeam : f.awayTeam;
      const available = f.lineups.filter((l) => l.side === side).length || team?._count.roster || s.playersPerSide;
      const c = innings(inn.balls.map(toBall), { ...s, overs: f.cricket?.overs ?? s.oversPerInnings, players: Math.min(s.playersPerSide, available) });
      const bat = get(side === "HOME" ? f.homeTeamId : f.awayTeamId);
      const field = get(side === "HOME" ? f.awayTeamId : f.homeTeamId);
      bat.runsFor += c.runs;
      bat.ballsFor += c.nrrBalls;
      field.runsAgainst += c.runs;
      field.ballsAgainst += c.nrrBalls;
    }
  }
  return new Map([...tally].map(([id, t]) => [id, Math.round(netRunRate(t, bpo) * 1000) / 1000]));
}
