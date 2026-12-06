"use server";

import { access } from "@/lib/access";
import { appUrl, verifiedUserIdFor } from "@/lib/auth";
import { sendEmail, SENDERS, staffInviteEmail } from "@/lib/email";
import { prisma } from "@/lib/prisma";
import { revalidateTournament } from "@/lib/revalidate";
import { s, type ActionState } from "@/lib/form";
import { StaffRole } from "@/generated/prisma/enums";

// only the owner manages staff
export async function inviteStaff(tournamentId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const a = await access(tournamentId, "OWNER");
  if (!a) return { error: "Only the owner can add staff." };
  const email = s(fd, "email").toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Enter a valid email address." };
  if (email === a.user.email) return { error: "You already own this tournament." };
  const role = (s(fd, "role") in StaffRole ? s(fd, "role") : "ADMIN") as StaffRole;

  await prisma.tournamentStaff.upsert({
    where: { tournamentId_email: { tournamentId, email } },
    update: { role },
    create: { tournamentId, email, role, userId: await verifiedUserIdFor(email) },
  });
  if (a.user.emailVerifiedAt) {
    void sendEmail(email, staffInviteEmail(a.user.name, a.tournament.name, role, `${await appUrl()}/login`), {
      from: SENDERS.noReply,
    });
  }
  revalidateTournament(tournamentId, a.tournament.slug);
  return { ok: true };
}

export async function removeStaff(staffId: string): Promise<ActionState> {
  const row = await prisma.tournamentStaff.findUnique({ where: { id: staffId } });
  if (!row) return { ok: true };
  const a = await access(row.tournamentId, "OWNER");
  if (!a) return { error: "Only the owner can remove staff." };
  await prisma.tournamentStaff.delete({ where: { id: staffId } });
  revalidateTournament(a.tournament.id, a.tournament.slug);
  return { ok: true };
}
