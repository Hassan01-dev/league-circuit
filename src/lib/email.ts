// Resend integration (plain REST, no SDK) + branded email templates.
// Sending is best-effort: auth flows must never fail because email did.
//
// Senders (domain must be verified in Resend):
//   onboarding@ - welcome emails
//   no-reply@   - transactional (password reset)
//   support@    - contact-form forwarding (reply-to set to the visitor)

const DOMAIN = process.env.EMAIL_DOMAIN ?? "leaguecircuit.com";
export const SENDERS = {
  onboarding: `LeagueCircuit <onboarding@${DOMAIN}>`,
  noReply: `LeagueCircuit <no-reply@${DOMAIN}>`,
  support: `LeagueCircuit Support <support@${DOMAIN}>`,
} as const;

const GOLD = "#d9a53f";
const BG = "#17181c";
const CARD = "#1f2127";

function shell(title: string, bodyHtml: string) {
  return `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:${BG};font-family:Arial,Helvetica,sans-serif;color:#e8e6df;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BG};padding:32px 16px;">
      <tr><td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:${CARD};border-radius:12px;border:1px solid #2c2e36;">
          <tr><td style="padding:28px 32px 0;">
            <span style="font-size:20px;font-weight:bold;letter-spacing:0.5px;">
              <span style="color:#ffffff;">League</span><span style="color:${GOLD};">Circuit</span>
            </span>
          </td></tr>
          <tr><td style="padding:20px 32px 8px;">
            <h1 style="margin:0;font-size:22px;color:#ffffff;">${title}</h1>
          </td></tr>
          <tr><td style="padding:0 32px 28px;font-size:14px;line-height:1.6;color:#b9b6ac;">
            ${bodyHtml}
          </td></tr>
        </table>
        <p style="max-width:520px;margin:16px auto 0;font-size:11px;color:#6b6d76;">
          LeagueCircuit - open-source esports tournament management.
          You received this email because of activity on your LeagueCircuit account.
        </p>
      </td></tr>
    </table>
  </body>
</html>`;
}

function button(url: string, label: string) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:20px 0;"><tr><td style="background:${GOLD};border-radius:8px;">
    <a href="${url}" style="display:inline-block;padding:11px 22px;font-size:14px;font-weight:bold;color:#1d1503;text-decoration:none;">${label}</a>
  </td></tr></table>`;
}

export function welcomeEmail(name: string, appUrl: string) {
  return {
    subject: "Welcome to LeagueCircuit 🏆",
    html: shell(
      `Welcome, ${esc(name)}!`,
      `<p>Your account is ready. Here's how to run your first tournament:</p>
       <ol style="padding-left:18px;margin:12px 0;">
         <li>Add teams and players (or let the roster picker create them on the fly)</li>
         <li>Create a tournament - pick a game and format, everything else is optional</li>
         <li>Generate the bracket, enter scores, and share the public link</li>
       </ol>
       <p>Spectators watch live - brackets, scorecards, and stats - without an account.</p>
       ${button(`${appUrl}/admin`, "Open your dashboard")}`,
    ),
  };
}

export function resetPasswordEmail(name: string, resetUrl: string) {
  return {
    subject: "Reset your LeagueCircuit password",
    html: shell(
      "Reset your password",
      `<p>Hi ${esc(name)},</p>
       <p>Someone (hopefully you) asked to reset the password for this account. The link below is valid for <strong>1 hour</strong> and works once:</p>
       ${button(resetUrl, "Choose a new password")}
       <p>If you didn't request this, you can safely ignore this email - your password stays unchanged.</p>`,
    ),
  };
}

// dev fallback: deliver to Mailpit (view at http://localhost:8025) via its HTTP API
async function sendViaMailpit(to: string, email: { subject: string; html: string }, from: string, replyTo?: string) {
  const base = process.env.MAILPIT_URL ?? "http://localhost:8025";
  const match = from.match(/^(.*?)\s*<(.+)>$/); // "Name <addr>" -> parts
  const sender = match ? { Name: match[1], Email: match[2] } : { Email: from };
  try {
    const res = await fetch(`${base}/api/v1/send`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        From: sender,
        To: [{ Email: to }],
        Subject: email.subject,
        HTML: email.html,
        ...(replyTo ? { ReplyTo: [{ Email: replyTo }] } : {}),
      }),
    });
    if (!res.ok) console.error(`[email] mailpit ${res.status}: ${await res.text()}`);
    else console.log(`[email] delivered "${email.subject}" to Mailpit (${base})`);
    return res.ok;
  } catch {
    console.warn(`[email] Mailpit not reachable at ${base} - is it running?`);
    return false;
  }
}

export async function sendEmail(
  to: string,
  email: { subject: string; html: string },
  options: { from?: string; replyTo?: string } = {},
) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    // dev only: no key -> Mailpit. In production a missing key just skips.
    if (process.env.NODE_ENV === "development") {
      return sendViaMailpit(to, email, options.from ?? SENDERS.noReply, options.replyTo);
    }
    console.warn(`[email] RESEND_API_KEY not set - skipping "${email.subject}" to ${to}`);
    return false;
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({
        from: options.from ?? SENDERS.noReply,
        to,
        subject: email.subject,
        html: email.html,
        ...(options.replyTo ? { reply_to: options.replyTo } : {}),
      }),
    });
    if (!res.ok) console.error(`[email] resend ${res.status}: ${await res.text()}`);
    return res.ok;
  } catch (e) {
    console.error("[email] send failed", e);
    return false;
  }
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function verifyEmail(name: string, url: string) {
  return {
    subject: "Confirm your email for LeagueCircuit",
    html: shell(
      "Confirm your email",
      `<p>Hi ${esc(name)},</p>
       <p>Confirm this address to see every tournament you've been added to - as a player or as staff.</p>
       ${button(url, "Confirm email")}
       <p>The link is valid for 3 days.</p>`,
    ),
  };
}

// user-supplied names (organizer, tournament, team) are escaped: these go to third parties
export function staffInviteEmail(inviter: string, tournament: string, role: string, url: string) {
  return {
    subject: `You've been added to run ${tournament}`,
    html: shell(
      "You're on the organizing team",
      `<p><strong style="color:#ffffff;">${esc(inviter)}</strong> added you as <strong>${esc(role.toLowerCase())}</strong> of <strong style="color:#ffffff;">${esc(tournament)}</strong>.</p>
       <p>Sign in (or sign up) with this email address to manage it.</p>
       ${button(url, "Open LeagueCircuit")}`,
    ),
  };
}

export function playerAddedEmail(tournament: string, team: string, url: string) {
  return {
    subject: `You're playing in ${tournament}`,
    html: shell(
      "You've been added to a team",
      `<p>You're on <strong style="color:#ffffff;">${esc(team)}</strong> in <strong style="color:#ffffff;">${esc(tournament)}</strong>.</p>
       <p>Sign up with this email address to see your fixtures, stats and every tournament you play in.</p>
       ${button(url, "View tournament")}`,
    ),
  };
}

export function contactFormEmail(name: string, email: string, message: string) {
  const safe = esc;
  return {
    subject: `Contact form: ${name}`,
    html: shell(
      "New contact form message",
      `<p><strong style="color:#ffffff;">From:</strong> ${safe(name)} &lt;${safe(email)}&gt;</p>
       <p style="white-space:pre-wrap;background:#17181c;border:1px solid #2c2e36;border-radius:8px;padding:14px;">${safe(message)}</p>
       <p>Reply to this email to answer directly.</p>`,
    ),
  };
}
