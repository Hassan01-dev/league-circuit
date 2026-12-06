import { test } from "node:test";
import assert from "node:assert/strict";
import { leagueTable, type FixtureLike } from "./standings";

const P = { win: 3, draw: 1, loss: 0, noResult: 1 };
const fx = (h: string, a: string, sh: number, sa: number, extra: Partial<FixtureLike> = {}): FixtureLike => ({
  homeTeamId: h,
  awayTeamId: a,
  scoreHome: sh,
  scoreAway: sa,
  status: "COMPLETED",
  outcome: sh === sa ? "DRAW" : "DECIDED",
  winner: sh > sa ? "HOME" : sh < sa ? "AWAY" : null,
  ...extra,
});

test("points, goal difference and form", () => {
  const t = leagueTable([fx("a", "b", 2, 0), fx("b", "c", 1, 1), fx("c", "a", 3, 1)], ["a", "b", "c"], P);
  assert.deepEqual(
    t.map((r) => [r.teamId, r.points]),
    [
      ["c", 4],
      ["a", 3],
      ["b", 1],
    ],
  );
  assert.deepEqual(t.find((r) => r.teamId === "a")?.form, ["W", "L"]);
});

test("no result and point adjustments", () => {
  const t = leagueTable(
    [fx("a", "b", 0, 0, { outcome: "NO_RESULT" })],
    ["a", "b"],
    { win: 2, draw: 1, loss: 0, noResult: 1 },
    { adjust: new Map([["b", -2]]) },
  );
  assert.equal(t[0].teamId, "a");
  assert.equal(t[0].noResults, 1);
  assert.equal(t[1].points, -1);
});

test("tiebreak (e.g. NRR) beats goal difference", () => {
  const t = leagueTable([fx("a", "c", 1, 0), fx("b", "c", 5, 0)], ["a", "b", "c"], P, {
    tiebreak: new Map([["a", 1.2], ["b", 0.4]]),
  });
  assert.equal(t[0].teamId, "a");
});

test("unfinished fixtures are ignored", () => {
  const t = leagueTable([fx("a", "b", 3, 0, { status: "LIVE" })], ["a", "b"], P);
  assert.equal(t[0].played, 0);
});
