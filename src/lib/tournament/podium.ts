import "server-only";
import { prisma } from "@/lib/prisma";
import { leagueTable } from "@/lib/sports/standings";
import { brLeaderboard } from "@/sports/br/engine";

type Tiebreak = (stageId: string) => Promise<Map<string, number>>;

// Final placings (team ids, 1st first) from the tournament's last stage, or [] while it's undecided.
// Knockouts: final winner, final loser, third-place winner. Tables/leaderboards: top 3.
// A BR leaderboard can always take another match, so it only counts once the tournament is COMPLETED.
// ponytail: a last stage of GROUPS has no single winner - add a stage after it.
export async function podium(tournamentId: string, completed: boolean, tiebreak?: Tiebreak): Promise<string[]> {
  const stage = await prisma.stage.findFirst({
    where: { tournamentId },
    orderBy: { order: "desc" },
    include: { tournament: true, entries: true, fixtures: true, brMatches: { select: { status: true } } },
  });
  if (!stage) return [];

  if (stage.type === "LEADERBOARD") {
    if (!completed || !stage.brMatches.some((m) => m.status === "COMPLETED")) return [];
    return (await brLeaderboard(stage.id)).slice(0, 3).map((r) => r.teamId);
  }

  const fx = stage.fixtures;
  if (!fx.length) return [];

  if (stage.type === "ROUND_ROBIN" || stage.type === "SWISS") {
    if (!completed && fx.some((f) => f.status !== "COMPLETED")) return [];
    const t = stage.tournament;
    const pts = { win: t.pointsWin, draw: t.pointsDraw, loss: t.pointsLoss, noResult: t.pointsNoResult };
    const adjust = new Map(stage.entries.map((e) => [e.teamId, e.pointsAdjust]));
    const tb = tiebreak ? await tiebreak(stage.id) : undefined;
    return leagueTable(fx, stage.entries.map((e) => e.teamId), pts, { adjust, tiebreak: tb })
      .slice(0, 3)
      .map((r) => r.teamId);
  }
  if (stage.type === "GROUPS") return [];

  // knockout / ladder / single match: the final is the match nothing feeds out of (not the 3rd-place game)
  const final = fx.find((f) => f.bracket === "GRAND_FINAL") ??
    fx.find((f) => !f.nextFixtureId && !f.loserNextFixtureId && f.label !== "Third place");
  if (!final || final.status !== "COMPLETED" || !final.winner) return [];
  const [win, lose] = final.winner === "HOME" ? [final.homeTeamId, final.awayTeamId] : [final.awayTeamId, final.homeTeamId];
  const third = fx.find((f) => f.label === "Third place" && f.status === "COMPLETED" && f.winner);
  const bronze = third && (third.winner === "HOME" ? third.homeTeamId : third.awayTeamId);
  return [win, lose, bronze].filter((id): id is string => !!id);
}
