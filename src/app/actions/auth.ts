"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import {
  appUrl,
  createSession,
  destroySession,
  hashPassword,
  markEmailVerified,
  requireUser,
  signResetToken,
  signVerifyToken,
  verifyPassword,
  verifyResetToken,
} from "@/lib/auth";
import { resetPasswordEmail, sendEmail, SENDERS, verifyEmail } from "@/lib/email";
import { isUniqueError, s, type ActionState } from "@/lib/form";

export async function login(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const email = s(formData, "email").toLowerCase();
  const password = s(formData, "password");
  if (!email || !password) return { error: "Email and password are required." };

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) return { error: "Invalid email or password." };
  if (!user.passwordHash) {
    return { error: "This account uses Google sign-in. Continue with Google, or reset your password to set one." };
  }
  if (!verifyPassword(password, user.passwordHash)) return { error: "Invalid email or password." };
  await createSession(user.id);
  redirect("/admin");
}

export async function register(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const name = s(formData, "name");
  const email = s(formData, "email").toLowerCase();
  const password = s(formData, "password");
  if (!name || !email || !password) return { error: "Name, email and password are required." };
  if (!/^\S+@\S+\.\S+$/.test(email)) return { error: "That doesn't look like an email address." };
  if (password.length < 8) return { error: "Password must be at least 8 characters." };

  let user;
  try {
    user = await prisma.user.create({ data: { name, email, passwordHash: hashPassword(password) } });
  } catch (e) {
    if (isUniqueError(e)) return { error: "An account with that email already exists - sign in instead." };
    throw e;
  }
  await sendVerification(user);
  await createSession(user.id);
  redirect("/admin");
}

async function sendVerification(user: { id: string; name: string; email: string }) {
  const url = `${await appUrl()}/verify-email?token=${encodeURIComponent(signVerifyToken(user))}`;
  void sendEmail(user.email, verifyEmail(user.name, url), { from: SENDERS.onboarding });
}

export async function resendVerification(): Promise<ActionState> {
  const user = await requireUser();
  if (user.emailVerifiedAt) return { ok: true };
  await sendVerification(user);
  return { ok: true };
}

export async function logout() {
  await destroySession();
  redirect("/login");
}

export async function requestPasswordReset(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const email = s(formData, "email").toLowerCase();
  if (!email) return { error: "Enter your email address." };

  const user = await prisma.user.findUnique({ where: { email } });
  if (user) {
    const url = `${await appUrl()}/reset-password?token=${encodeURIComponent(signResetToken(user))}`;
    void sendEmail(email, resetPasswordEmail(user.name, url), { from: SENDERS.noReply });
  }
  // same answer whether or not the account exists - no user enumeration
  return { ok: true };
}

export async function resetPassword(token: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const password = s(formData, "password");
  if (password.length < 8) return { error: "Password must be at least 8 characters." };
  if (password !== s(formData, "confirm")) return { error: "Passwords don't match." };

  const user = await verifyResetToken(token);
  if (!user) return { error: "This reset link is invalid or has expired - request a new one." };

  await prisma.user.update({ where: { id: user.id }, data: { passwordHash: hashPassword(password) } });
  // the reset link arrived by email, so the address is proven
  if (!user.emailVerifiedAt) await markEmailVerified(user.id);
  await createSession(user.id);
  redirect("/admin");
}

// ---- profile ----

export async function updateProfile(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const admin = await requireUser();
  const name = s(formData, "name");
  if (!name) return { error: "Name is required." };
  await prisma.user.update({ where: { id: admin.id }, data: { name } });
  revalidatePath("/admin", "layout");
  return { ok: true };
}

export async function changePassword(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const admin = await requireUser();
  const next = s(formData, "newPassword");
  if (next.length < 8) return { error: "New password must be at least 8 characters." };
  if (next !== s(formData, "confirm")) return { error: "Passwords don't match." };
  if (admin.passwordHash && !verifyPassword(s(formData, "currentPassword"), admin.passwordHash)) {
    return { error: "Current password is incorrect." };
  }
  await prisma.user.update({ where: { id: admin.id }, data: { passwordHash: hashPassword(next) } });
  return { ok: true };
}

export async function unlinkGoogle(): Promise<ActionState> {
  const admin = await requireUser();
  if (!admin.passwordHash) return { error: "Set a password first, or you'd be locked out." };
  await prisma.user.update({ where: { id: admin.id }, data: { googleId: null } });
  revalidatePath("/admin/profile");
  return { ok: true };
}
