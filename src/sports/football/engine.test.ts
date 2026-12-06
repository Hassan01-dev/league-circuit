import { test } from "node:test";
import assert from "node:assert/strict";
import { canSub, goalsByBucket, matchResult, playerTotals, score, sentOff, subsUsed, type Ev } from "./engine";

const ev = (p: Partial<Ev> & Pick<Ev, "side" | "type">): Ev => ({ minute: null, playerId: null, relatedPlayerId: null, ...p });

test("score counts goals, penalty goals and own goals for the credited side", () => {
  const events = [
    ev({ side: "HOME", type: "GOAL" }),
    ev({ side: "HOME", type: "PENALTY_GOAL" }),
    ev({ side: "AWAY", type: "OWN_GOAL", playerId: "h1" }),
    ev({ side: "AWAY", type: "PENALTY_MISS" }),
    ev({ side: "HOME", type: "YELLOW" }),
  ];
  assert.deepEqual(score(events), { home: 2, away: 1 });
});

test("result: win, league draw, extra time note", () => {
  const win = matchResult([ev({ side: "AWAY", type: "GOAL" })], { knockout: false });
  assert.ok(!("error" in win));
  assert.equal(win.winner, "AWAY");
  assert.equal(win.outcome, "DECIDED");

  const draw = matchResult([], { knockout: false });
  assert.ok(!("error" in draw));
  assert.equal(draw.outcome, "DRAW");
  assert.equal(draw.winner, null);

  const aet = matchResult([ev({ side: "HOME", type: "GOAL", minute: 105 })], { knockout: true, extraTime: true });
  assert.ok(!("error" in aet));
  assert.equal(aet.resultNote, "won after extra time");
});

test("result: knockout draw needs a decisive shootout", () => {
  const goals = [ev({ side: "HOME", type: "GOAL" }), ev({ side: "AWAY", type: "GOAL" })];
  assert.ok("error" in matchResult(goals, { knockout: true }));
  assert.ok("error" in matchResult(goals, { knockout: true, pensHome: 3, pensAway: 3 }));
  const r = matchResult(goals, { knockout: true, pensHome: 3, pensAway: 4 });
  assert.ok(!("error" in r));
  assert.equal(r.winner, "AWAY");
  assert.equal(r.scoreHome, 1);
  assert.equal(r.resultNote, "won 4-3 on penalties");
});

test("second yellow is a sending-off; straight red too", () => {
  const events = [
    ev({ side: "HOME", type: "YELLOW", playerId: "a" }),
    ev({ side: "HOME", type: "YELLOW", playerId: "b" }),
    ev({ side: "HOME", type: "YELLOW", playerId: "a" }),
    ev({ side: "AWAY", type: "RED", playerId: "c" }),
  ];
  assert.deepEqual([...sentOff(events)].sort(), ["a", "c"]);
});

test("subs used vs limit", () => {
  const events = [ev({ side: "HOME", type: "SUB" }), ev({ side: "HOME", type: "SUB" }), ev({ side: "AWAY", type: "SUB" })];
  assert.equal(subsUsed(events, "HOME"), 2);
  assert.equal(canSub(events, "HOME", 2), false);
  assert.equal(canSub(events, "AWAY", 2), true);
  assert.equal(canSub(events, "HOME", null), true);
});

test("player totals: own goals excluded, assists, reds per match", () => {
  const m1 = [
    ev({ side: "HOME", type: "GOAL", playerId: "a", relatedPlayerId: "b" }),
    ev({ side: "HOME", type: "PENALTY_GOAL", playerId: "a" }),
    ev({ side: "AWAY", type: "OWN_GOAL", playerId: "a" }),
    ev({ side: "HOME", type: "YELLOW", playerId: "b" }),
  ];
  const m2 = [
    ev({ side: "HOME", type: "YELLOW", playerId: "b" }), // one per match - no red
    ev({ side: "HOME", type: "YELLOW", playerId: "a" }),
    ev({ side: "HOME", type: "YELLOW", playerId: "a" }),
  ];
  const t = playerTotals([m1, m2]);
  assert.deepEqual(t.get("a"), { goals: 2, ownGoals: 1, assists: 0, yellows: 2, reds: 1 });
  assert.deepEqual(t.get("b"), { goals: 0, ownGoals: 0, assists: 1, yellows: 2, reds: 0 });
});

test("goals by 15-minute bucket", () => {
  const events = [0, 15, 16, 45, 46, 90, 93, 120].map((minute) => ev({ side: "HOME", type: "GOAL", minute }));
  events.push(ev({ side: "HOME", type: "GOAL" })); // no minute: skipped
  events.push(ev({ side: "HOME", type: "YELLOW", minute: 10 }));
  assert.deepEqual(
    goalsByBucket(events).map((b) => b.goals),
    [2, 1, 1, 1, 0, 1, 2],
  );
});
