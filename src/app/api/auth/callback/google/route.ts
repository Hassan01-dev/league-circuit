import { type NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createSession, markEmailVerified, verifyToken } from "@/lib/auth";
import { sendEmail, SENDERS, welcomeEmail } from "@/lib/email";
import { isUniqueError } from "@/lib/form";

interface GoogleClaims {
  sub: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
}

// the id_token comes straight from Google's token endpoint over TLS,
// so decoding its payload without re-verifying the signature is safe
function decodeIdToken(idToken: string): GoogleClaims | null {
  try {
    return JSON.parse(Buffer.from(idToken.split(".")[1], "base64url").toString());
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  const fail = (error: string, to = "/login") => NextResponse.redirect(new URL(`${to}?error=${error}`, req.url));

  const code = req.nextUrl.searchParams.get("code");
  const state = verifyToken<{ mode: "login" | "link"; uid?: string }>(
    req.nextUrl.searchParams.get("state") ?? undefined,
  );
  if (!code || !state) return fail("google_failed");

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      redirect_uri: `${req.nextUrl.origin}/api/auth/callback/google`,
      grant_type: "authorization_code",
    }),
  });
  if (!res.ok) return fail("google_failed");
  const claims = decodeIdToken((await res.json()).id_token ?? "");
  if (!claims?.sub) return fail("google_failed");

  // ---- link mode: attach Google to the signed-in account ----
  if (state.mode === "link" && state.uid) {
    try {
      await prisma.user.update({ where: { id: state.uid }, data: { googleId: claims.sub } });
    } catch (e) {
      if (isUniqueError(e)) return fail("google_already_linked", "/admin/profile");
      throw e;
    }
    return NextResponse.redirect(new URL("/admin/profile?linked=1", req.url));
  }

  // ---- login mode: find by googleId, else attach by verified email, else create ----
  let user = await prisma.user.findUnique({ where: { googleId: claims.sub } });
  if (!user && claims.email && claims.email_verified) {
    const byEmail = await prisma.user.findUnique({ where: { email: claims.email.toLowerCase() } });
    if (byEmail) {
      user = await prisma.user.update({
        where: { id: byEmail.id },
        // unverified password account with this address may have been pre-registered by
        // someone else - Google just proved ownership, so drop that password
        data: { googleId: claims.sub, ...(byEmail.emailVerifiedAt ? {} : { passwordHash: null }) },
      });
    }
  }
  if (!user) {
    if (!claims.email || !claims.email_verified) return fail("google_no_email");
    user = await prisma.user.create({
      data: {
        email: claims.email.toLowerCase(),
        name: claims.name ?? claims.email.split("@")[0],
        googleId: claims.sub,
        avatarUrl: claims.picture ?? null,
      },
    });
    void sendEmail(user.email, welcomeEmail(user.name, req.nextUrl.origin), { from: SENDERS.onboarding });
  }

  if (!user.emailVerifiedAt && claims.email_verified && claims.email?.toLowerCase() === user.email) {
    await markEmailVerified(user.id);
  }
  await createSession(user.id);
  return NextResponse.redirect(new URL("/admin", req.url));
}
