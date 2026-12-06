"use server";

import { prisma } from "@/lib/prisma";
import { access } from "@/lib/access";
import { revalidateTournament } from "@/lib/revalidate";
import { num, opt, s, type ActionState } from "@/lib/form";
import { brConfig, createBrMatch } from "./engine";
import { validateBrEntries } from "./points";

async function stageCtx(stageId: string) {
  const stage = await prisma.stage.findUnique({ where: { id: stageId }, include: { tournament: { select: { id: true, slug: true } } } });
  if (!stage || stage.type !== "LEADERBOARD") return null;
  return (await access(stage.tournamentId, "SCORER")) ? stage : null;
}

async function matchCtx(matchId: string) {
  const m = await prisma.brMatch.findUnique({ where: { id: matchId }, select: { stageId: true } });
  if (!m) return null;
  const stage = await stageCtx(m.stageId);
  return stage ? { stage } : null;
}

const DENIED = { error: "You can't manage this stage." };

function done(t: { id: string; slug: string }): ActionState {
  revalidateTournament(t.id, t.slug);
  return { ok: true };
}

export async function addBrMatch(stageId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const stage = await stageCtx(stageId);
  if (!stage) return DENIED;
  const group = opt(fd, "group");
  if (group && !(await prisma.stageEntry.count({ where: { stageId, group } }))) return { error: "Unknown group." };
  await createBrMatch(stageId, group);
  return done(stage.tournament);
}

export async function deleteBrMatch(matchId: string): Promise<ActionState> {
  const ctx = await matchCtx(matchId);
  if (!ctx) return DENIED;
  await prisma.brMatch.delete({ where: { id: matchId } });
  return done(ctx.stage.tournament);
}

export async function updateBrMatch(matchId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await matchCtx(matchId);
  if (!ctx) return DENIED;
  const when = s(fd, "scheduledAt");
  const scheduledAt = when ? new Date(when) : null;
  if (scheduledAt && Number.isNaN(scheduledAt.getTime())) return { error: "Invalid date." };
  await prisma.brMatch.update({
    where: { id: matchId },
    data: { map: opt(fd, "map"), scheduledAt, roomId: opt(fd, "roomId"), roomPassword: opt(fd, "roomPassword") },
  });
  return done(ctx.stage.tournament);
}

// which stage teams are in this lobby: adds empty result rows, removes unchecked ones
export async function setBrLobby(matchId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await matchCtx(matchId);
  if (!ctx) return DENIED;
  const entries = await prisma.stageEntry.findMany({ where: { stageId: ctx.stage.id }, select: { teamId: true } });
  const allowed = new Set(entries.map((e) => e.teamId));
  const picked = [...new Set(fd.getAll("team").map(String))].filter((id) => allowed.has(id));
  if (picked.length < 2) return { error: "Pick at least 2 teams." };
  const { teamsPerLobby } = await brConfig(ctx.stage.tournamentId);
  if (picked.length > teamsPerLobby) return { error: `A lobby holds at most ${teamsPerLobby} teams.` };
  await prisma.$transaction([
    prisma.brResult.deleteMany({ where: { matchId, teamId: { notIn: picked } } }),
    prisma.brResult.createMany({ data: picked.map((teamId) => ({ matchId, teamId })), skipDuplicates: true }),
  ]);
  return done(ctx.stage.tournament);
}

// one submit for the whole lobby. Field names: p_/k_/pen_<teamId>, pk_/pa_/pd_<teamId>_<playerId>
export async function saveBrResults(matchId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await matchCtx(matchId);
  if (!ctx) return DENIED;
  const results = await prisma.brResult.findMany({
    where: { matchId },
    include: { team: { select: { name: true, roster: { select: { playerId: true } } } } },
  });

  const rows = results.map((r) => {
    const players = r.team.roster
      .map(({ playerId }) => {
        const key = `${r.teamId}_${playerId}`;
        return { playerId, kills: num(fd, `pk_${key}`), assists: num(fd, `pa_${key}`), damage: num(fd, `pd_${key}`) };
      })
      .filter((p) => p.kills != null || p.assists != null || p.damage != null);
    const playerKills = players.some((p) => p.kills != null) ? players.reduce((sum, p) => sum + (p.kills ?? 0), 0) : null;
    return {
      id: r.id,
      placement: num(fd, `p_${r.teamId}`),
      kills: playerKills ?? num(fd, `k_${r.teamId}`) ?? 0,
      penalty: num(fd, `pen_${r.teamId}`) ?? 0,
      players,
    };
  });

  const error = validateBrEntries(rows, results.length);
  if (error) return { error };
  for (const p of rows.flatMap((r) => r.players)) {
    for (const v of [p.kills, p.assists, p.damage])
      if (v != null && (!Number.isInteger(v) || v < 0)) return { error: "Player stats must be whole numbers, 0 or more." };
  }

  const final = s(fd, "mode") === "final";
  await prisma.$transaction([
    ...rows.flatMap((r) => [
      prisma.brResult.update({ where: { id: r.id }, data: { placement: r.placement, kills: r.kills, penalty: r.penalty } }),
      prisma.brPlayerResult.deleteMany({ where: { resultId: r.id } }),
      prisma.brPlayerResult.createMany({
        data: r.players.map((p) => ({ resultId: r.id, playerId: p.playerId, kills: p.kills ?? 0, assists: p.assists, damage: p.damage })),
      }),
    ]),
    prisma.brMatch.update({
      where: { id: matchId },
      data: final ? { status: "COMPLETED", completedAt: new Date() } : { status: "LIVE", completedAt: null },
    }),
  ]);
  return done(ctx.stage.tournament);
}
