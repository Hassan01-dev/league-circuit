"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { access } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { revalidateTournament } from "@/lib/revalidate";
import { num, opt, s, type ActionState } from "@/lib/form";
import { isBattleRoyale, parseSettings, SPORTS, STAGE_TYPES, stageTypesFor } from "@/lib/sports/meta";
import { Sport, StageType, TournamentStatus } from "@/generated/prisma/enums";

const date = (fd: FormData, k: string) => (s(fd, k) ? new Date(s(fd, k)) : null);
const money = (fd: FormData, k: string) => {
  const n = num(fd, k);
  return n != null && n >= 0 ? n : null;
};

export async function createTournament(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireUser();
  const name = s(fd, "name");
  const sport = s(fd, "sport") as Sport;
  if (!name) return { error: "Give the tournament a name." };
  if (!(sport in Sport)) return { error: "Pick a sport." };

  const meta = SPORTS[sport];
  const settings = parseSettings(sport, fd);
  const allowed = stageTypesFor(sport, settings);
  const type = (allowed.includes(s(fd, "format") as StageType) ? s(fd, "format") : allowed[0]) as StageType;
  const bestOf = Math.max(1, num(fd, "bestOf") ?? 1);

  const t = await prisma.tournament.create({
    data: {
      slug: randomUUID(), // share link is the only way in
      ownerId: user.id,
      sport,
      name,
      startAt: date(fd, "startAt"),
      location: opt(fd, "location"),
      pointsWin: meta.points.win,
      pointsDraw: meta.points.draw,
      pointsLoss: meta.points.loss,
      pointsNoResult: meta.points.noResult,
      ...(meta.settingsModel ? { [meta.settingsModel]: { create: settings } } : {}),
      stages: {
        create: {
          order: 1,
          name: isBattleRoyale(sport, settings) ? "Points table" : STAGE_TYPES[type].label,
          type,
          bestOf,
          legs: type === "ROUND_ROBIN" && fd.get("homeAway") === "on" ? 2 : 1,
          groupCount: type === "GROUPS" ? Math.max(1, num(fd, "groupCount") ?? 2) : null,
          advancePerGroup: type === "GROUPS" ? Math.max(1, num(fd, "advancePerGroup") ?? 2) : null,
        },
      },
    },
  });
  revalidatePath("/admin");
  redirect(`/admin/tournaments/${t.id}/teams`);
}

export async function updateTournament(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const a = await access(id, "ADMIN");
  if (!a) return { error: "You can't edit this tournament." };
  const name = s(fd, "name");
  if (!name) return { error: "Name is required." };
  const currency = s(fd, "currency").toUpperCase();
  if (currency && !/^[A-Z]{3}$/.test(currency)) return { error: "Currency must be a 3-letter code like PKR or USD." };

  await prisma.tournament.update({
    where: { id },
    data: {
      name,
      description: opt(fd, "description"),
      rules: opt(fd, "rules"),
      bannerUrl: opt(fd, "bannerUrl"),
      location: opt(fd, "location"),
      startAt: date(fd, "startAt"),
      endAt: date(fd, "endAt"),
      currency: currency || null,
      entryFee: money(fd, "entryFee"),
      registrationOpen: fd.get("registrationOpen") === "on",
      pointsWin: num(fd, "pointsWin") ?? a.tournament.pointsWin,
      pointsDraw: num(fd, "pointsDraw") ?? a.tournament.pointsDraw,
      pointsLoss: num(fd, "pointsLoss") ?? a.tournament.pointsLoss,
      pointsNoResult: num(fd, "pointsNoResult") ?? a.tournament.pointsNoResult,
    },
  });
  revalidateTournament(id, a.tournament.slug);
  return { ok: true };
}

// sport rules. Switching PUBG/CODM between battle royale and head-to-head is only
// allowed before anything is generated - the stage layout depends on it.
export async function updateSportSettings(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const a = await access(id, "ADMIN");
  if (!a) return { error: "You can't edit this tournament." };
  const t = a.tournament;
  const meta = SPORTS[t.sport];
  if (!meta.settingsModel) return { ok: true };
  const settings = parseSettings(t.sport, fd);

  const current = await prisma.tournament.findUniqueOrThrow({
    where: { id },
    include: { pubg: true, codm: true, stages: { include: { _count: { select: { fixtures: true, brMatches: true } } } } },
  });
  const wasBr = isBattleRoyale(t.sport, (current.pubg ?? current.codm) as Record<string, unknown> | null);
  if (wasBr !== isBattleRoyale(t.sport, settings)) {
    if (current.stages.some((st) => st._count.fixtures + st._count.brMatches > 0)) {
      return { error: "Reset all stages before switching between battle royale and head-to-head." };
    }
    const type = stageTypesFor(t.sport, settings)[0];
    await prisma.stage.updateMany({ where: { tournamentId: id }, data: { type } });
  }

  const delegate = prisma[`${meta.settingsModel}Settings` as "pubgSettings"] as unknown as {
    upsert: (args: object) => Promise<unknown>;
  };
  await delegate.upsert({ where: { tournamentId: id }, update: settings, create: { tournamentId: id, ...settings } });
  revalidateTournament(id, t.slug);
  return { ok: true };
}

export async function setTournamentStatus(id: string, status: TournamentStatus): Promise<ActionState> {
  const a = await access(id, "ADMIN");
  if (!a) return { error: "You can't edit this tournament." };
  if (!(status in TournamentStatus)) return { error: "Unknown status." };
  await prisma.tournament.update({ where: { id }, data: { status } });
  revalidateTournament(id, a.tournament.slug);
  revalidatePath("/admin");
  return { ok: true };
}

export async function deleteTournament(id: string): Promise<ActionState> {
  const a = await access(id, "OWNER");
  if (!a) return { error: "Only the owner can delete a tournament." };
  await prisma.tournament.delete({ where: { id } });
  revalidatePath("/admin");
  redirect("/admin");
}

export async function postAnnouncement(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const a = await access(id, "ADMIN");
  if (!a) return { error: "You can't post here." };
  const body = s(fd, "body").slice(0, 1000);
  if (!body) return { error: "Write something first." };
  await prisma.announcement.create({ data: { tournamentId: id, authorId: a.user.id, body } });
  revalidateTournament(id, a.tournament.slug, { type: "announcement" });
  return { ok: true };
}

export async function deleteAnnouncement(announcementId: string): Promise<ActionState> {
  const ann = await prisma.announcement.findUnique({ where: { id: announcementId } });
  if (!ann) return { ok: true };
  const a = await access(ann.tournamentId, "ADMIN");
  if (!a) return { error: "Not allowed." };
  await prisma.announcement.delete({ where: { id: announcementId } });
  revalidateTournament(a.tournament.id, a.tournament.slug);
  return { ok: true };
}

// logged-in viewers only; anonymous viewers just use the link
export async function toggleFollow(tournamentId: string): Promise<ActionState> {
  const user = await requireUser();
  const key = { userId_tournamentId: { userId: user.id, tournamentId } };
  const existing = await prisma.tournamentFollow.findUnique({ where: key });
  if (existing) await prisma.tournamentFollow.delete({ where: key });
  else await prisma.tournamentFollow.create({ data: { userId: user.id, tournamentId } });
  const t = await prisma.tournament.findUnique({ where: { id: tournamentId }, select: { slug: true } });
  if (t) revalidatePath(`/t/${t.slug}`, "layout");
  revalidatePath("/admin");
  return { ok: true };
}
