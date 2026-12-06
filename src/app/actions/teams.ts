"use server";

import { access } from "@/lib/access";
import { appUrl, verifiedUserIdFor } from "@/lib/auth";
import { playerAddedEmail, sendEmail, SENDERS } from "@/lib/email";
import { prisma } from "@/lib/prisma";
import { revalidateTournament } from "@/lib/revalidate";
import { isUniqueError, num, opt, s, type ActionState } from "@/lib/form";
import { RosterRole } from "@/generated/prisma/enums";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function readEmail(fd: FormData, key = "email"): string | null | { error: string } {
  const e = s(fd, key).toLowerCase();
  if (!e) return null;
  return EMAIL.test(e) ? e : { error: `"${e}" doesn't look like an email address.` };
}

async function teamAccess(teamId: string) {
  const team = await prisma.team.findUnique({ where: { id: teamId } });
  if (!team) return null;
  const a = await access(team.tournamentId, "ADMIN");
  return a ? { ...a, team } : null;
}

export async function addTeam(tournamentId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const a = await access(tournamentId, "ADMIN");
  if (!a) return { error: "You can't edit this tournament." };
  const name = s(fd, "name");
  if (!name) return { error: "Team name is required." };
  await prisma.team.create({
    data: { tournamentId, name, tag: opt(fd, "tag")?.slice(0, 6) ?? null, logoUrl: opt(fd, "logoUrl") },
  });
  revalidateTournament(tournamentId, a.tournament.slug);
  return { ok: true };
}

export async function updateTeam(teamId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const a = await teamAccess(teamId);
  if (!a) return { error: "Not allowed." };
  const name = s(fd, "name");
  if (!name) return { error: "Team name is required." };
  await prisma.team.update({
    where: { id: teamId },
    data: { name, tag: opt(fd, "tag")?.slice(0, 6) ?? null, logoUrl: opt(fd, "logoUrl") ?? a.team.logoUrl, contact: opt(fd, "contact") },
  });
  revalidateTournament(a.tournament.id, a.tournament.slug);
  return { ok: true };
}

export async function deleteTeam(teamId: string): Promise<ActionState> {
  const a = await teamAccess(teamId);
  if (!a) return { error: "Not allowed." };
  const played = await prisma.fixture.count({
    where: { OR: [{ homeTeamId: teamId }, { awayTeamId: teamId }], status: "COMPLETED", resultNote: { not: "Bye" } },
  });
  if (played) return { error: "This team has results - reset the stage before removing it." };
  await prisma.team.delete({ where: { id: teamId } });
  revalidateTournament(a.tournament.id, a.tournament.slug);
  return { ok: true };
}

export async function setTeamFlags(teamId: string, flags: { approved?: boolean; feePaid?: boolean }): Promise<ActionState> {
  const a = await teamAccess(teamId);
  if (!a) return { error: "Not allowed." };
  await prisma.team.update({
    where: { id: teamId },
    data: {
      ...(flags.approved !== undefined ? { status: flags.approved ? "APPROVED" : "PENDING" } : {}),
      ...(flags.feePaid !== undefined ? { feePaid: flags.feePaid } : {}),
    },
  });
  revalidateTournament(a.tournament.id, a.tournament.slug);
  return { ok: true };
}

// Adds a person to a team. Email is optional; with one we
//  1) reuse the organizer's existing library record with that email,
//  2) link it to a verified account with that email (or it gets claimed on verification),
//  3) tell them by email - only when the acting organizer is verified (anti-spam).
async function attachPlayer(
  ctx: { ownerId: string; tournamentId: string; tournamentName: string; slug: string; actorVerified: boolean },
  teamId: string,
  input: { name: string; nickname: string | null; email: string | null; role: RosterRole; number: number | null; existingId?: string | null },
): Promise<ActionState> {
  let player = input.existingId
    ? await prisma.player.findFirst({ where: { id: input.existingId, ownerId: ctx.ownerId } })
    : input.email
      ? await prisma.player.findUnique({ where: { ownerId_email: { ownerId: ctx.ownerId, email: input.email } } })
      : null;
  if (input.existingId && !player) return { error: "Unknown player." };

  if (!player) {
    if (!input.name) return { error: "Player name is required." };
    player = await prisma.player.create({
      data: {
        ownerId: ctx.ownerId,
        name: input.name,
        nickname: input.nickname,
        email: input.email,
        userId: await verifiedUserIdFor(input.email),
      },
    });
  } else if (input.email && !player.email) {
    // library player picked without an email; attach the new one
    player = await prisma.player.update({
      where: { id: player.id },
      data: { email: input.email, userId: await verifiedUserIdFor(input.email) },
    });
  }

  const clash = await prisma.teamPlayer.findFirst({
    where: { playerId: player.id, team: { tournamentId: ctx.tournamentId } },
    include: { team: true },
  });
  if (clash) return { error: `${player.name} is already on ${clash.team.name}.` };

  try {
    await prisma.teamPlayer.create({ data: { teamId, playerId: player.id, role: input.role, number: input.number } });
  } catch (e) {
    if (isUniqueError(e)) return { error: "Already on this team." };
    throw e;
  }

  if (player.email && ctx.actorVerified) {
    const team = await prisma.team.findUniqueOrThrow({ where: { id: teamId } });
    void sendEmail(player.email, playerAddedEmail(ctx.tournamentName, team.name, `${await appUrl()}/t/${ctx.slug}`), {
      from: SENDERS.noReply,
    });
  }
  return { ok: true };
}

export async function addPlayer(teamId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const a = await teamAccess(teamId);
  if (!a) return { error: "Not allowed." };
  const email = readEmail(fd);
  if (email && typeof email === "object") return email;
  const role = (s(fd, "role") in RosterRole ? s(fd, "role") : "PLAYER") as RosterRole;

  const res = await attachPlayer(
    {
      ownerId: a.tournament.ownerId,
      tournamentId: a.tournament.id,
      tournamentName: a.tournament.name,
      slug: a.tournament.slug,
      actorVerified: !!a.user.emailVerifiedAt,
    },
    teamId,
    { name: s(fd, "name"), nickname: opt(fd, "nickname"), email, role, number: num(fd, "number"), existingId: opt(fd, "existingId") },
  );
  if (res && "error" in res) return res;
  revalidateTournament(a.tournament.id, a.tournament.slug);
  return { ok: true };
}

export async function updateRosterEntry(teamId: string, playerId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const a = await teamAccess(teamId);
  if (!a) return { error: "Not allowed." };
  const player = await prisma.player.findFirst({ where: { id: playerId, ownerId: a.tournament.ownerId } });
  if (!player) return { error: "Unknown player." };
  const email = readEmail(fd);
  if (email && typeof email === "object") return email;
  const role = (s(fd, "role") in RosterRole ? s(fd, "role") : "PLAYER") as RosterRole;

  try {
    await prisma.player.update({
      where: { id: playerId },
      data: {
        name: s(fd, "name") || player.name,
        nickname: opt(fd, "nickname"),
        email,
        // email changed -> relink (or unlink) to the matching verified account
        ...(email !== player.email ? { userId: await verifiedUserIdFor(email) } : {}),
      },
    });
  } catch (e) {
    if (isUniqueError(e)) return { error: "Another player in your library already uses that email." };
    throw e;
  }
  await prisma.teamPlayer.update({
    where: { teamId_playerId: { teamId, playerId } },
    data: { role, number: num(fd, "number") },
  });
  revalidateTournament(a.tournament.id, a.tournament.slug);
  return { ok: true };
}

export async function removePlayer(teamId: string, playerId: string): Promise<ActionState> {
  const a = await teamAccess(teamId);
  if (!a) return { error: "Not allowed." };
  await prisma.teamPlayer.delete({ where: { teamId_playerId: { teamId, playerId } } });
  revalidateTournament(a.tournament.id, a.tournament.slug);
  return { ok: true };
}

// Public self-registration: lands as PENDING with up to 12 players.
export async function registerTeam(slug: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const t = await prisma.tournament.findUnique({ where: { slug } });
  if (!t || !t.registrationOpen || t.status === "COMPLETED") return { error: "Registration is closed." };
  const name = s(fd, "name");
  if (!name) return { error: "Team name is required." };
  const pending = await prisma.team.count({ where: { tournamentId: t.id, status: "PENDING" } });
  if (pending >= 200) return { error: "Too many pending registrations - contact the organizer." };

  const players: { name: string; email: string | null }[] = [];
  for (let i = 0; i < 12; i++) {
    const pname = s(fd, `player${i}`);
    if (!pname) continue;
    const email = readEmail(fd, `email${i}`);
    if (email && typeof email === "object") return email;
    players.push({ name: pname.slice(0, 80), email });
  }
  if (!players.length) return { error: "Add at least one player." };

  const team = await prisma.team.create({
    data: {
      tournamentId: t.id,
      name: name.slice(0, 80),
      tag: opt(fd, "tag")?.slice(0, 6) ?? null,
      contact: opt(fd, "contact")?.slice(0, 120) ?? null,
      status: "PENDING",
    },
  });
  for (const [i, p] of players.entries()) {
    const res = await attachPlayer(
      // no emails from anonymous registrations - can't be used to spam addresses
      { ownerId: t.ownerId, tournamentId: t.id, tournamentName: t.name, slug: t.slug, actorVerified: false },
      team.id,
      { name: p.name, nickname: null, email: p.email, role: i === 0 ? "CAPTAIN" : "PLAYER", number: null },
    );
    if (res && "error" in res) {
      await prisma.team.delete({ where: { id: team.id } });
      return res;
    }
  }
  revalidateTournament(t.id, t.slug, { type: "registration" });
  return { ok: true };
}
