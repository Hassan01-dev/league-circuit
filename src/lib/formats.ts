// Pure pairing/bracket math - no DB access. src/lib/tournament/generate.ts
// turns these into Fixture rows.

export type Pair = [string, string]; // [home, away] team ids

// ---- round robin (circle method) ----

export function roundRobinRounds(teamIds: string[]): Pair[][] {
  const teams = [...teamIds];
  if (teams.length < 2) return [];
  if (teams.length % 2) teams.push("");
  const n = teams.length;
  const rounds: Pair[][] = [];
  for (let r = 0; r < n - 1; r++) {
    const pairs: Pair[] = [];
    for (let i = 0; i < n / 2; i++) {
      const a = teams[i];
      const b = teams[n - 1 - i];
      if (a && b) pairs.push([a, b]);
    }
    rounds.push(pairs);
    teams.splice(1, 0, teams.pop()!);
  }
  return rounds;
}

// ---- elimination brackets ----

export function bracketSize(n: number) {
  return Math.pow(2, Math.ceil(Math.log2(Math.max(2, n))));
}

// seed numbers (1-based) in bracket-position order, e.g. size 8 -> [1,8,4,5,2,7,3,6]
export function seedOrder(size: number): number[] {
  let arr = [1];
  while (arr.length < size) {
    const next = arr.length * 2 + 1;
    arr = arr.flatMap((s) => [s, next - s]);
  }
  return arr;
}

export interface BracketMatch {
  key: string; // stable local key
  round: number;
  position: number;
  bracket: "UPPER" | "LOWER" | "GRAND_FINAL" | null;
  label?: string;
  // initial participants by slot (1|2) for round 1; undefined = TBD/bye
  slots?: { slot: number; teamId: string }[];
  winnerNextKey?: string;
  winnerNextSlot?: number;
  loserNextKey?: string;
  loserNextSlot?: number;
}

// teamIds must be ordered by seed (best first)
export function singleElimination(teamIds: string[], withBracketSide = false, thirdPlace = false): BracketMatch[] {
  const size = bracketSize(teamIds.length);
  const order = seedOrder(size);
  const rounds = Math.log2(size);
  const matches: BracketMatch[] = [];
  for (let r = 1; r <= rounds; r++) {
    const count = size / Math.pow(2, r);
    for (let p = 0; p < count; p++) {
      const m: BracketMatch = {
        key: `U${r}-${p}`,
        round: r,
        position: p,
        bracket: withBracketSide ? "UPPER" : null,
      };
      if (r < rounds) {
        m.winnerNextKey = `U${r + 1}-${Math.floor(p / 2)}`;
        m.winnerNextSlot = (p % 2) + 1;
      }
      if (r === 1) {
        m.slots = [];
        for (const slot of [1, 2]) {
          const seed = order[p * 2 + slot - 1];
          const teamId = teamIds[seed - 1];
          if (teamId) m.slots.push({ slot, teamId });
        }
      }
      if (!withBracketSide) m.label = roundLabel(rounds - r, p);
      matches.push(m);
    }
  }
  if (thirdPlace && rounds >= 2) {
    for (const m of matches) {
      if (m.round === rounds - 1) {
        m.loserNextKey = "3P";
        m.loserNextSlot = (m.position % 2) + 1;
      }
    }
    matches.push({ key: "3P", round: rounds, position: 1, bracket: null, label: "Third place" });
  }
  return matches;
}

function roundLabel(fromFinal: number, p: number) {
  if (fromFinal === 0) return "Final";
  if (fromFinal === 1) return `Semi-final ${p + 1}`;
  if (fromFinal === 2) return `Quarter-final ${p + 1}`;
  return undefined;
}

// "stairs": seeds best first. Bottom two play; each winner meets the next seed up,
// and the top seed waits in the final. n teams -> n-1 fixtures, one per round.
export function ladder(teamIds: string[]): BracketMatch[] {
  const n = teamIds.length;
  const matches: BracketMatch[] = [];
  for (let r = 1; r <= n - 1; r++) {
    const waiting = teamIds[n - 1 - r]; // the seed that enters this round
    const m: BracketMatch = {
      key: `S${r}`,
      round: r,
      position: 0,
      bracket: null,
      label: r === n - 1 ? "Final" : `Step ${r}`,
      slots: r === 1 ? [{ slot: 1, teamId: waiting }, { slot: 2, teamId: teamIds[n - 1] }] : [{ slot: 1, teamId: waiting }],
    };
    if (r < n - 1) {
      m.winnerNextKey = `S${r + 1}`;
      m.winnerNextSlot = 2;
    }
    matches.push(m);
  }
  return matches;
}

export function doubleElimination(teamIds: string[]): BracketMatch[] {
  const size = bracketSize(teamIds.length);
  const k = Math.log2(size);
  const matches = singleElimination(teamIds, true);

  // lower bracket: rounds 1..2k-2, alternating minor (LB vs LB) and major (LB vs UB losers)
  for (let r = 1; r <= 2 * k - 2; r++) {
    const count = size / Math.pow(2, Math.ceil(r / 2) + 1);
    for (let p = 0; p < count; p++) {
      const m: BracketMatch = { key: `L${r}-${p}`, round: r, position: p, bracket: "LOWER" };
      if (r < 2 * k - 2) {
        const isMinor = r % 2 === 1;
        m.winnerNextKey = isMinor ? `L${r + 1}-${p}` : `L${r + 1}-${Math.floor(p / 2)}`;
        m.winnerNextSlot = isMinor ? 2 : (p % 2) + 1;
      } else {
        m.winnerNextKey = "GF";
        m.winnerNextSlot = 2;
      }
      matches.push(m);
    }
  }

  // wire UB losers into LB
  for (const m of matches) {
    if (m.bracket !== "UPPER") continue;
    if (m.round === 1) {
      // ponytail: straight mapping (no half-swap to avoid rematches); fine for club-level events
      m.loserNextKey = k === 1 ? "GF" : `L1-${Math.floor(m.position / 2)}`;
      m.loserNextSlot = k === 1 ? 2 : (m.position % 2) + 1;
    } else {
      m.loserNextKey = `L${2 * (m.round - 1)}-${m.position}`;
      m.loserNextSlot = 1;
    }
    if (m.round === k) {
      m.winnerNextKey = "GF";
      m.winnerNextSlot = 1;
    }
  }

  matches.push({ key: "GF", round: 2 * k - 1, position: 0, bracket: "GRAND_FINAL" });
  return matches;
}

// ---- swiss ----

// pair by current standing, avoiding rematches greedily
export function swissPairings(
  rankedTeamIds: string[], // best first
  played: Set<string>, // "idA|idB" sorted keys
): Pair[] {
  const pool = [...rankedTeamIds];
  const pairs: Pair[] = [];
  while (pool.length > 1) {
    const a = pool.shift()!;
    let idx = pool.findIndex((b) => !played.has(pairKey(a, b)));
    if (idx === -1) idx = 0; // everyone already played: allow rematch
    pairs.push([a, pool.splice(idx, 1)[0]]);
  }
  return pairs; // odd team out gets a bye (caller decides)
}

export function pairKey(a: string, b: string) {
  return [a, b].sort().join("|");
}
