import { test } from "node:test";
import assert from "node:assert/strict";
import { ballLabel, dismissalText, innings, matchState, netRunRate, type Ball, type Rules } from "./engine";

const R: Rules = { ballsPerOver: 6, overs: 2, players: 4, wideRuns: 1, noBallRuns: 1, freeHit: true, lastManStands: false };

// tiny ball builder: S/N bat, X bowls unless overridden
function b(p: Partial<Ball> = {}): Ball {
  return {
    strikerId: "S",
    nonStrikerId: "N",
    bowlerId: "X",
    batRuns: 0,
    boundary: false,
    extra: "NONE",
    extraRuns: 0,
    byes: 0,
    legBye: false,
    wicket: null,
    dismissedNonStriker: false,
    fielderId: null,
    ...p,
  };
}

test("no-ball + byes: byes not charged to bowler, ball faced, strike rotates", () => {
  const c = innings([b({ extra: "NO_BALL", extraRuns: 1, byes: 1 })], R);
  assert.equal(c.runs, 2);
  assert.equal(c.legal, 0);
  assert.deepEqual(c.extras, { b: 1, lb: 0, w: 0, nb: 1, p: 0, total: 2 });
  assert.equal(c.bowling[0].runs, 1);
  assert.equal(c.batting[0].balls, 1);
  assert.equal(c.striker, "N");
  assert.equal(c.freeHit, true);
});

test("wide + runs: all wides, not faced, odd runs run swap strike", () => {
  const c = innings([b({ extra: "WIDE", extraRuns: 2 })], R);
  assert.equal(c.runs, 2);
  assert.equal(c.extras.w, 2);
  assert.equal(c.bowling[0].runs, 2);
  assert.equal(c.bowling[0].wides, 1);
  assert.equal(c.batting[0].balls, 0);
  assert.equal(c.striker, "N");
  assert.equal(ballLabel(c.thisOver[0]), "2Wd");
});

test("free hit carries over a wide, cleared by a legal ball", () => {
  assert.equal(innings([b({ extra: "NO_BALL", extraRuns: 1 }), b({ extra: "WIDE", extraRuns: 1 })], R).freeHit, true);
  assert.equal(innings([b({ extra: "NO_BALL", extraRuns: 1 }), b()], R).freeHit, false);
});

test("run out of non-striker: not the bowler's wicket, vacates that end", () => {
  const c = innings([b({ batRuns: 1, wicket: "RUN_OUT", dismissedNonStriker: true, fielderId: "F" })], R);
  assert.equal(c.wickets, 1);
  assert.equal(c.bowling[0].wickets, 0);
  // crossed once: S now at non-striker end, N (out) was heading to striker end
  assert.equal(c.striker, null);
  assert.equal(c.nonStriker, "S");
  assert.equal(c.fow[0].playerId, "N");
  const names = (id: string) => ({ F: "Ali", X: "Khan" })[id] ?? id;
  assert.equal(dismissalText(c.batting[1].out, names), "run out (Ali)");
  assert.equal(dismissalText({ wicket: "CAUGHT", bowlerId: "X", fielderId: "F" }, names), "c Ali b Khan");
  assert.equal(dismissalText(c.batting[0].out, names), "not out");
});

test("maiden, over-end swap, needs new bowler, 4s/6s only on boundary", () => {
  const over = [b(), b(), b({ legBye: true, byes: 1 }), b({ strikerId: "N", nonStrikerId: "S" }), b({ strikerId: "N", nonStrikerId: "S" }), b({ strikerId: "N", nonStrikerId: "S" })];
  const c = innings(over, R);
  assert.equal(c.bowling[0].maidens, 1);
  assert.equal(c.bowling[0].overs, "1");
  assert.equal(c.needBowler, true);
  assert.equal(c.lastOverBowler, "X");
  assert.equal(c.striker, "S"); // N was on strike at the end of the over
  const d = innings([b({ batRuns: 4 }), b({ batRuns: 4, boundary: true }), b({ batRuns: 6, boundary: true })], R);
  assert.equal(d.batting[0].fours, 1);
  assert.equal(d.batting[0].sixes, 1);
  assert.equal(d.batting[0].runs, 14);
  assert.equal(d.score, "14/0 (0.3)");
});

test("strike rotation on 1 and 3, not on 2", () => {
  assert.equal(innings([b({ batRuns: 1 })], R).striker, "N");
  assert.equal(innings([b({ batRuns: 2 })], R).striker, "S");
  assert.equal(innings([b({ batRuns: 3 })], R).striker, "N");
});

test("all out at players-1, retired hurt is not a wicket, did-not-bat", () => {
  const balls = [
    b({ wicket: "RETIRED_HURT", extra: "DEAD_BALL" }),
    b({ strikerId: "C", wicket: "BOWLED" }),
    b({ strikerId: "D", wicket: "CAUGHT", fielderId: "F" }),
  ];
  const c = innings(balls, { ...R, players: 4 }, null, ["S", "N", "C", "D", "E"]);
  assert.equal(c.wickets, 2);
  assert.equal(c.over, false);
  assert.deepEqual(c.didNotBat, ["E"]);
  const d = innings([...balls, b({ strikerId: "S", wicket: "LBW" })], { ...R, players: 4 });
  assert.equal(d.allOut, true);
  assert.equal(d.over, true);
  assert.equal(d.nrrBalls, 12);
});

test("chase finished mid-over -> won by wickets; first-innings win by runs", () => {
  const inn1 = Array.from({ length: 12 }, () => b({ batRuns: 1 }));
  const chase = [b({ batRuns: 6, boundary: true }), b({ batRuns: 6, boundary: true }), b({ wicket: "BOWLED" })];
  const base = { rules: { ...R }, players: { HOME: 4, AWAY: 4 }, firstBatting: "HOME" as const, superOverOnTie: false };
  const unfinished = matchState({ ...base, innings: [{ number: 1, battingSide: "HOME", isSuperOver: false, balls: inn1 }, { number: 2, battingSide: "AWAY", isSuperOver: false, balls: chase }] });
  assert.equal(unfinished.current?.number, 2);
  assert.equal(unfinished.current?.card.need, 1);
  const won = matchState({ ...base, innings: [{ number: 1, battingSide: "HOME", isSuperOver: false, balls: inn1 }, { number: 2, battingSide: "AWAY", isSuperOver: false, balls: [...chase, b({ strikerId: "C", batRuns: 1 })] }] });
  assert.deepEqual(won.result, { winner: "AWAY", outcome: "DECIDED", note: "won by 2 wickets" });
  assert.equal(won.innings[1].card.score, "13/1 (0.4)");
  const lost = matchState({ ...base, innings: [{ number: 1, battingSide: "HOME", isSuperOver: false, balls: inn1 }, { number: 2, battingSide: "AWAY", isSuperOver: false, balls: Array.from({ length: 12 }, () => b()) }] });
  assert.equal(lost.result?.note, "won by 12 runs");
});

test("tie -> super over in knockouts, draw otherwise", () => {
  const inn = [{ number: 1, battingSide: "HOME" as const, isSuperOver: false, balls: Array.from({ length: 12 }, () => b()) }, { number: 2, battingSide: "AWAY" as const, isSuperOver: false, balls: Array.from({ length: 12 }, () => b()) }];
  const base = { innings: inn, rules: R, players: { HOME: 4, AWAY: 4 }, firstBatting: "HOME" as const };
  assert.equal(matchState({ ...base, superOverOnTie: false }).result?.outcome, "DRAW");
  const so = matchState({ ...base, superOverOnTie: true });
  assert.equal(so.result, null);
  assert.deepEqual([so.current?.number, so.current?.battingSide, so.current?.isSuperOver], [3, "AWAY", true]);
});

test("net run rate: all out counts as full overs", () => {
  // scored 150 in 20 (all out in 15 still counts 20), conceded 151 in 18.2
  const nrr = netRunRate({ runsFor: 150, ballsFor: 120, runsAgainst: 151, ballsAgainst: 110 }, 6);
  assert.equal(nrr.toFixed(3), "-0.736");
  const allOut = innings([b({ wicket: "BOWLED" }), b({ strikerId: "C", wicket: "BOWLED" }), b({ strikerId: "D", wicket: "BOWLED" })], R);
  assert.equal(allOut.nrrBalls, 12);
});

test("last man stands: survivor bats alone and keeps strike", () => {
  const r = { ...R, players: 2, lastManStands: true };
  const c = innings([b({ batRuns: 1, wicket: "RUN_OUT", dismissedNonStriker: true })], r);
  assert.equal(c.over, false);
  assert.equal(c.alone, true);
  assert.equal(c.striker, "S");
  const d = innings([b({ batRuns: 1, wicket: "RUN_OUT", dismissedNonStriker: true }), b({ nonStrikerId: "S", batRuns: 1 })], r);
  assert.equal(d.striker, "S");
});

test("dead ball counts nothing; penalty adds to extras only", () => {
  const c = innings([b({ extra: "DEAD_BALL" }), b({ extra: "PENALTY", extraRuns: 5 })], R);
  assert.equal(c.runs, 5);
  assert.equal(c.legal, 0);
  assert.equal(c.extras.p, 5);
  assert.equal(c.bowling.length, 0);
  assert.equal(c.needBowler, true);
});
