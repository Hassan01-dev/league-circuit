"use server";

import { prisma } from "@/lib/prisma";
import { fixtureAccess } from "@/lib/access";
import { revalidateTournament } from "@/lib/revalidate";
import { completeFixture, reopenFixture, saveLiveScore } from "@/lib/tournament/results";
import { getFixtureForScoring, sidePlayers, sideTeam } from "@/lib/tournament/queries";
import { num, opt, s, type ActionState } from "@/lib/form";
import { canSub, matchResult, other, score, sentOff, type EventType, type Side } from "./engine";
import { isKnockout } from "./data";

const TYPES: EventType[] = ["GOAL", "PENALTY_GOAL", "OWN_GOAL", "PENALTY_MISS", "YELLOW", "RED", "SUB"];
const NO_ACCESS = { error: "You can't score this fixture." };

const isSide = (v: string): v is Side => v === "HOME" || v === "AWAY";

async function events(fixtureId: string) {
  return prisma.footballEvent.findMany({ where: { fixtureId }, orderBy: { createdAt: "asc" } });
}

async function syncScore(fixtureId: string) {
  const { home, away } = score(await events(fixtureId));
  await saveLiveScore(fixtureId, { scoreHome: home, scoreAway: away });
}

export async function addEvent(fixtureId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const a = await fixtureAccess(fixtureId, "SCORER");
  if (!a) return NO_ACCESS;
  const f = await getFixtureForScoring(fixtureId);
  if (!f?.homeTeam || !f.awayTeam) return { error: "Both teams must be known first." };
  if (f.status === "COMPLETED") return { error: "Result is final - reopen it first." };

  const side = s(fd, "side");
  const type = s(fd, "type") as EventType;
  if (!isSide(side) || !TYPES.includes(type)) return { error: "Unknown event." };
  const minute = num(fd, "minute");
  if (minute != null && (!Number.isInteger(minute) || minute < 0 || minute > 150)) {
    return { error: "Minute must be a whole number from 0 to 150." };
  }
  const playerId = opt(fd, "playerId");
  // assist only for open-play goals; player off only for subs
  const relatedPlayerId = type === "GOAL" || type === "SUB" ? opt(fd, "relatedPlayerId") : null;

  const own = new Set(sidePlayers(f, side).map((p) => p.id));
  const opp = new Set(sidePlayers(f, other(side)).map((p) => p.id));
  if (playerId && !(type === "OWN_GOAL" ? opp : own).has(playerId)) return { error: "That player isn't on this side." };
  if (relatedPlayerId && !own.has(relatedPlayerId)) return { error: "That player isn't on this side." };
  if (playerId && playerId === relatedPlayerId) {
    return { error: type === "SUB" ? "Pick different players on and off." : "A scorer can't assist themselves." };
  }

  const past = await events(fixtureId);
  const off = sentOff(past);
  if ((playerId && off.has(playerId)) || (relatedPlayerId && off.has(relatedPlayerId))) {
    return { error: "That player has been sent off." };
  }
  if (type === "SUB" && !canSub(past, side, f.tournament.football?.maxSubs)) return { error: "No substitutions left." };

  await prisma.footballEvent.create({ data: { fixtureId, side, type, minute, playerId, relatedPlayerId } });
  await syncScore(fixtureId);
  revalidateTournament(a.tournament.id, a.tournament.slug);
  return { ok: true };
}

export async function deleteEvent(fixtureId: string, eventId: string): Promise<ActionState> {
  const a = await fixtureAccess(fixtureId, "SCORER");
  if (!a) return NO_ACCESS;
  const f = await prisma.fixture.findUnique({ where: { id: fixtureId }, select: { status: true } });
  if (f?.status === "COMPLETED") return { error: "Result is final - reopen it first." };
  await prisma.footballEvent.deleteMany({ where: { id: eventId, fixtureId } });
  await syncScore(fixtureId);
  revalidateTournament(a.tournament.id, a.tournament.slug);
  return { ok: true };
}

// each roster player: "starter" | "bench" | "" (not playing). No picks = whole roster.
export async function saveLineup(fixtureId: string, side: Side, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const a = await fixtureAccess(fixtureId, "SCORER");
  if (!a) return NO_ACCESS;
  const f = await getFixtureForScoring(fixtureId);
  const team = f && sideTeam(f, side);
  if (!f || !team) return { error: "Team not known yet." };

  const rows = team.roster.flatMap((r) => {
    const v = s(fd, `p-${r.playerId}`);
    return v === "starter" || v === "bench" ? [{ fixtureId, playerId: r.playerId, side, starter: v === "starter" }] : [];
  });
  const max = f.tournament.football?.playersPerSide ?? 11;
  if (rows.filter((r) => r.starter).length > max) return { error: `At most ${max} starters.` };

  await prisma.$transaction([
    prisma.lineup.deleteMany({ where: { fixtureId, side } }),
    prisma.lineup.createMany({ data: rows }),
  ]);
  revalidateTournament(a.tournament.id, a.tournament.slug);
  return { ok: true };
}

export async function setExtraTime(fixtureId: string, on: boolean): Promise<ActionState> {
  const a = await fixtureAccess(fixtureId, "SCORER");
  if (!a) return NO_ACCESS;
  await prisma.footballMatch.upsert({
    where: { fixtureId },
    create: { fixtureId, extraTime: on },
    update: { extraTime: on },
  });
  revalidateTournament(a.tournament.id, a.tournament.slug);
  return { ok: true };
}

export async function fullTime(fixtureId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const a = await fixtureAccess(fixtureId, "SCORER");
  if (!a) return NO_ACCESS;
  const f = await getFixtureForScoring(fixtureId);
  if (!f) return { error: "Fixture not found." };
  const knockout = isKnockout(f);
  const pensAllowed = knockout && f.tournament.football?.penalties !== false;
  const pensHome = pensAllowed ? num(fd, "pensHome") : null;
  const pensAway = pensAllowed ? num(fd, "pensAway") : null;

  const match = await prisma.footballMatch.upsert({
    where: { fixtureId },
    create: { fixtureId, pensHome, pensAway },
    update: { pensHome, pensAway },
  });
  const r = matchResult(await events(fixtureId), { knockout, extraTime: match.extraTime, pensHome, pensAway });
  if ("error" in r) return r;
  const res = await completeFixture(fixtureId, r);
  if ("error" in res) return res;
  revalidateTournament(a.tournament.id, a.tournament.slug);
  return { ok: true };
}

export async function reopen(fixtureId: string): Promise<ActionState> {
  const a = await fixtureAccess(fixtureId, "SCORER");
  if (!a) return NO_ACCESS;
  const res = await reopenFixture(fixtureId);
  if ("error" in res) return res;
  revalidateTournament(a.tournament.id, a.tournament.slug);
  return { ok: true };
}
