"use server";

import { access, fixtureAccess } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { revalidateTournament } from "@/lib/revalidate";
import { num, opt, s, type ActionState } from "@/lib/form";
import { STAGE_TYPES, stageTypesFor } from "@/lib/sports/meta";
import { advanceFromPrevious, generateStage, nextSwissRound, resetStage } from "@/lib/tournament/generate";
import { moduleFor } from "@/sports/registry";
import type { StageType } from "@/generated/prisma/enums";

async function stageAccess(stageId: string) {
  const stage = await prisma.stage.findUnique({ where: { id: stageId } });
  if (!stage) return null;
  const a = await access(stage.tournamentId, "ADMIN");
  return a ? { ...a, stage } : null;
}

function stageFields(fd: FormData) {
  return {
    name: s(fd, "name"),
    bestOf: Math.max(1, num(fd, "bestOf") ?? 1),
    finalBestOf: num(fd, "finalBestOf"),
    legs: fd.get("homeAway") === "on" ? 2 : 1,
    groupCount: num(fd, "groupCount"),
    advancePerGroup: num(fd, "advancePerGroup"),
    thirdPlace: fd.get("thirdPlace") === "on",
    swissRounds: num(fd, "swissRounds"),
  };
}

export async function addStage(tournamentId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const a = await access(tournamentId, "ADMIN");
  if (!a) return { error: "Not allowed." };
  const t = await prisma.tournament.findUniqueOrThrow({ where: { id: tournamentId }, include: { pubg: true, codm: true } });
  const type = s(fd, "type") as StageType;
  if (!stageTypesFor(t.sport, (t.pubg ?? t.codm) as never).includes(type)) return { error: "That format isn't available here." };
  const last = await prisma.stage.aggregate({ where: { tournamentId }, _max: { order: true } });
  const f = stageFields(fd);
  await prisma.stage.create({
    data: { tournamentId, type, order: (last._max.order ?? 0) + 1, ...f, name: f.name || STAGE_TYPES[type].label },
  });
  revalidateTournament(tournamentId, a.tournament.slug);
  return { ok: true };
}

export async function updateStage(stageId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const a = await stageAccess(stageId);
  if (!a) return { error: "Not allowed." };
  const f = stageFields(fd);
  await prisma.stage.update({ where: { id: stageId }, data: { ...f, name: f.name || a.stage.name } });
  revalidateTournament(a.tournament.id, a.tournament.slug);
  return { ok: true };
}

export async function deleteStage(stageId: string): Promise<ActionState> {
  const a = await stageAccess(stageId);
  if (!a) return { error: "Not allowed." };
  await resetStage(stageId);
  await prisma.stage.delete({ where: { id: stageId } });
  // keep order contiguous so "previous stage" lookups work
  const rest = await prisma.stage.findMany({ where: { tournamentId: a.tournament.id }, orderBy: { order: "asc" } });
  for (const [i, st] of rest.entries()) {
    if (st.order !== i + 1) await prisma.stage.update({ where: { id: st.id }, data: { order: -(i + 1) } });
  }
  for (const [i, st] of rest.entries()) {
    if (st.order !== i + 1) await prisma.stage.update({ where: { id: st.id }, data: { order: i + 1 } });
  }
  revalidateTournament(a.tournament.id, a.tournament.slug);
  return { ok: true };
}

export async function generate(stageId: string): Promise<ActionState> {
  const a = await stageAccess(stageId);
  if (!a) return { error: "Not allowed." };
  const res = await generateStage(stageId);
  if ("error" in res) return res;
  if (a.tournament.status === "DRAFT") {
    await prisma.tournament.update({ where: { id: a.tournament.id }, data: { status: "LIVE" } });
  }
  revalidateTournament(a.tournament.id, a.tournament.slug);
  return { ok: true };
}

export async function reset(stageId: string): Promise<ActionState> {
  const a = await stageAccess(stageId);
  if (!a) return { error: "Not allowed." };
  await resetStage(stageId);
  revalidateTournament(a.tournament.id, a.tournament.slug);
  return { ok: true };
}

export async function swissNext(stageId: string): Promise<ActionState> {
  const a = await stageAccess(stageId);
  if (!a) return { error: "Not allowed." };
  const res = await nextSwissRound(stageId);
  if ("error" in res) return res;
  revalidateTournament(a.tournament.id, a.tournament.slug);
  return { ok: true };
}

export async function advance(stageId: string): Promise<ActionState> {
  const a = await stageAccess(stageId);
  if (!a) return { error: "Not allowed." };
  const t = await prisma.tournament.findUniqueOrThrow({ where: { id: a.tournament.id }, include: { pubg: true, codm: true } });
  const prev = await prisma.stage.findUnique({
    where: { tournamentId_order: { tournamentId: t.id, order: a.stage.order - 1 } },
  });
  const mod = moduleFor(t.sport, (t.pubg ?? t.codm) as never);
  const tiebreak = prev && mod.tiebreak ? await mod.tiebreak(prev.id) : undefined;
  const res = await advanceFromPrevious(stageId, tiebreak);
  if ("error" in res) return res;
  revalidateTournament(a.tournament.id, a.tournament.slug);
  return { ok: true };
}

// stage entries: which teams, seed, group, point adjustment
export async function saveEntries(stageId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const a = await stageAccess(stageId);
  if (!a) return { error: "Not allowed." };
  const teams = await prisma.team.findMany({ where: { tournamentId: a.tournament.id, status: "APPROVED" } });
  const rows = teams
    .filter((t) => fd.get(`in_${t.id}`) === "on")
    .map((t) => ({
      stageId,
      teamId: t.id,
      seed: num(fd, `seed_${t.id}`),
      group: opt(fd, `group_${t.id}`)?.toUpperCase().slice(0, 3) ?? null,
      pointsAdjust: num(fd, `adj_${t.id}`) ?? 0,
    }));
  const generated = await prisma.fixture.count({ where: { stageId } });
  if (generated) {
    // after generation only seeds/adjustments may change, not who's in
    for (const r of rows) {
      await prisma.stageEntry.updateMany({ where: { stageId, teamId: r.teamId }, data: { pointsAdjust: r.pointsAdjust } });
    }
  } else {
    await prisma.$transaction([
      prisma.stageEntry.deleteMany({ where: { stageId } }),
      prisma.stageEntry.createMany({ data: rows }),
    ]);
  }
  revalidateTournament(a.tournament.id, a.tournament.slug);
  return { ok: true };
}

export async function updateFixtureDetails(fixtureId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const a = await fixtureAccess(fixtureId, "ADMIN");
  if (!a) return { error: "Not allowed." };
  const when = s(fd, "scheduledAt");
  const potm = opt(fd, "playerOfMatchId");
  if (potm) {
    const ok = await prisma.player.count({ where: { id: potm, ownerId: a.tournament.ownerId } });
    if (!ok) return { error: "Unknown player." };
  }
  await prisma.fixture.update({
    where: { id: fixtureId },
    data: {
      scheduledAt: when ? new Date(when) : null,
      venue: opt(fd, "venue"),
      streamUrl: opt(fd, "streamUrl"),
      label: opt(fd, "label"),
      playerOfMatchId: potm,
    },
  });
  revalidateTournament(a.tournament.id, a.tournament.slug);
  return { ok: true };
}
