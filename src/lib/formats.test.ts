import { test } from "node:test";
import assert from "node:assert/strict";
import {
  roundRobinRounds,
  singleElimination,
  doubleElimination,
  swissPairings,
  pairKey,
  ladder,
  seedOrder,
} from "./formats";

test("round robin: everyone plays everyone once", () => {
  const ids = ["a", "b", "c", "d", "e"]; // odd count -> byes
  const rounds = roundRobinRounds(ids);
  const seen = new Set<string>();
  for (const pairs of rounds)
    for (const [a, b] of pairs) {
      const k = pairKey(a, b);
      assert.ok(!seen.has(k), `rematch ${k}`);
      seen.add(k);
    }
  assert.equal(seen.size, (5 * 4) / 2);
});

test("seed order keeps 1 and 2 apart", () => {
  const order = seedOrder(8);
  assert.equal(order.length, 8);
  assert.equal(order[0], 1);
  assert.equal(order[order.length - 1] % 2, 0); // seed 2 side ends the bracket
  assert.ok(order.indexOf(1) < 4 && order.indexOf(2) >= 4);
});

test("single elim: 6 teams -> size-8 bracket with 2 byes, wired to the final", () => {
  const ms = singleElimination(["s1", "s2", "s3", "s4", "s5", "s6"]);
  assert.equal(ms.length, 4 + 2 + 1);
  const r1 = ms.filter((m) => m.round === 1);
  const filled = r1.flatMap((m) => m.slots ?? []);
  assert.equal(filled.length, 6);
  const byes = r1.filter((m) => (m.slots ?? []).length === 1);
  assert.equal(byes.length, 2); // seeds 1 and 2 sit out
  for (const m of r1) assert.ok(m.winnerNextKey?.startsWith("U2-"));
  const final = ms.find((m) => m.round === 3)!;
  assert.equal(final.winnerNextKey, undefined);
});

test("double elim: 8 teams -> 7 UB + 6 LB + 1 GF, every loser lands somewhere", () => {
  const ms = doubleElimination(["a", "b", "c", "d", "e", "f", "g", "h"]);
  assert.equal(ms.filter((m) => m.bracket === "UPPER").length, 7);
  assert.equal(ms.filter((m) => m.bracket === "LOWER").length, 6);
  assert.equal(ms.filter((m) => m.bracket === "GRAND_FINAL").length, 1);
  const keys = new Set(ms.map((m) => m.key));
  for (const m of ms) {
    if (m.winnerNextKey) assert.ok(keys.has(m.winnerNextKey), `missing ${m.winnerNextKey}`);
    if (m.loserNextKey) assert.ok(keys.has(m.loserNextKey), `missing ${m.loserNextKey}`);
    if (m.bracket === "UPPER") assert.ok(m.loserNextKey, `UB ${m.key} loser goes nowhere`);
  }
  // GF gets exactly one winner-feed from UPPER and one from LOWER
  const gfFeeds = ms.filter((m) => m.winnerNextKey === "GF");
  assert.deepEqual(gfFeeds.map((m) => m.bracket).sort(), ["LOWER", "UPPER"]);
  // each LB slot is fed at most once
  const slotFeeds = new Map<string, number>();
  for (const m of ms) {
    for (const [key, slot] of [
      [m.winnerNextKey, m.winnerNextSlot],
      [m.loserNextKey, m.loserNextSlot],
    ] as const) {
      if (!key) continue;
      const sk = `${key}:${slot}`;
      slotFeeds.set(sk, (slotFeeds.get(sk) ?? 0) + 1);
      assert.ok(slotFeeds.get(sk)! <= 1, `slot ${sk} double-fed`);
    }
  }
});

test("swiss avoids rematches when possible", () => {
  const played = new Set([pairKey("a", "b"), pairKey("c", "d")]);
  const pairs = swissPairings(["a", "b", "c", "d"], played);
  for (const [x, y] of pairs) assert.ok(!played.has(pairKey(x, y)));
  assert.equal(pairs.length, 2);
});

test("ladder: bottom seeds start, top seed waits in the final", () => {
  const m = ladder(["s1", "s2", "s3", "s4"]);
  assert.equal(m.length, 3);
  assert.deepEqual(m[0].slots?.map((x) => x.teamId), ["s3", "s4"]);
  assert.equal(m[0].winnerNextKey, "S2");
  assert.deepEqual(m[2].slots?.map((x) => x.teamId), ["s1"]);
  assert.equal(m[2].label, "Final");
});

test("single elim with third place: semi losers feed the bronze match", () => {
  const m = singleElimination(["a", "b", "c", "d"], false, true);
  const semis = m.filter((x) => x.round === 1);
  assert.ok(semis.every((x) => x.loserNextKey === "3P"));
  assert.deepEqual(semis.map((x) => x.loserNextSlot).sort(), [1, 2]);
  assert.equal(m.find((x) => x.round === 2 && x.position === 0)?.label, "Final");
});
