import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getUser } from "@/lib/auth";

export type Role = "OWNER" | "ADMIN" | "SCORER";
const RANK: Record<Role, number> = { SCORER: 1, ADMIN: 2, OWNER: 3 };

export function atLeast(role: Role, min: Role) {
  return RANK[role] >= RANK[min];
}

// the signed-in user's role on a tournament, or null (anonymous / no role)
export const getAccess = cache(async (tournamentId: string) => {
  const user = await getUser();
  if (!user) return null;
  const tournament = await prisma.tournament.findUnique({
    where: { id: tournamentId },
    include: { staff: { where: { userId: user.id } } },
  });
  if (!tournament) return null;
  const role: Role | null =
    tournament.ownerId === user.id ? "OWNER" : (tournament.staff[0]?.role as Role | undefined) ?? null;
  if (!role) return null;
  return { user, tournament, role };
});

// server actions: null = not allowed (caller returns an error)
export async function access(tournamentId: string, min: Role) {
  const a = await getAccess(tournamentId);
  return a && atLeast(a.role, min) ? a : null;
}

export async function fixtureAccess(fixtureId: string, min: Role) {
  const f = await prisma.fixture.findUnique({ where: { id: fixtureId }, select: { tournamentId: true } });
  if (!f) return null;
  return access(f.tournamentId, min);
}

// pages: 404 rather than revealing the tournament exists
export async function pageAccess(tournamentId: string, min: Role) {
  const a = await access(tournamentId, min);
  if (!a) notFound();
  return a;
}
