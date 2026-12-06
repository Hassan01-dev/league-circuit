"use server";

import { access } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { revalidateTournament } from "@/lib/revalidate";
import { num, opt, s, type ActionState } from "@/lib/form";

async function prizeAccess(prizeId: string) {
  const prize = await prisma.prize.findUnique({ where: { id: prizeId } });
  if (!prize) return null;
  const a = await access(prize.tournamentId, "ADMIN");
  return a ? { ...a, prize } : null;
}

function prizeFields(fd: FormData) {
  const amount = num(fd, "amount");
  return {
    label: s(fd, "label").slice(0, 60),
    place: num(fd, "place"),
    amount: amount != null && amount > 0 ? amount : null,
    reward: opt(fd, "reward"),
  };
}

export async function addPrize(tournamentId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const a = await access(tournamentId, "ADMIN");
  if (!a) return { error: "Not allowed." };
  const f = prizeFields(fd);
  if (!f.label) return { error: "Give the prize a label, e.g. Champion or MVP." };
  if (f.amount == null && !f.reward) return { error: "Add an amount or a reward." };
  await prisma.prize.create({ data: { tournamentId, ...f } });
  revalidateTournament(tournamentId, a.tournament.slug);
  return { ok: true };
}

// "1st 50%, 2nd 30%, 3rd 20%" of a pool in one go
export async function splitPool(tournamentId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const a = await access(tournamentId, "ADMIN");
  if (!a) return { error: "Not allowed." };
  const pool = num(fd, "pool");
  const pcts = s(fd, "split").split(/[\s,]+/).filter(Boolean).map(Number);
  if (!pool || pool <= 0) return { error: "Enter the total prize pool." };
  if (!pcts.length || pcts.some((p) => !Number.isFinite(p) || p <= 0)) return { error: "Enter percentages like 50, 30, 20." };
  const sum = pcts.reduce((x, y) => x + y, 0);
  if (Math.abs(sum - 100) > 0.01) return { error: `Percentages add up to ${sum}, not 100.` };
  const ord = (n: number) => `${n}${["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? "th"}`;
  await prisma.$transaction([
    prisma.prize.deleteMany({ where: { tournamentId, place: { not: null } } }),
    prisma.prize.createMany({
      data: pcts.map((p, i) => ({
        tournamentId,
        place: i + 1,
        label: i === 0 ? "Champion" : `${ord(i + 1)} place`,
        amount: Math.round(((pool * p) / 100) * 100) / 100,
      })),
    }),
  ]);
  revalidateTournament(tournamentId, a.tournament.slug);
  return { ok: true };
}

export async function updatePrize(prizeId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const a = await prizeAccess(prizeId);
  if (!a) return { error: "Not allowed." };
  const f = prizeFields(fd);
  const teamId = opt(fd, "teamId");
  const playerId = opt(fd, "playerId");
  if (teamId && !(await prisma.team.count({ where: { id: teamId, tournamentId: a.tournament.id } }))) {
    return { error: "Unknown team." };
  }
  if (playerId && !(await prisma.player.count({ where: { id: playerId, ownerId: a.tournament.ownerId } }))) {
    return { error: "Unknown player." };
  }
  await prisma.prize.update({
    where: { id: prizeId },
    data: {
      ...f,
      label: f.label || a.prize.label,
      teamId,
      playerId,
      paidAt: fd.get("paid") === "on" ? (a.prize.paidAt ?? new Date()) : null,
    },
  });
  revalidateTournament(a.tournament.id, a.tournament.slug);
  return { ok: true };
}

export async function deletePrize(prizeId: string): Promise<ActionState> {
  const a = await prizeAccess(prizeId);
  if (!a) return { error: "Not allowed." };
  await prisma.prize.delete({ where: { id: prizeId } });
  revalidateTournament(a.tournament.id, a.tournament.slug);
  return { ok: true };
}
