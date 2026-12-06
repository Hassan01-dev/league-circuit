import "server-only";
import { prisma } from "@/lib/prisma";
import { getFixtureForScoring, sidePlayers, type ScoringFixture } from "@/lib/tournament/queries";
import type { Side } from "./engine";

export async function getFootballFixture(fixtureId: string) {
  const [f, events, match] = await Promise.all([
    getFixtureForScoring(fixtureId),
    prisma.footballEvent.findMany({
      where: { fixtureId },
      include: { player: true, relatedPlayer: true },
      orderBy: [{ minute: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }],
    }),
    prisma.footballMatch.findUnique({ where: { fixtureId } }),
  ]);
  return f ? { f, events, match } : null;
}

export type FootballEventRow = NonNullable<Awaited<ReturnType<typeof getFootballFixture>>>["events"][number];

// finals have no next fixture, so the stage type decides
export { isKnockout } from "@/lib/tournament/results";

// playerId -> shirt number, from both rosters
export function shirtNumbers(f: ScoringFixture) {
  const m = new Map<string, number>();
  for (const t of [f.homeTeam, f.awayTeam]) for (const r of t?.roster ?? []) if (r.number != null) m.set(r.playerId, r.number);
  return m;
}

export type PickPlayer = { id: string; label: string };

// players who can feature for a side (lineup if set, else roster), "#10 Name"
export function pickList(f: ScoringFixture, side: Side): PickPlayer[] {
  const nums = shirtNumbers(f);
  return sidePlayers(f, side).map((p) => ({ id: p.id, label: nums.has(p.id) ? `#${nums.get(p.id)} ${p.name}` : p.name }));
}
