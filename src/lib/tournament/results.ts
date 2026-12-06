import "server-only";
import { prisma } from "@/lib/prisma";
import type { FixtureOutcome, Side } from "@/generated/prisma/enums";

// Every sport ends up here: its scoring tables roll up into one Result, and this
// module owns status, bracket advancement, byes and Swiss rounds.

export interface Result {
  scoreHome: number;
  scoreAway: number;
  summaryHome?: string | null;
  summaryAway?: string | null;
  outcome: FixtureOutcome;
  winner: Side | null;
  resultNote?: string | null;
}

export type Outcome = { error: string } | { ok: true };

// a fixture that must produce a winner (finals included - they have no next fixture)
export function isKnockout(f: { stage: { type: string }; nextFixtureId: string | null; loserNextFixtureId: string | null }) {
  return ["SINGLE_ELIM", "DOUBLE_ELIM", "LADDER"].includes(f.stage.type) || !!(f.nextFixtureId || f.loserNextFixtureId);
}

// running score while a game is on (no advancement)
export async function saveLiveScore(fixtureId: string, r: Partial<Result>) {
  await prisma.fixture.update({
    where: { id: fixtureId },
    data: {
      scoreHome: r.scoreHome,
      scoreAway: r.scoreAway,
      summaryHome: r.summaryHome,
      summaryAway: r.summaryAway,
    },
  });
  await prisma.fixture.updateMany({ where: { id: fixtureId, status: "SCHEDULED" }, data: { status: "LIVE" } });
}

export async function completeFixture(fixtureId: string, r: Result): Promise<Outcome> {
  const f = await prisma.fixture.findUniqueOrThrow({ where: { id: fixtureId }, include: { stage: true } });
  if (!f.homeTeamId || !f.awayTeamId) return { error: "Both teams must be known first." };
  const decided = r.outcome === "DECIDED" || r.outcome === "WALKOVER";
  if (decided && !r.winner) return { error: "Pick a winner." };
  if (!decided && isKnockout(f)) {
    return { error: "Knockout fixtures need a winner (use penalties / super over / a decider)." };
  }

  await prisma.fixture.update({
    where: { id: fixtureId },
    data: {
      ...r,
      winner: decided ? r.winner : null,
      status: "COMPLETED",
      completedAt: new Date(),
    },
  });
  await advance(fixtureId);
  if (f.stage.type === "SWISS") await maybeNextSwissRound(f.stageId);
  return { ok: true };
}

async function advance(fixtureId: string) {
  const f = await prisma.fixture.findUniqueOrThrow({ where: { id: fixtureId } });
  if (!f.winner) return;
  const winnerId = f.winner === "HOME" ? f.homeTeamId : f.awayTeamId;
  const loserId = f.winner === "HOME" ? f.awayTeamId : f.homeTeamId;
  if (winnerId && f.nextFixtureId && f.nextSlot) await fillSlot(f.nextFixtureId, f.nextSlot, winnerId);
  if (loserId && f.loserNextFixtureId && f.loserNextSlot) await fillSlot(f.loserNextFixtureId, f.loserNextSlot, loserId);
  for (const next of [f.nextFixtureId, f.loserNextFixtureId]) if (next) await resolveBye(next);
}

async function fillSlot(fixtureId: string, slot: number, teamId: string) {
  const f = await prisma.fixture.update({
    where: { id: fixtureId },
    data: slot === 1 ? { homeTeamId: teamId } : { awayTeamId: teamId },
  });
  if (f.homeTeamId && f.awayTeamId && f.status === "PENDING") {
    await prisma.fixture.update({ where: { id: fixtureId }, data: { status: "SCHEDULED" } });
  }
}

// a fixture whose feeders are all finished but is missing a team: bye through
export async function resolveBye(fixtureId: string) {
  const f = await prisma.fixture.findUnique({ where: { id: fixtureId } });
  if (!f || f.status === "COMPLETED" || (f.homeTeamId && f.awayTeamId)) return;
  const feeders = await prisma.fixture.findMany({
    where: { OR: [{ nextFixtureId: fixtureId }, { loserNextFixtureId: fixtureId }] },
    select: { status: true },
  });
  if (feeders.some((x) => x.status !== "COMPLETED")) return;
  // first-round bye in a fresh bracket has no feeders; ladder steps always do

  const only = f.homeTeamId ? "HOME" : f.awayTeamId ? "AWAY" : null;
  await prisma.fixture.update({
    where: { id: fixtureId },
    data: {
      status: "COMPLETED",
      completedAt: new Date(),
      outcome: only ? "WALKOVER" : "NO_RESULT",
      winner: only,
      resultNote: "Bye",
    },
  });
  if (only) await advance(fixtureId);
  else for (const next of [f.nextFixtureId, f.loserNextFixtureId]) if (next) await resolveBye(next);
}

// undo a result; refuses if a downstream fixture has already been played
export async function reopenFixture(fixtureId: string): Promise<Outcome> {
  const f = await prisma.fixture.findUniqueOrThrow({ where: { id: fixtureId } });
  const downstream = await prisma.fixture.findMany({
    where: { id: { in: [f.nextFixtureId, f.loserNextFixtureId].filter((x): x is string => !!x) } },
  });
  if (downstream.some((d) => d.status === "COMPLETED" && d.resultNote !== "Bye")) {
    return { error: "A later fixture already used this result - reopen that one first." };
  }
  for (const d of downstream) {
    const slot = d.id === f.nextFixtureId ? f.nextSlot : f.loserNextSlot;
    await prisma.fixture.update({
      where: { id: d.id },
      data: {
        ...(slot === 1 ? { homeTeamId: null } : { awayTeamId: null }),
        status: "PENDING",
        outcome: null,
        winner: null,
        resultNote: null,
        completedAt: null,
      },
    });
  }
  await prisma.fixture.update({
    where: { id: fixtureId },
    data: { status: "LIVE", outcome: null, winner: null, completedAt: null },
  });
  return { ok: true };
}

async function maybeNextSwissRound(stageId: string) {
  const { nextSwissRound } = await import("./generate");
  const open = await prisma.fixture.count({ where: { stageId, status: { not: "COMPLETED" } } });
  if (open === 0) await nextSwissRound(stageId);
}
