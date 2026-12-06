import "server-only";
import { prisma } from "@/lib/prisma";
import { getFixtureForScoring, sidePlayers } from "@/lib/tournament/queries";
import { isKnockout } from "@/lib/tournament/results";
import { matchState, other, type Ball, type Side } from "./engine";

export const DEFAULT_SETTINGS = {
  oversPerInnings: 20,
  playersPerSide: 11,
  ballsPerOver: 6,
  maxOversPerBowler: null as number | null,
  wideRuns: 1,
  noBallRuns: 1,
  freeHit: true,
  lastManStands: false,
  superOver: true,
};

export const toBall = (b: Ball): Ball => ({
  strikerId: b.strikerId,
  nonStrikerId: b.nonStrikerId,
  bowlerId: b.bowlerId,
  batRuns: b.batRuns,
  boundary: b.boundary,
  extra: b.extra,
  extraRuns: b.extraRuns,
  byes: b.byes,
  legBye: b.legBye,
  wicket: b.wicket,
  dismissedNonStriker: b.dismissedNonStriker,
  fielderId: b.fielderId,
});

// fixture + toss + innings + engine state, all in one place for pad, scorecard and actions
export async function loadCricket(fixtureId: string) {
  const [f, cm, rows] = await Promise.all([
    getFixtureForScoring(fixtureId),
    prisma.cricketMatch.findUnique({ where: { fixtureId } }),
    prisma.cricketInnings.findMany({
      where: { fixtureId },
      include: { balls: { orderBy: { seq: "asc" } } },
      orderBy: { number: "asc" },
    }),
  ]);
  if (!f) return null;
  const settings = f.tournament.cricket ?? DEFAULT_SETTINGS;
  const overs = cm?.overs ?? settings.oversPerInnings;
  const players = { HOME: sidePlayers(f, "HOME"), AWAY: sidePlayers(f, "AWAY") };
  const count = (s: Side) => Math.min(settings.playersPerSide, players[s].length || settings.playersPerSide);
  const knockout = isKnockout(f);
  const firstBatting: Side | null =
    cm?.tossWinner && cm.tossDecision ? (cm.tossDecision === "BAT" ? cm.tossWinner : other(cm.tossWinner)) : null;

  const state = matchState({
    innings: rows.map((r) => ({ number: r.number, battingSide: r.battingSide, isSuperOver: r.isSuperOver, balls: r.balls.map(toBall) })),
    rules: { ...settings, overs },
    players: { HOME: count("HOME"), AWAY: count("AWAY") },
    order: { HOME: players.HOME.map((p) => p.id), AWAY: players.AWAY.map((p) => p.id) },
    firstBatting,
    // knockouts always need a winner, so a tie there always goes to a super over
    superOverOnTie: knockout,
  });

  // names for every player who appears in a ball, even if since dropped from the roster
  const names = new Map<string, { name: string; photoUrl: string | null }>();
  for (const p of [...players.HOME, ...players.AWAY, ...(f.homeTeam?.roster ?? []).map((r) => r.player), ...(f.awayTeam?.roster ?? []).map((r) => r.player)]) {
    names.set(p.id, { name: p.nickname || p.name, photoUrl: p.photoUrl });
  }
  const missing = new Set(rows.flatMap((r) => r.balls.flatMap((b) => [b.strikerId, b.nonStrikerId, b.bowlerId, b.fielderId ?? ""])).filter((id) => id && !names.has(id)));
  if (missing.size) {
    for (const p of await prisma.player.findMany({ where: { id: { in: [...missing] } } })) names.set(p.id, { name: p.nickname || p.name, photoUrl: p.photoUrl });
  }

  return { f, cm, rows, settings, overs, players, knockout, firstBatting, state, names };
}
export type CricketCtx = NonNullable<Awaited<ReturnType<typeof loadCricket>>>;

// header roll-up: runs per side from the main innings (super overs don't count)
export function rollup(ctx: CricketCtx) {
  // the current innings is in state.innings too once its first ball is down
  const of = (s: Side) => ctx.state.innings.find((i) => !i.isSuperOver && i.battingSide === s)?.card;
  const h = of("HOME");
  const a = of("AWAY");
  return {
    scoreHome: h?.runs ?? 0,
    scoreAway: a?.runs ?? 0,
    summaryHome: h?.score ?? null,
    summaryAway: a?.score ?? null,
  };
}
