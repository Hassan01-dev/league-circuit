// Pure football maths: no Prisma, no React. Everything derives from event rows.

export type Side = "HOME" | "AWAY";
export type EventType = "GOAL" | "PENALTY_GOAL" | "OWN_GOAL" | "PENALTY_MISS" | "YELLOW" | "RED" | "SUB";

export interface Ev {
  side: Side;
  type: EventType;
  minute: number | null;
  playerId: string | null;
  relatedPlayerId: string | null; // assist, or player subbed off
}

export const GOAL_TYPES: EventType[] = ["GOAL", "PENALTY_GOAL", "OWN_GOAL"];
export const isGoal = (e: Pick<Ev, "type">) => GOAL_TYPES.includes(e.type);
export const other = (s: Side): Side => (s === "HOME" ? "AWAY" : "HOME");

// OWN_GOAL rows already carry the credited side, so every goal counts for `side`
export function score(events: Ev[]) {
  const goals = events.filter(isGoal);
  return { home: goals.filter((e) => e.side === "HOME").length, away: goals.filter((e) => e.side === "AWAY").length };
}

export type MatchResult =
  | { error: string }
  | {
      scoreHome: number;
      scoreAway: number;
      outcome: "DECIDED" | "DRAW";
      winner: Side | null;
      resultNote: string | null;
    };

export function matchResult(
  events: Ev[],
  o: { knockout: boolean; extraTime?: boolean; pensHome?: number | null; pensAway?: number | null },
): MatchResult {
  const { home, away } = score(events);
  const base = { scoreHome: home, scoreAway: away };
  if (home !== away) {
    return {
      ...base,
      outcome: "DECIDED",
      winner: home > away ? "HOME" : "AWAY",
      resultNote: o.extraTime ? "won after extra time" : null,
    };
  }
  if (!o.knockout) return { ...base, outcome: "DRAW", winner: null, resultNote: null };
  const ph = o.pensHome;
  const pa = o.pensAway;
  if (ph == null || pa == null) return { error: "Level in a knockout - enter the penalty shootout." };
  if (ph < 0 || pa < 0) return { error: "Penalty scores can't be negative." };
  if (ph === pa) return { error: "A penalty shootout can't end level." };
  return {
    ...base,
    outcome: "DECIDED",
    winner: ph > pa ? "HOME" : "AWAY",
    resultNote: `won ${Math.max(ph, pa)}-${Math.min(ph, pa)} on penalties`,
  };
}

// straight red or a second yellow
export function sentOff(events: Ev[]): Set<string> {
  const yellows = new Map<string, number>();
  const out = new Set<string>();
  for (const e of events) {
    if (!e.playerId) continue;
    if (e.type === "RED") out.add(e.playerId);
    if (e.type === "YELLOW") {
      const n = (yellows.get(e.playerId) ?? 0) + 1;
      yellows.set(e.playerId, n);
      if (n >= 2) out.add(e.playerId);
    }
  }
  return out;
}

export function subsUsed(events: Ev[], side: Side) {
  return events.filter((e) => e.type === "SUB" && e.side === side).length;
}

export function canSub(events: Ev[], side: Side, maxSubs: number | null | undefined) {
  return maxSubs == null || subsUsed(events, side) < maxSubs;
}

export interface PlayerTotals {
  goals: number; // own goals excluded
  ownGoals: number;
  assists: number;
  yellows: number;
  reds: number; // sendings-off: straight red or second yellow
}

// one array of events per fixture (a second yellow is per match)
export function playerTotals(fixtures: Ev[][]): Map<string, PlayerTotals> {
  const m = new Map<string, PlayerTotals>();
  const get = (id: string) => {
    let t = m.get(id);
    if (!t) m.set(id, (t = { goals: 0, ownGoals: 0, assists: 0, yellows: 0, reds: 0 }));
    return t;
  };
  for (const events of fixtures) {
    for (const e of events) {
      if (e.type === "GOAL" || e.type === "PENALTY_GOAL") {
        if (e.playerId) get(e.playerId).goals++;
        if (e.relatedPlayerId) get(e.relatedPlayerId).assists++;
      }
      if (e.type === "OWN_GOAL" && e.playerId) get(e.playerId).ownGoals++;
      if (e.type === "YELLOW" && e.playerId) get(e.playerId).yellows++;
    }
    for (const id of sentOff(events)) get(id).reds++;
  }
  return m;
}

export const BUCKETS = ["0-15", "16-30", "31-45", "46-60", "61-75", "76-90", "90+"] as const;

export function bucketOf(minute: number) {
  return BUCKETS[Math.min(6, Math.max(0, Math.ceil(minute / 15) - 1))];
}

// goals by 15-minute window; goals with no minute are skipped
export function goalsByBucket(events: Ev[]) {
  const counts = Object.fromEntries(BUCKETS.map((b) => [b, 0])) as Record<(typeof BUCKETS)[number], number>;
  for (const e of events) if (isGoal(e) && e.minute != null) counts[bucketOf(e.minute)]++;
  return BUCKETS.map((label) => ({ label, goals: counts[label] }));
}
