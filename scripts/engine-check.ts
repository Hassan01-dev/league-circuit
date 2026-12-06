// End-to-end check of the shared engine against the DB in .env.
// Creates a throwaway user + tournaments and deletes them at the end.
// Run: npm run check:engine
import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prisma } from "../src/lib/prisma";
import { generateStage, nextSwissRound, advanceFromPrevious } from "../src/lib/tournament/generate";
import { completeFixture, reopenFixture } from "../src/lib/tournament/results";
import { claimEmail } from "../src/lib/auth";

const tag = `engine-check-${Date.now()}`;

async function tournament(ownerId: string, type: string, teams: number, extra: object = {}) {
  const t = await prisma.tournament.create({
    data: {
      slug: randomUUID(),
      ownerId,
      sport: "GENERIC",
      name: `${tag} ${type}`,
      stages: { create: { order: 1, name: type, type: type as never, ...extra } },
      teams: { create: Array.from({ length: teams }, (_, i) => ({ name: `T${i + 1}` })) },
    },
    include: { stages: true },
  });
  const res = await generateStage(t.stages[0].id);
  assert.ok("ok" in res, JSON.stringify(res));
  return t;
}

// play every playable fixture, home wins (or a given picker)
async function playAll(stageId: string, pick: (f: { round: number }) => "HOME" | "AWAY" = () => "HOME") {
  for (let guard = 0; guard < 50; guard++) {
    const open = await prisma.fixture.findMany({
      where: { stageId, status: { in: ["SCHEDULED", "LIVE"] }, homeTeamId: { not: null }, awayTeamId: { not: null } },
    });
    if (!open.length) return;
    for (const f of open) {
      const w = pick(f);
      const res = await completeFixture(f.id, { scoreHome: w === "HOME" ? 2 : 0, scoreAway: w === "AWAY" ? 2 : 0, outcome: "DECIDED", winner: w });
      assert.ok("ok" in res, JSON.stringify(res));
    }
  }
}

async function main() {
  const user = await prisma.user.create({ data: { email: `${tag}@example.com`, name: "Engine Check", emailVerifiedAt: new Date() } });
  try {
    // round robin: 4 teams -> 6 fixtures
    const rr = await tournament(user.id, "ROUND_ROBIN", 4);
    assert.equal(await prisma.fixture.count({ where: { stageId: rr.stages[0].id } }), 6);

    // single elim, 5 teams + third place: byes resolve, final + bronze get teams
    const se = await tournament(user.id, "SINGLE_ELIM", 5, { thirdPlace: true });
    const sid = se.stages[0].id;
    const byes = await prisma.fixture.count({ where: { stageId: sid, resultNote: "Bye" } });
    assert.equal(byes, 3, "8-slot bracket with 5 teams = 3 byes");
    await playAll(sid);
    const final = await prisma.fixture.findFirstOrThrow({ where: { stageId: sid, label: "Final" } });
    const bronze = await prisma.fixture.findFirstOrThrow({ where: { stageId: sid, label: "Third place" } });
    assert.equal(final.status, "COMPLETED");
    assert.equal(bronze.status, "COMPLETED");
    // a final can't end in a draw; reopen works
    assert.ok("ok" in (await reopenFixture(final.id)));
    const draw = await completeFixture(final.id, { scoreHome: 1, scoreAway: 1, outcome: "DRAW", winner: null });
    assert.ok("error" in draw, "draw in final must be rejected");

    // ladder: 4 teams -> 3 steps, seed 1 waits in the final
    const ld = await tournament(user.id, "LADDER", 4);
    await playAll(ld.stages[0].id, () => "AWAY"); // the climber keeps winning
    const ladderFinal = await prisma.fixture.findFirstOrThrow({ where: { stageId: ld.stages[0].id, label: "Final" }, include: { homeTeam: true, awayTeam: true } });
    assert.equal(ladderFinal.homeTeam?.name, "T1");
    assert.equal(ladderFinal.awayTeam?.name, "T4", "bottom seed climbed all the way");

    // double elim: 4 teams completes through the grand final
    const de = await tournament(user.id, "DOUBLE_ELIM", 4);
    await playAll(de.stages[0].id);
    const gf = await prisma.fixture.findFirstOrThrow({ where: { stageId: de.stages[0].id, bracket: "GRAND_FINAL" } });
    assert.equal(gf.status, "COMPLETED");
    assert.equal(await prisma.fixture.count({ where: { stageId: de.stages[0].id, status: { not: "COMPLETED" } } }), 0);

    // swiss: 5 teams, 3 rounds auto-generated, one bye per round, nobody byes twice
    const sw = await tournament(user.id, "SWISS", 5, { swissRounds: 3 });
    await playAll(sw.stages[0].id);
    const swf = await prisma.fixture.findMany({ where: { stageId: sw.stages[0].id } });
    assert.equal(Math.max(...swf.map((f) => f.round)), 3);
    const byeTeams = swf.filter((f) => !f.awayTeamId).map((f) => f.homeTeamId);
    assert.equal(new Set(byeTeams).size, byeTeams.length, "no double byes");
    assert.ok("error" in (await nextSwissRound(sw.stages[0].id)));

    // groups -> knockout: 8 teams, 2 groups, top 2 advance
    const gr = await tournament(user.id, "GROUPS", 8, { groupCount: 2, advancePerGroup: 2 });
    await playAll(gr.stages[0].id);
    const ko = await prisma.stage.create({ data: { tournamentId: gr.id, order: 2, name: "KO", type: "SINGLE_ELIM" } });
    assert.ok("ok" in (await advanceFromPrevious(ko.id)));
    assert.equal(await prisma.stageEntry.count({ where: { stageId: ko.id } }), 4);
    assert.ok("ok" in (await generateStage(ko.id)));

    // email linking: player added before the account exists, claimed on verification
    const email = `${tag}-player@example.com`;
    const p = await prisma.player.create({ data: { ownerId: user.id, name: "Later User", email } });
    const later = await prisma.user.create({ data: { email, name: "Later" } });
    await claimEmail(later.id, email);
    assert.equal((await prisma.player.findUniqueOrThrow({ where: { id: p.id } })).userId, later.id);
    await prisma.user.delete({ where: { id: later.id } });

    console.log("engine check: all good");
  } finally {
    await prisma.tournament.deleteMany({ where: { ownerId: user.id } });
    await prisma.user.delete({ where: { id: user.id } });
  }
}

main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
