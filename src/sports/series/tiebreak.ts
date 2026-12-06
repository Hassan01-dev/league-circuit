import "server-only";
import { prisma } from "@/lib/prisma";
import { differences, kindOf } from "./engine";

// League tiebreak: CS = round difference, TDM = kill difference, Dota/CODM = map difference.
// Walkovers count 0 (nothing was played).
export async function seriesTiebreak(stageId: string): Promise<Map<string, number>> {
  const fixtures = await prisma.fixture.findMany({
    where: { stageId, status: "COMPLETED", outcome: { not: "WALKOVER" }, homeTeamId: { not: null }, awayTeamId: { not: null } },
    include: { csMaps: true, pubgTdmRounds: true, tournament: { select: { sport: true } } },
  });
  return differences(
    fixtures.map((f) => {
      const kind = kindOf(f.tournament.sport);
      const diff =
        kind === "CS"
          ? f.csMaps.reduce((s, m) => s + m.scoreHome - m.scoreAway, 0)
          : kind === "TDM"
            ? f.pubgTdmRounds.reduce((s, r) => s + r.killsHome - r.killsAway, 0)
            : (f.scoreHome ?? 0) - (f.scoreAway ?? 0);
      return { homeTeamId: f.homeTeamId!, awayTeamId: f.awayTeamId!, diff };
    }),
  );
}
