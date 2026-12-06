import { test } from "node:test";
import assert from "node:assert/strict";
import { brPoints, brTable, brProgression, brStandings, validateBrEntries } from "./points";

const cfg = { placementPoints: [10, 6, 5, 4, 3, 2, 1, 1], killPoints: 1 };

test("points: placement + kills - penalty, beyond the table scores 0", () => {
  assert.equal(brPoints(cfg, { placement: 1, kills: 7, penalty: 0 }), 17);
  assert.equal(brPoints(cfg, { placement: 15, kills: 3, penalty: 0 }), 3);
  assert.equal(brPoints(cfg, { placement: 2, kills: 0, penalty: 2 }), 4);
});

test("table ties broken by chicken dinners", () => {
  const t = brTable(
    [
      { matchNumber: 1, teamId: "a", placement: 1, kills: 0, penalty: 0 }, // 10
      { matchNumber: 1, teamId: "b", placement: 2, kills: 4, penalty: 0 }, // 10
    ],
    cfg,
    ["a", "b"],
  );
  assert.deepEqual(t.map((r) => r.teamId), ["a", "b"]);
  assert.equal(t[0].wins, 1);
});

test("unplayed (null placement) rows don't count", () => {
  const t = brTable([{ matchNumber: 1, teamId: "a", placement: null, kills: 3, penalty: 0 }], cfg, ["a"]);
  assert.equal(t[0].played, 0);
  assert.equal(t[0].total, 0);
});

test("progression is cumulative", () => {
  const p = brProgression(
    [
      { matchNumber: 1, teamId: "a", placement: 1, kills: 2, penalty: 0 },
      { matchNumber: 2, teamId: "a", placement: 3, kills: 1, penalty: 0 },
    ],
    cfg,
  );
  assert.equal(p[1].totals.get("a"), 12 + 6);
});

test("standings fold point adjustments into the total", () => {
  const t = brStandings(
    [
      { matchNumber: 1, teamId: "a", placement: 1, kills: 0, penalty: 0 }, // 10
      { matchNumber: 1, teamId: "b", placement: 2, kills: 2, penalty: 0 }, // 8
    ],
    cfg,
    [
      { teamId: "a", pointsAdjust: -5 },
      { teamId: "b", pointsAdjust: 0 },
    ],
  );
  assert.deepEqual(t.map((r) => [r.teamId, r.total, r.adjust]), [["b", 8, 0], ["a", 5, -5]]);
});

test("result validation: unique placements in range, non-negative ints, gaps allowed", () => {
  const ok = (placement: number | null, kills = 0, penalty = 0) => ({ placement, kills, penalty });
  assert.equal(validateBrEntries([ok(1), ok(3), ok(null)], 3), null);
  assert.match(validateBrEntries([ok(1), ok(1)], 3)!, /more than once/);
  assert.match(validateBrEntries([ok(4)], 3)!, /between 1 and 3/);
  assert.match(validateBrEntries([ok(0)], 3)!, /between/);
  assert.match(validateBrEntries([ok(1, -1)], 3)!, /Kills/);
  assert.match(validateBrEntries([ok(1, 0, 1.5)], 3)!, /Penalties/);
});
