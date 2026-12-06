import { type NextRequest, NextResponse } from "next/server";
import { getUser, signToken } from "@/lib/auth";

// Step 1 of the OAuth code flow: send the user to Google's consent screen.
// ?mode=link attaches Google to the signed-in account instead of signing in.
export async function GET(req: NextRequest) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) return NextResponse.redirect(new URL("/login?error=google_not_configured", req.url));

  const mode = req.nextUrl.searchParams.get("mode") === "link" ? "link" : "login";
  let uid: string | undefined;
  if (mode === "link") {
    const admin = await getUser();
    if (!admin) return NextResponse.redirect(new URL("/login", req.url));
    uid = admin.id;
  }

  // signed state doubles as the CSRF token
  const state = signToken({ mode, uid, exp: Date.now() + 10 * 60_000 });
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", `${req.nextUrl.origin}/api/auth/callback/google`);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", state);
  url.searchParams.set("prompt", "select_account");
  return NextResponse.redirect(url);
}
