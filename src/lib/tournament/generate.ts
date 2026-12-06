import "server-only";
import { prisma } from "@/lib/prisma";
import {
  doubleElimination,
  ladder,
  pairKey,
  roundRobinRounds,
  singleElimination,
  swissPairings,
  type BracketMatch,
  type Pair,
} from "@/lib/formats";
import { leagueTable } from "@/lib/sports/standings";
import { brLeaderboard, createBrMatch } from "@/sports/br/engine";
import { resolveBye, type Outcome } from "./results";
import type { Stage } from "@/generated/prisma/client";

// Seeded team ids for a stage. First stage auto-enters every approved team.
async function entries(stage: Stage) {
  let rows = await prisma.stageEntry.findMany({ where: { stageId: stage.id }, include: { team: true } });
  if (rows.length === 0 && stage.order === 1) {
    const teams = await prisma.team.findMany({
      where: { tournamentId: stage.tournamentId, status: "APPROVED" },
      orderBy: { createdAt: "asc" },
    });
    await prisma.stageEntry.createMany({
      data: teams.map((t, i) => ({ stageId: stage.id, teamId: t.id, seed: i + 1 })),
    });
    rows = await prisma.stageEntry.findMany({ where: { stageId: stage.id }, include: { team: true } });
  }
  return rows.sort(
    (a, b) => (a.seed ?? 1e9) - (b.seed ?? 1e9) || a.team.createdAt.getTime() - b.team.createdAt.getTime(),
  );
}

export async function generateStage(stageId: string): Promise<Outcome> {
  const stage = await prisma.stage.findUniqueOrThrow({
    where: { id: stageId },
    include: { _count: { select: { fixtures: true, brMatches: true } } },
  });
  if (stage._count.fixtures + stage._count.brMatches > 0) return { error: "Already generated - reset the stage first." };
  const rows = await entries(stage);
  const ids = rows.map((r) => r.teamId);
  if (ids.length < 2) return { error: "Add at least 2 teams first." };

  const base = { tournamentId: stage.tournamentId, stageId, bestOf: stage.bestOf };

  switch (stage.type) {
    case "SINGLE_MATCH":
      if (ids.length !== 2) return { error: "A single match needs exactly 2 teams in this stage." };
      await prisma.fixture.create({
        data: { ...base, bestOf: stage.finalBestOf ?? stage.bestOf, homeTeamId: ids[0], awayTeamId: ids[1] },
      });
      break;

    case "ROUND_ROBIN":
      await roundRobin(base, ids, stage.legs, null);
      break;

    case "GROUPS": {
      const count = Math.max(1, Math.min(stage.groupCount ?? 2, Math.floor(ids.length / 2)));
      const groupOf = new Map(rows.filter((r) => r.group).map((r) => [r.teamId, r.group!]));
      if (groupOf.size !== ids.length) {
        // snake seeding: 1→A, 2→B, 3→B, 4→A ...
        groupOf.clear();
        ids.forEach((id, i) => {
          const g = Math.floor(i / count) % 2 === 0 ? i % count : count - 1 - (i % count);
          groupOf.set(id, String.fromCharCode(65 + g));
        });
        for (const [teamId, group] of groupOf) {
          await prisma.stageEntry.update({ where: { stageId_teamId: { stageId, teamId } }, data: { group } });
        }
      }
      for (const g of [...new Set(groupOf.values())].sort()) {
        await roundRobin(base, ids.filter((id) => groupOf.get(id) === g), stage.legs, g);
      }
      break;
    }

    case "SINGLE_ELIM":
      await bracket(base, singleElimination(ids, false, stage.thirdPlace), stage.finalBestOf);
      break;
    case "DOUBLE_ELIM":
      await bracket(base, doubleElimination(ids), stage.finalBestOf);
      break;
    case "LADDER":
      await bracket(base, ladder(ids), stage.finalBestOf);
      break;

    case "SWISS":
      await pairRound(base, 1, swissPairings(ids, new Set()), ids);
      break;

    case "LEADERBOARD":
      await createBrMatch(stageId);
      break;
  }
  return { ok: true };
}

type Base = { tournamentId: string; stageId: string; bestOf: number };

async function roundRobin(base: Base, ids: string[], legs: number, group: string | null) {
  const rounds = roundRobinRounds(ids);
  const data = [];
  for (let leg = 0; leg < legs; leg++) {
    for (let r = 0; r < rounds.length; r++) {
      for (let p = 0; p < rounds[r].length; p++) {
        const [a, b] = rounds[r][p];
        const [home, away] = leg % 2 ? [b, a] : [a, b];
        data.push({ ...base, group, round: leg * rounds.length + r + 1, position: p + 1, homeTeamId: home, awayTeamId: away });
      }
    }
  }
  await prisma.fixture.createMany({ data });
}

async function bracket(base: Base, matches: BracketMatch[], finalBestOf: number | null) {
  const lastRound = Math.max(...matches.filter((m) => m.bracket !== "LOWER").map((m) => m.round));
  const idByKey = new Map<string, string>();
  for (const m of matches) {
    const slot = (n: number) => m.slots?.find((s) => s.slot === n)?.teamId ?? null;
    const home = slot(1);
    const away = slot(2);
    const isFinal = m.bracket === "GRAND_FINAL" || (m.bracket === null && m.round === lastRound && m.position === 0);
    const created = await prisma.fixture.create({
      data: {
        ...base,
        bestOf: isFinal && finalBestOf ? finalBestOf : base.bestOf,
        round: m.round,
        position: m.position + 1,
        bracket: m.bracket,
        label: m.label ?? (m.bracket === "GRAND_FINAL" ? "Grand final" : null),
        homeTeamId: home,
        awayTeamId: away,
        status: home && away ? "SCHEDULED" : "PENDING",
      },
    });
    idByKey.set(m.key, created.id);
  }
  for (const m of matches) {
    if (!m.winnerNextKey && !m.loserNextKey) continue;
    await prisma.fixture.update({
      where: { id: idByKey.get(m.key)! },
      data: {
        nextFixtureId: m.winnerNextKey ? idByKey.get(m.winnerNextKey) : null,
        nextSlot: m.winnerNextSlot ?? null,
        loserNextFixtureId: m.loserNextKey ? idByKey.get(m.loserNextKey) : null,
        loserNextSlot: m.loserNextSlot ?? null,
      },
    });
  }
  // round-1 byes (bracket padded to a power of two)
  for (const m of matches) if (m.round === 1 && m.bracket !== "LOWER" && (m.slots?.length ?? 0) === 1 && !m.key.startsWith("S")) {
    await resolveBye(idByKey.get(m.key)!);
  }
}

async function pairRound(base: Base, round: number, pairs: Pair[], ids: string[]) {
  await prisma.fixture.createMany({
    data: pairs.map(([home, away], i) => ({ ...base, round, position: i + 1, homeTeamId: home, awayTeamId: away })),
  });
  // odd team out: a bye that counts as a win (standard Swiss)
  const paired = new Set(pairs.flat());
  const bye = [...ids].reverse().find((id) => !paired.has(id));
  if (bye) {
    await prisma.fixture.create({
      data: {
        ...base,
        round,
        position: pairs.length + 1,
        homeTeamId: bye,
        status: "COMPLETED",
        outcome: "WALKOVER",
        winner: "HOME",
        resultNote: "Bye",
        completedAt: new Date(),
      },
    });
  }
}

export async function nextSwissRound(stageId: string): Promise<Outcome> {
  const stage = await prisma.stage.findUniqueOrThrow({ where: { id: stageId }, include: { tournament: true } });
  const fixtures = await prisma.fixture.findMany({ where: { stageId }, orderBy: [{ round: "asc" }, { position: "asc" }] });
  if (fixtures.some((f) => f.status !== "COMPLETED")) return { error: "Finish the current round first." };
  const ids = (await entries(stage)).map((e) => e.teamId);
  const current = Math.max(0, ...fixtures.map((f) => f.round));
  const total = stage.swissRounds ?? Math.ceil(Math.log2(ids.length));
  if (current >= total) return { error: "All Swiss rounds are done." };

  const t = stage.tournament;
  const table = leagueTable(fixtures, ids, {
    win: t.pointsWin,
    draw: t.pointsDraw,
    loss: t.pointsLoss,
    noResult: t.pointsNoResult,
  });
  const played = new Set(
    fixtures.filter((f) => f.homeTeamId && f.awayTeamId).map((f) => pairKey(f.homeTeamId!, f.awayTeamId!)),
  );
  // a team that already had a bye shouldn't get another: move it off the bottom
  const hadBye = new Set(fixtures.filter((f) => !f.awayTeamId).map((f) => f.homeTeamId!));
  const ranked = table.map((r) => r.teamId);
  let pool = ranked;
  if (ranked.length % 2) {
    const byeTeam = [...ranked].reverse().find((id) => !hadBye.has(id)) ?? ranked[ranked.length - 1];
    pool = ranked.filter((id) => id !== byeTeam);
  }

  await pairRound(
    { tournamentId: stage.tournamentId, stageId, bestOf: stage.bestOf },
    current + 1,
    swissPairings(pool, played),
    ranked,
  );
  return { ok: true };
}

export async function resetStage(stageId: string) {
  await prisma.$transaction([
    prisma.fixture.updateMany({ where: { stageId }, data: { nextFixtureId: null, loserNextFixtureId: null } }),
    prisma.fixture.deleteMany({ where: { stageId } }),
    prisma.brMatch.deleteMany({ where: { stageId } }),
  ]);
}

// Fill a stage's entries from the previous stage's final table:
// top `advancePerGroup` of each group (A1, B1, A2, B2... so group winners are spread out),
// or of the whole table for round robin / Swiss / points table.
export async function advanceFromPrevious(stageId: string, tiebreak?: Map<string, number>): Promise<Outcome> {
  const stage = await prisma.stage.findUniqueOrThrow({ where: { id: stageId }, include: { tournament: true } });
  const prev = await prisma.stage.findUnique({
    where: { tournamentId_order: { tournamentId: stage.tournamentId, order: stage.order - 1 } },
    include: { entries: true, fixtures: { orderBy: [{ round: "asc" }, { position: "asc" }] } },
  });
  if (!prev) return { error: "This is the first stage." };
  if (prev.fixtures.some((f) => f.status !== "COMPLETED")) return { error: `Finish "${prev.name}" first.` };
  const take = prev.advancePerGroup ?? 2;
  const t = stage.tournament;
  const pts = { win: t.pointsWin, draw: t.pointsDraw, loss: t.pointsLoss, noResult: t.pointsNoResult };
  const adjust = new Map(prev.entries.map((e) => [e.teamId, e.pointsAdjust]));

  let seeds: string[];
  if (prev.type === "LEADERBOARD") {
    seeds = (await brLeaderboard(prev.id)).slice(0, take).map((r) => r.teamId);
  } else if (prev.type === "GROUPS") {
    const groups = [...new Set(prev.entries.map((e) => e.group ?? "A"))].sort();
    const tables = groups.map((g) => {
      const ids = prev.entries.filter((e) => (e.group ?? "A") === g).map((e) => e.teamId);
      const inGroup = prev.fixtures.filter((f) => f.group === g);
      return leagueTable(inGroup, ids, pts, { adjust, tiebreak }).slice(0, take);
    });
    seeds = [];
    for (let rank = 0; rank < take; rank++) for (const tbl of tables) if (tbl[rank]) seeds.push(tbl[rank].teamId);
  } else if (prev.type === "ROUND_ROBIN" || prev.type === "SWISS") {
    seeds = leagueTable(prev.fixtures, prev.entries.map((e) => e.teamId), pts, { adjust, tiebreak })
      .slice(0, take)
      .map((r) => r.teamId);
  } else {
    return { error: "Teams advance automatically out of knockout stages - add them to this stage manually." };
  }

  await prisma.$transaction([
    prisma.stageEntry.deleteMany({ where: { stageId } }),
    prisma.stageEntry.createMany({ data: seeds.map((teamId, i) => ({ stageId, teamId, seed: i + 1 })) }),
  ]);
  return { ok: true };
}
