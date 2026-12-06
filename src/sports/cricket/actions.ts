"use server";

import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { fixtureAccess } from "@/lib/access";
import { revalidateTournament } from "@/lib/revalidate";
import { completeFixture, reopenFixture, saveLiveScore } from "@/lib/tournament/results";
import type { ActionState } from "@/lib/form";
import { BOWLER_WICKETS, other, type Innings, type Side } from "./engine";
import { loadCricket, rollup, type CricketCtx } from "./data";

const NO = "You can't score this fixture.";
const SideZ = z.enum(["HOME", "AWAY"]);
const Id = z.uuid();

async function guard(fixtureId: string) {
  const a = await fixtureAccess(fixtureId, "SCORER");
  if (!a) return null;
  const ctx = await loadCricket(fixtureId);
  return ctx ? { a, ctx } : null;
}

// after every write: close finished innings, push the header score, finish the match
async function sync(fixtureId: string, t: { id: string; slug: string }): Promise<ActionState> {
  const ctx = (await loadCricket(fixtureId))!;
  for (const r of ctx.rows) {
    const over = ctx.state.innings.find((i) => i.number === r.number)?.card.over ?? false;
    if (r.closed !== over) await prisma.cricketInnings.update({ where: { id: r.id }, data: { closed: over } });
  }
  let res: ActionState = { ok: true };
  if (ctx.state.result && ctx.f.status !== "COMPLETED") res = await finishWith(ctx);
  else await saveLiveScore(fixtureId, rollup(ctx));
  revalidateTournament(t.id, t.slug);
  return res;
}

async function finishWith(ctx: CricketCtx) {
  const r = ctx.state.result!;
  return completeFixture(ctx.f.id, { ...rollup(ctx), outcome: r.outcome, winner: r.winner, resultNote: r.note });
}

const Setup = z.object({
  tossWinner: SideZ,
  tossDecision: z.enum(["BAT", "BOWL"]),
  overs: z.number().int().min(1).max(200).nullable(),
  lineups: z.object({ HOME: z.array(Id).max(40), AWAY: z.array(Id).max(40) }),
});

export async function setupMatch(fixtureId: string, input: z.infer<typeof Setup>): Promise<ActionState> {
  const g = await guard(fixtureId);
  if (!g) return { error: NO };
  const p = Setup.safeParse(input);
  if (!p.success) return { error: "Check the toss and overs." };
  const { ctx, a } = g;
  if (ctx.rows.some((r) => r.balls.length)) return { error: "The match has started - undo every ball to change the toss or XI." };
  for (const side of ["HOME", "AWAY"] as const) {
    const roster = new Set(((side === "HOME" ? ctx.f.homeTeam : ctx.f.awayTeam)?.roster ?? []).map((r) => r.playerId));
    const ids = p.data.lineups[side];
    if (new Set(ids).size !== ids.length || ids.some((id) => !roster.has(id))) return { error: "Playing XI must come from the team roster." };
    if (ids.length === 1) return { error: "Pick at least two players, or none to use the whole roster." };
  }
  await prisma.$transaction([
    prisma.cricketMatch.upsert({
      where: { fixtureId },
      create: { fixtureId, tossWinner: p.data.tossWinner, tossDecision: p.data.tossDecision, overs: p.data.overs },
      update: { tossWinner: p.data.tossWinner, tossDecision: p.data.tossDecision, overs: p.data.overs },
    }),
    prisma.cricketInnings.deleteMany({ where: { fixtureId } }),
    prisma.lineup.deleteMany({ where: { fixtureId } }),
    prisma.lineup.createMany({
      data: (["HOME", "AWAY"] as const).flatMap((side) =>
        p.data.lineups[side].map((playerId, i) => ({ fixtureId, playerId, side, starter: true, order: i + 1 })),
      ),
    }),
  ]);
  return sync(fixtureId, a.tournament);
}

const BallIn = z.object({
  seq: z.number().int().min(1),
  strikerId: Id,
  nonStrikerId: Id,
  bowlerId: Id,
  batRuns: z.number().int().min(0).max(7),
  boundary: z.boolean(),
  extra: z.enum(["NONE", "WIDE", "NO_BALL", "PENALTY", "DEAD_BALL"]),
  extraRuns: z.number().int().min(0).max(10),
  byes: z.number().int().min(0).max(7),
  legBye: z.boolean(),
  wicket: z.enum(["BOWLED", "CAUGHT", "LBW", "RUN_OUT", "STUMPED", "HIT_WICKET", "RETIRED_HURT", "RETIRED_OUT", "OTHER"]).nullable(),
  dismissedNonStriker: z.boolean(),
  fielderId: Id.nullable(),
});
export type BallInput = z.infer<typeof BallIn>;

export async function recordBall(fixtureId: string, input: BallInput): Promise<ActionState> {
  const g = await guard(fixtureId);
  if (!g) return { error: NO };
  const p = BallIn.safeParse(input);
  if (!p.success) return { error: "Invalid ball." };
  const b = p.data;
  const { ctx, a } = g;
  const cur = ctx.state.current;
  if (ctx.f.status === "COMPLETED") return { error: "Result is final - reopen it first." };
  if (!ctx.firstBatting) return { error: "Enter the toss first." };
  if (!cur) return { error: "The match is over." };
  if (!ctx.f.homeTeamId || !ctx.f.awayTeamId) return { error: "Both teams must be known first." };
  const row = ctx.rows.find((r) => r.number === cur.number);
  const nextSeq = (row?.balls.at(-1)?.seq ?? 0) + 1;
  if (b.seq !== nextSeq) return { error: "Out of sync - refreshed, check the last ball." };

  const err = validate(ctx, cur.battingSide, cur.card, b);
  if (err) return { error: err };

  const inningsId =
    row?.id ??
    (
      await prisma.cricketInnings.upsert({
        where: { fixtureId_number: { fixtureId, number: cur.number } },
        create: { fixtureId, number: cur.number, battingSide: cur.battingSide, isSuperOver: cur.isSuperOver },
        update: {},
      })
    ).id;
  try {
    const { seq, ...rest } = b;
    await prisma.cricketBall.create({ data: { ...rest, seq, inningsId, over: cur.card.nextOver, isFreeHit: cur.card.freeHit } });
  } catch {
    return { error: "That ball was already recorded." };
  }
  return sync(fixtureId, a.tournament);
}

function validate(ctx: CricketCtx, batting: Side, card: Innings, b: BallInput): string | null {
  const bat = new Set(ctx.players[batting].map((p) => p.id));
  const bowl = new Set(ctx.players[other(batting)].map((p) => p.id));
  const out = new Set(card.batting.filter((r) => r.out && r.out.wicket !== "RETIRED_HURT").map((r) => r.playerId));
  const s = ctx.settings;

  // batters
  if (card.alone) {
    if (b.strikerId !== card.striker || b.nonStrikerId !== b.strikerId) return "Last batter is on strike alone.";
  } else {
    if (b.strikerId === b.nonStrikerId) return "Striker and non-striker must differ.";
    const pair = [b.strikerId, b.nonStrikerId];
    for (const id of pair) if (!bat.has(id) || out.has(id)) return "Batters must be not-out players of the batting side.";
    for (const id of [card.striker, card.nonStriker]) if (id && !pair.includes(id)) return "A batter at the crease is missing.";
  }
  // bowler
  if (!bowl.has(b.bowlerId)) return "Bowler must be from the fielding side.";
  if (card.needBowler && card.lastOverBowler === b.bowlerId) return "Same bowler can't bowl two overs in a row.";
  if (!card.needBowler && card.bowler && card.bowler !== b.bowlerId) return "Finish the over with the same bowler.";
  if (b.fielderId && !bowl.has(b.fielderId)) return "Fielder must be from the fielding side.";

  // the shape of each kind of ball
  switch (b.extra) {
    case "NONE":
      if (b.extraRuns || (b.batRuns && b.byes)) return "Runs are either off the bat or byes.";
      break;
    case "WIDE":
      if (b.batRuns || b.byes || b.extraRuns < s.wideRuns) return "Wide: enter runs run as wides.";
      break;
    case "NO_BALL":
      if (b.extraRuns !== s.noBallRuns || (b.batRuns && b.byes)) return "No-ball: runs are off the bat or byes.";
      break;
    case "PENALTY":
      if (b.batRuns || b.byes || !b.extraRuns || b.wicket) return "Penalty: runs only.";
      break;
    case "DEAD_BALL":
      if (b.batRuns || b.byes || b.extraRuns || (b.wicket && !b.wicket.startsWith("RETIRED"))) return "Dead ball: no runs; only a retirement.";
  }
  if (b.boundary && ![4, 6].includes(b.batRuns)) return "Boundary is 4 or 6 off the bat.";
  if (b.legBye && !b.byes) return "Leg-byes need runs.";

  // dismissals
  if (b.wicket) {
    if (b.extra === "WIDE" && ["BOWLED", "CAUGHT", "LBW"].includes(b.wicket)) return "Can't be out that way off a wide.";
    if (b.extra === "NO_BALL" && BOWLER_WICKETS.includes(b.wicket)) return "Only run out off a no-ball.";
    if (card.freeHit && BOWLER_WICKETS.includes(b.wicket)) return "Free hit - only run out.";
    if (b.dismissedNonStriker && !["RUN_OUT", "RETIRED_HURT", "RETIRED_OUT", "OTHER"].includes(b.wicket)) return "Non-striker can only be run out or retire.";
    if (b.dismissedNonStriker && card.alone) return "There is no non-striker.";
    if (["CAUGHT", "STUMPED"].includes(b.wicket) && !b.fielderId) return "Pick the fielder.";
  } else if (b.dismissedNonStriker || b.fielderId) return "No wicket on this ball.";
  return null;
}

// delete the last ball; an empty innings goes too, taking the ball before it
export async function undoBall(fixtureId: string): Promise<ActionState> {
  const g = await guard(fixtureId);
  if (!g) return { error: NO };
  const { ctx, a } = g;
  if (ctx.f.status === "COMPLETED") return { error: "Result is final - reopen it first." };
  const rows = [...ctx.rows];
  let last = rows.pop();
  if (last && !last.balls.length) {
    await prisma.cricketInnings.delete({ where: { id: last.id } });
    last = rows.pop();
  }
  const ball = last?.balls.at(-1);
  if (!ball) return { error: "Nothing to undo." };
  await prisma.cricketBall.delete({ where: { id: ball.id } });
  if (last!.balls.length === 1) await prisma.cricketInnings.delete({ where: { id: last!.id } });
  return sync(fixtureId, a.tournament);
}

export async function setOvers(fixtureId: string, overs: number): Promise<ActionState> {
  const g = await guard(fixtureId);
  if (!g) return { error: NO };
  if (!Number.isInteger(overs) || overs < 1 || overs > 200) return { error: "Overs must be 1-200." };
  const { ctx, a } = g;
  if (ctx.f.status === "COMPLETED") return { error: "Result is final - reopen it first." };
  await prisma.cricketMatch.upsert({ where: { fixtureId }, create: { fixtureId, overs }, update: { overs } });
  return sync(fixtureId, a.tournament);
}

export async function abandonMatch(fixtureId: string): Promise<ActionState> {
  const g = await guard(fixtureId);
  if (!g) return { error: NO };
  const res = await completeFixture(fixtureId, { ...rollup(g.ctx), outcome: "NO_RESULT", winner: null, resultNote: "No result" });
  if ("error" in res) return res;
  revalidateTournament(g.a.tournament.id, g.a.tournament.slug);
  return { ok: true };
}

// after a reopen the balls still say who won: confirm it again
export async function confirmResult(fixtureId: string): Promise<ActionState> {
  const g = await guard(fixtureId);
  if (!g) return { error: NO };
  if (!g.ctx.state.result) return { error: "The match isn't over." };
  const res = await finishWith(g.ctx);
  if ("error" in res) return res;
  revalidateTournament(g.a.tournament.id, g.a.tournament.slug);
  return { ok: true };
}

export async function reopen(fixtureId: string): Promise<ActionState> {
  const a = await fixtureAccess(fixtureId, "SCORER");
  if (!a) return { error: NO };
  const res = await reopenFixture(fixtureId);
  if ("error" in res) return res;
  revalidateTournament(a.tournament.id, a.tournament.slug);
  return { ok: true };
}
