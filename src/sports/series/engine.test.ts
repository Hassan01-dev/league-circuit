import { test } from "node:test";
import assert from "node:assert/strict";
import { aggregate, codmMap, csMap, differences, dotaGame, rollup, tdmRound, winsNeeded } from "./engine";

test("wins needed", () => {
  assert.deepEqual([1, 2, 3, 5].map(winsNeeded), [1, 2, 2, 3]);
});

test("series rollup: Bo3 ends at 2, Bo2 can draw, Bo5 in progress", () => {
  const bo3 = rollup(["HOME", "AWAY", "HOME"], 3);
  assert.equal(bo3.finished, true);
  assert.equal(bo3.winner, "HOME");
  assert.equal(bo3.note, "2-1");
  const early = rollup(["AWAY", "AWAY"], 3);
  assert.deepEqual([early.finished, early.winner, early.note], [true, "AWAY", "2-0"]);
  const bo2 = rollup(["HOME", "AWAY"], 2);
  assert.deepEqual([bo2.finished, bo2.winner, bo2.note], [true, null, "1-1"]);
  const live = rollup(["HOME", "HOME"], 5);
  assert.deepEqual([live.finished, live.home, live.away], [false, 2, 0]);
  // knockout Bo2 at 1-1 stays open for a decider, then finishes 2-1
  assert.equal(rollup(["HOME", "AWAY"], 2, true).finished, false);
  assert.deepEqual([rollup(["HOME", "AWAY", "AWAY"], 2, true).winner, rollup(["HOME", "AWAY", "AWAY"], 2, true).note], ["AWAY", "2-1"]);
  // drawn CS map in a Bo1 with overtime off
  assert.deepEqual([rollup([null], 1).finished, rollup([null], 1).winner], [true, null]);
});

test("CS map: regulation, overtime, ties", () => {
  const mr12 = { roundsToWin: 13, overtime: true };
  assert.deepEqual(csMap(13, 7, mr12), { winner: "HOME" });
  assert.deepEqual(csMap(11, 13, mr12), { winner: "AWAY" });
  assert.ok("error" in csMap(13, 12, mr12)); // 12-12 goes to OT
  assert.ok("error" in csMap(14, 7, mr12));
  assert.ok("error" in csMap(12, 7, mr12)); // unfinished
  assert.deepEqual(csMap(16, 14, mr12), { winner: "HOME" });
  assert.deepEqual(csMap(12, 16, mr12), { winner: "AWAY" });
  assert.deepEqual(csMap(19, 17, mr12), { winner: "HOME" }); // second OT
  assert.ok("error" in csMap(16, 15, mr12)); // 15-15 goes to OT2
  assert.ok("error" in csMap(17, 14, mr12));
  assert.ok("error" in csMap(12, 12, mr12));
  const noOt = { roundsToWin: 13, overtime: false };
  assert.deepEqual(csMap(12, 12, noOt), { winner: null });
  assert.ok("error" in csMap(16, 14, noOt));
  assert.ok("error" in csMap(10, 10, noOt));
  const mr15 = { roundsToWin: 16, overtime: true };
  assert.deepEqual(csMap(16, 14, mr15), { winner: "HOME" });
  assert.deepEqual(csMap(19, 15, mr15), { winner: "HOME" });
});

test("Dota / CODM / TDM winners", () => {
  assert.deepEqual(dotaGame("AWAY"), { winner: "AWAY" });
  assert.ok("error" in dotaGame(null));
  assert.deepEqual(codmMap(250, 180), { winner: "HOME" });
  assert.ok("error" in codmMap(3, 3));
  assert.deepEqual(tdmRound(40, 31, 40), { winner: "HOME" });
  assert.deepEqual(tdmRound(22, 25, 40), { winner: "AWAY" }); // time ran out
  assert.ok("error" in tdmRound(41, 3, 40));
  assert.ok("error" in tdmRound(20, 20, 40));
});

test("player aggregates", () => {
  const [p] = aggregate([
    { playerId: "p", kills: 20, deaths: 10, assists: 4, adr: 90 },
    { playerId: "p", kills: 10, deaths: 10, assists: 2, adr: null },
    { playerId: "p", kills: 5, deaths: 5, assists: 0, adr: 70 },
  ]);
  assert.deepEqual(p, { playerId: "p", maps: 3, kills: 35, deaths: 25, assists: 6, kd: 1.4, kda: 1.64, adr: 80 });
  assert.equal(aggregate([{ playerId: "q", kills: 3, deaths: 0 }])[0].kd, 3);
});

test("difference tiebreak", () => {
  const d = differences([
    { homeTeamId: "a", awayTeamId: "b", diff: 6 },
    { homeTeamId: "b", awayTeamId: "c", diff: -2 },
  ]);
  assert.deepEqual(Object.fromEntries(d), { a: 6, b: -8, c: 2 });
});
