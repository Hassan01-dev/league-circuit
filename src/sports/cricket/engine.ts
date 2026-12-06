// Pure cricket engine: everything on a scorecard is derived from the ordered
// list of balls. No DB, no React - shared by the scorer pad, scorecard, stats and NRR.

export type Side = "HOME" | "AWAY";
export type Extra = "NONE" | "WIDE" | "NO_BALL" | "PENALTY" | "DEAD_BALL";
export type Wicket =
  | "BOWLED"
  | "CAUGHT"
  | "LBW"
  | "RUN_OUT"
  | "STUMPED"
  | "HIT_WICKET"
  | "RETIRED_HURT"
  | "RETIRED_OUT"
  | "OTHER";

export interface Ball {
  strikerId: string;
  nonStrikerId: string; // === strikerId when batting alone (last man stands)
  bowlerId: string;
  batRuns: number;
  boundary: boolean;
  extra: Extra;
  extraRuns: number;
  byes: number;
  legBye: boolean;
  wicket: Wicket | null;
  dismissedNonStriker: boolean;
  fielderId: string | null;
}

export interface Rules {
  ballsPerOver: number;
  overs: number;
  players: number; // batters available to this side
  wideRuns: number;
  noBallRuns: number;
  freeHit: boolean;
  lastManStands: boolean;
}

export const BOWLER_WICKETS: Wicket[] = ["BOWLED", "CAUGHT", "LBW", "STUMPED", "HIT_WICKET"];

export const isLegal = (b: Ball) => b.extra === "NONE";
export const isDelivery = (b: Ball) => b.extra === "NONE" || b.extra === "WIDE" || b.extra === "NO_BALL";
export const ballRuns = (b: Ball) => (b.extra === "DEAD_BALL" ? 0 : b.batRuns + b.extraRuns + b.byes);
export const bowlerRuns = (b: Ball) =>
  b.extra === "WIDE" || b.extra === "NO_BALL" ? b.batRuns + b.extraRuns : b.extra === "NONE" ? b.batRuns : 0;
export const isWicket = (w: Wicket | null) => !!w && w !== "RETIRED_HURT";
// runs the batters physically ran (decides who ends up on strike)
export const ranRuns = (b: Ball, wideRuns: number) =>
  (b.boundary ? 0 : b.batRuns) + b.byes + (b.extra === "WIDE" ? Math.max(0, b.extraRuns - wideRuns) : 0);

export const oversText = (legal: number, bpo: number) => `${Math.floor(legal / bpo)}.${legal % bpo}`.replace(/\.0$/, "");
export const rate = (runs: number, legal: number, bpo: number) => (legal ? (runs / legal) * bpo : 0);
export const allOutAt = (r: Pick<Rules, "players" | "lastManStands">) =>
  Math.max(1, r.lastManStands ? r.players : r.players - 1);

export interface Dismissal {
  wicket: Wicket;
  bowlerId: string;
  fielderId: string | null;
}

export interface BatRow {
  playerId: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  sr: number;
  out: Dismissal | null; // RETIRED_HURT here = not out, may come back
}

export interface BowlRow {
  playerId: string;
  balls: number;
  overs: string;
  maidens: number;
  runs: number;
  wickets: number;
  econ: number;
  wides: number;
  noBalls: number;
}

export interface Innings {
  runs: number;
  wickets: number;
  legal: number;
  overs: string;
  score: string; // "185/6 (19.4)"
  batting: BatRow[];
  didNotBat: string[];
  bowling: BowlRow[];
  extras: { b: number; lb: number; w: number; nb: number; p: number; total: number };
  fow: { wicket: number; runs: number; overs: string; playerId: string }[];
  partnerships: { a: string; b: string | null; runs: number; balls: number }[];
  perOver: { over: number; runs: number; wickets: number }[]; // over is 1-based
  worm: { over: number; runs: number; rr: number }[];
  thisOver: Ball[]; // current over, or the one just finished
  striker: string | null;
  nonStriker: string | null;
  alone: boolean; // last man stands: one batter, no non-striker
  bowler: string | null; // bowler of the over in progress
  needBowler: boolean; // innings start or over just ended
  lastOverBowler: string | null; // can't bowl the next over
  nextOver: number; // 0-based over the next ball belongs to
  freeHit: boolean;
  crr: number;
  target: number | null;
  need: number | null;
  ballsLeft: number;
  rrr: number | null;
  allOut: boolean;
  over: boolean;
  nrrBalls: number; // all out counts as the full quota
}

export function innings(balls: Ball[], rules: Rules, target: number | null = null, order: string[] = []): Innings {
  const bpo = rules.ballsPerOver;
  const bat = new Map<string, BatRow>();
  const bowl = new Map<string, BowlRow>();
  const extras = { b: 0, lb: 0, w: 0, nb: 0, p: 0, total: 0 };
  const fow: Innings["fow"] = [];
  const partnerships: Innings["partnerships"] = [];
  const overs: { runs: number; wickets: number; legal: number; bowlers: Set<string>; charged: number; balls: Ball[] }[] = [];
  let runs = 0;
  let wickets = 0;
  let legal = 0;
  let striker: string | null = null;
  let nonStriker: string | null = null;
  let alone = false;
  let freeHit = false;
  let lastDelivery: Ball | null = null;
  let lastDeliveryEndedOver = false;

  const batter = (id: string) => {
    let r = bat.get(id);
    if (!r) bat.set(id, (r = { playerId: id, runs: 0, balls: 0, fours: 0, sixes: 0, sr: 0, out: null }));
    if (r.out?.wicket === "RETIRED_HURT") r.out = null; // came back
    return r;
  };
  const bowler = (id: string) => {
    let r = bowl.get(id);
    if (!r) bowl.set(id, (r = { playerId: id, balls: 0, overs: "0", maidens: 0, runs: 0, wickets: 0, econ: 0, wides: 0, noBalls: 0 }));
    return r;
  };

  for (const b of balls) {
    const isAlone = b.nonStrikerId === b.strikerId;
    const s = batter(b.strikerId);
    if (!isAlone) batter(b.nonStrikerId);

    // partnership = consecutive balls with the same pair at the crease
    const pa = partnerships.at(-1);
    const pair = isAlone ? [b.strikerId, null] : [b.strikerId, b.nonStrikerId];
    if (!pa || !(pair.includes(pa.a) && pair.includes(pa.b))) {
      partnerships.push({ a: pair[0]!, b: pair[1], runs: 0, balls: 0 });
    }
    const p = partnerships.at(-1)!;

    const r = ballRuns(b);
    runs += r;
    p.runs += r;
    const overIdx = Math.floor(legal / bpo);
    const o = (overs[overIdx] ??= { runs: 0, wickets: 0, legal: 0, bowlers: new Set(), charged: 0, balls: [] });
    o.runs += r;
    o.balls.push(b);

    if (b.extra !== "DEAD_BALL") {
      if (b.extra === "WIDE") extras.w += b.extraRuns;
      if (b.extra === "NO_BALL") extras.nb += b.extraRuns;
      if (b.extra === "PENALTY") extras.p += b.extraRuns;
      if (b.legBye) extras.lb += b.byes;
      else extras.b += b.byes;
      s.runs += b.batRuns;
      if (b.boundary && b.batRuns === 4) s.fours++;
      if (b.boundary && b.batRuns === 6) s.sixes++;
    }
    if (b.extra === "NONE" || b.extra === "NO_BALL") s.balls++;

    if (isDelivery(b)) {
      const bw = bowler(b.bowlerId);
      bw.runs += bowlerRuns(b);
      o.charged += bowlerRuns(b);
      o.bowlers.add(b.bowlerId);
      if (b.extra === "WIDE") bw.wides++;
      if (b.extra === "NO_BALL") bw.noBalls++;
      if (isLegal(b)) {
        bw.balls++;
        legal++;
        p.balls++;
        o.legal++;
      }
      if (b.wicket && BOWLER_WICKETS.includes(b.wicket)) bw.wickets++;
      // free hit: after a no-ball, and carries over a wide/no-ball on the free hit
      freeHit = rules.freeHit && (b.extra === "NO_BALL" || (freeHit && b.extra === "WIDE"));
      lastDelivery = b;
      lastDeliveryEndedOver = isLegal(b) && legal % bpo === 0;
    }

    // who's where after the ball
    let st: string | null = b.strikerId;
    let ns: string | null = isAlone ? null : b.nonStrikerId;
    if (!isAlone && b.extra !== "DEAD_BALL" && ranRuns(b, rules.wideRuns) % 2 === 1) [st, ns] = [ns, st];
    if (b.wicket) {
      const outId = b.dismissedNonStriker ? b.nonStrikerId : b.strikerId;
      bat.get(outId)!.out = { wicket: b.wicket, bowlerId: b.bowlerId, fielderId: b.fielderId };
      if (st === outId) st = null;
      if (ns === outId) ns = null;
      if (isWicket(b.wicket)) {
        wickets++;
        o.wickets++;
        fow.push({ wicket: wickets, runs, overs: oversText(legal, bpo), playerId: outId });
      }
    }
    if (!isAlone && isDelivery(b) && lastDeliveryEndedOver) [st, ns] = [ns, st];
    striker = st;
    nonStriker = ns;
    alone = isAlone;
  }

  const maxBalls = rules.overs * bpo;
  const allOut = wickets >= allOutAt(rules);
  const over = legal >= maxBalls || allOut || (target != null && runs >= target);
  // last man stands: the survivor bats on alone, always on strike
  if (rules.lastManStands && wickets === rules.players - 1 && !over) {
    striker = striker ?? nonStriker;
    nonStriker = null;
    alone = true;
  } else alone = false;

  const maidens = new Map<string, number>();
  for (const o of overs) {
    if (o.legal === bpo && o.charged === 0 && o.bowlers.size === 1) {
      const id = [...o.bowlers][0];
      maidens.set(id, (maidens.get(id) ?? 0) + 1);
    }
  }
  const bowling = [...bowl.values()].map((r) => ({
    ...r,
    overs: oversText(r.balls, bpo),
    maidens: maidens.get(r.playerId) ?? 0,
    econ: rate(r.runs, r.balls, bpo),
  }));

  const batting = [...bat.values()].map((r) => ({ ...r, sr: r.balls ? (r.runs / r.balls) * 100 : 0 }));
  let cum = 0;
  const perOver = overs.map((o, i) => ({ over: i + 1, runs: o.runs, wickets: o.wickets }));
  const worm = overs.map((o, i) => {
    cum += o.runs;
    return { over: i + 1, runs: cum, rr: rate(cum, i * bpo + o.legal, bpo) };
  });
  const needBowler = !lastDelivery || lastDeliveryEndedOver;
  const ballsLeft = Math.max(0, maxBalls - legal);
  const need = target != null ? Math.max(0, target - runs) : null;
  extras.total = extras.b + extras.lb + extras.w + extras.nb + extras.p;

  return {
    runs,
    wickets,
    legal,
    overs: oversText(legal, bpo),
    score: `${runs}/${wickets} (${oversText(legal, bpo)})`,
    batting,
    didNotBat: order.filter((id) => !bat.has(id)),
    bowling,
    extras,
    fow,
    partnerships,
    perOver,
    worm,
    thisOver: overs.at(-1)?.balls ?? [],
    striker,
    nonStriker,
    alone,
    bowler: needBowler ? null : (lastDelivery as Ball | null)?.bowlerId ?? null,
    needBowler,
    lastOverBowler: lastDeliveryEndedOver ? (lastDelivery as Ball | null)?.bowlerId ?? null : null,
    nextOver: Math.floor(legal / bpo),
    freeHit,
    crr: rate(runs, legal, bpo),
    target,
    need,
    ballsLeft,
    rrr: need != null && ballsLeft ? (need / ballsLeft) * bpo : null,
    allOut,
    over,
    nrrBalls: allOut ? maxBalls : legal,
  };
}

// "1", "•", "4", "Wd", "3Wd", "Nb", "5Nb", "2Lb", "W", "1W"
export function ballLabel(b: Ball, wideRuns = 1): string {
  if (b.extra === "DEAD_BALL") return b.wicket ? (b.wicket === "RETIRED_HURT" ? "RH" : "RO") : "DB";
  if (b.extra === "PENALTY") return `${b.extraRuns}P`;
  let t: string;
  if (b.extra === "WIDE") t = b.extraRuns > wideRuns ? `${b.extraRuns}Wd` : "Wd";
  else if (b.extra === "NO_BALL") t = b.batRuns + b.byes ? `${b.batRuns + b.byes}Nb` : "Nb";
  else if (b.byes) t = `${b.byes}${b.legBye ? "Lb" : "B"}`;
  else t = b.batRuns ? String(b.batRuns) : "•";
  if (isWicket(b.wicket)) return t === "•" ? "W" : `${t} W`;
  return t;
}

export function dismissalText(out: Dismissal | null, name: (id: string) => string): string {
  if (!out) return "not out";
  const b = name(out.bowlerId);
  const f = out.fielderId ? name(out.fielderId) : null;
  switch (out.wicket) {
    case "BOWLED":
      return `b ${b}`;
    case "CAUGHT":
      return out.fielderId === out.bowlerId ? `c & b ${b}` : `c ${f ?? "?"} b ${b}`;
    case "LBW":
      return `lbw b ${b}`;
    case "RUN_OUT":
      return f ? `run out (${f})` : "run out";
    case "STUMPED":
      return `st ${f ?? "?"} b ${b}`;
    case "HIT_WICKET":
      return `hit wicket b ${b}`;
    case "RETIRED_HURT":
      return "retired hurt";
    case "RETIRED_OUT":
      return "retired out";
    default:
      return "out";
  }
}

// ---------- match ----------

export interface InningsIn {
  number: number;
  battingSide: Side;
  isSuperOver: boolean;
  balls: Ball[];
}

export interface MatchIn {
  innings: InningsIn[];
  rules: Omit<Rules, "players">; // overs = match overs (reduced or default)
  players: Record<Side, number>;
  order?: Record<Side, string[]>;
  firstBatting: Side | null; // null until the toss is in
  superOverOnTie: boolean;
}

export interface MatchResult {
  winner: Side | null;
  outcome: "DECIDED" | "DRAW";
  note: string;
}

export interface MatchState {
  innings: (InningsIn & { card: Innings })[];
  current: { number: number; battingSide: Side; isSuperOver: boolean; card: Innings } | null;
  result: MatchResult | null;
}

export const other = (s: Side): Side => (s === "HOME" ? "AWAY" : "HOME");
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

export function matchState(m: MatchIn): MatchState {
  const out: MatchState = { innings: [], current: null, result: null };
  if (!m.firstBatting) return out;
  const byNumber = new Map(m.innings.map((i) => [i.number, i]));

  // pair 0 = the match; pairs 1+ = super overs, team batting second bats first
  for (let pair = 0; pair < 20; pair++) {
    const first = pair % 2 === 0 ? m.firstBatting : other(m.firstBatting);
    const sides: Side[] = [first, other(first)];
    const cards: Innings[] = [];
    for (let k = 0; k < 2; k++) {
      const number = pair * 2 + k + 1;
      const side = sides[k];
      const isSuperOver = pair > 0;
      const rules: Rules = isSuperOver
        ? { ...m.rules, overs: 1, players: 3, lastManStands: false }
        : { ...m.rules, players: m.players[side] };
      const target = k === 1 ? cards[0].runs + 1 : null;
      const balls = byNumber.get(number)?.balls ?? [];
      const card = innings(balls, rules, target, m.order?.[side]);
      cards.push(card);
      if (byNumber.has(number)) out.innings.push({ number, battingSide: side, isSuperOver, balls, card });
      if (!card.over) {
        out.current = { number, battingSide: side, isSuperOver, card };
        return out;
      }
    }
    const [a, b] = cards;
    if (b.runs > a.runs) {
      const margin = allOutAt({ players: pair ? 3 : m.players[sides[1]], lastManStands: pair ? false : m.rules.lastManStands }) - b.wickets;
      out.result = { winner: sides[1], outcome: "DECIDED", note: pair ? "won the super over" : `won by ${plural(margin, "wicket")}` };
      return out;
    }
    if (a.runs > b.runs) {
      out.result = { winner: sides[0], outcome: "DECIDED", note: pair ? "won the super over" : `won by ${plural(a.runs - b.runs, "run")}` };
      return out;
    }
    if (!m.superOverOnTie) {
      out.result = { winner: null, outcome: "DRAW", note: "Match tied" };
      return out;
    }
  }
  return out;
}

// ---------- net run rate ----------

export interface NrrTally {
  runsFor: number;
  ballsFor: number;
  runsAgainst: number;
  ballsAgainst: number;
}

export function netRunRate(t: NrrTally, bpo: number): number {
  const f = t.ballsFor ? (t.runsFor / t.ballsFor) * bpo : 0;
  const a = t.ballsAgainst ? (t.runsAgainst / t.ballsAgainst) * bpo : 0;
  return f - a;
}
