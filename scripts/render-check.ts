// Seeds one tournament per sport with some scoring data, then fetches every admin and
// public page from a running dev server as the owner and as an anonymous viewer.
// Run (with `npm run dev` up): npm run check:pages -- http://localhost:3000
import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID, createHmac } from "node:crypto";
import { prisma } from "../src/lib/prisma";
import { generateStage } from "../src/lib/tournament/generate";
import { defaultSettings, SPORTS, SPORT_ORDER } from "../src/lib/sports/meta";
import type { Sport } from "../src/generated/prisma/enums";

const base = process.argv[2] ?? "http://localhost:3123";
const tag = `render-check-${Date.now()}`;

function sessionCookie(uid: string) {
  const data = Buffer.from(JSON.stringify({ uid, exp: Date.now() + 3600_000 })).toString("base64url");
  const sig = createHmac("sha256", process.env.AUTH_SECRET!).update(data).digest("base64url");
  return `lc_session=${data}.${sig}`;
}

async function get(path: string, cookie?: string) {
  const res = await fetch(base + path, { headers: cookie ? { cookie } : {}, redirect: "manual" });
  const html = await res.text();
  const broken = /Application error|Unhandled Runtime Error|__next_error__/.test(html);
  return { status: res.status, broken, html };
}

async function seed(ownerId: string, sport: Sport, settings: Record<string, unknown>) {
  const meta = SPORTS[sport];
  const br = settings.mode === "BATTLE_ROYALE";
  const t = await prisma.tournament.create({
    data: {
      slug: randomUUID(),
      ownerId,
      sport,
      name: `${tag} ${sport} ${String(settings.mode ?? "")}`,
      status: "LIVE",
      currency: "PKR",
      ...(meta.settingsModel ? { [meta.settingsModel]: { create: settings } } : {}),
      stages: { create: { order: 1, name: "Main", type: br ? "LEADERBOARD" : "ROUND_ROBIN", bestOf: 3 } },
      prizes: { create: [{ place: 1, label: "Champion", amount: 10000 }, { label: "MVP", reward: "Headset" }] },
      announcements: { create: { body: "Welcome!" } },
    },
    include: { stages: true },
  });
  for (let i = 0; i < 4; i++) {
    await prisma.team.create({
      data: {
        tournamentId: t.id,
        name: `Team ${i + 1}`,
        roster: {
          create: Array.from({ length: 5 }, (_, j) => ({
            player: { create: { ownerId, name: `P${i + 1}-${j + 1}`, email: j === 0 ? `${tag}-${sport}-${settings.mode ?? "x"}-${i}@example.com` : null } },
          })),
        },
      },
    });
  }
  const gen = await generateStage(t.stages[0].id);
  assert.ok("ok" in gen, JSON.stringify(gen));

  const fx = await prisma.fixture.findFirst({ where: { stageId: t.stages[0].id }, include: { homeTeam: { include: { roster: true } }, awayTeam: { include: { roster: true } } } });
  if (br) {
    const m = await prisma.brMatch.findFirstOrThrow({ where: { stageId: t.stages[0].id }, include: { results: true } });
    for (const [i, r] of m.results.entries()) {
      await prisma.brResult.update({ where: { id: r.id }, data: { placement: i + 1, kills: 5 - i } });
    }
    await prisma.brMatch.update({ where: { id: m.id }, data: { status: "COMPLETED", completedAt: new Date(), roomId: "ROOM123", roomPassword: "SECRETPW" } });
  } else if (fx) {
    const h = fx.homeTeam!.roster.map((r) => r.playerId);
    const a = fx.awayTeam!.roster.map((r) => r.playerId);
    await prisma.fixture.update({ where: { id: fx.id }, data: { status: "LIVE", scoreHome: 1, scoreAway: 0 } });
    if (sport === "CRICKET") {
      const inn = await prisma.cricketInnings.create({ data: { fixtureId: fx.id, number: 1, battingSide: "HOME" } });
      await prisma.cricketMatch.create({ data: { fixtureId: fx.id, tossWinner: "HOME", tossDecision: "BAT" } });
      const balls = [
        { batRuns: 4, boundary: true }, { batRuns: 1 }, { extra: "WIDE" as const, extraRuns: 1 }, { batRuns: 0, wicket: "BOWLED" as const },
        { batRuns: 6, boundary: true }, { batRuns: 2 }, { extra: "NO_BALL" as const, extraRuns: 1, byes: 1 },
      ];
      let striker = h[0], non = h[1];
      for (const [i, b] of balls.entries()) {
        await prisma.cricketBall.create({ data: { inningsId: inn.id, seq: i + 1, over: i < 7 ? 0 : 1, strikerId: striker, nonStrikerId: non, bowlerId: a[0], ...b } });
        if (b.wicket) striker = h[2];
      }
    } else if (sport === "FOOTBALL") {
      await prisma.footballEvent.createMany({ data: [
        { fixtureId: fx.id, side: "HOME", type: "GOAL", minute: 12, playerId: h[0], relatedPlayerId: h[1] },
        { fixtureId: fx.id, side: "AWAY", type: "YELLOW", minute: 30, playerId: a[0] },
      ] });
    } else if (sport === "CS2") {
      await prisma.csMap.create({ data: { fixtureId: fx.id, number: 1, mapName: "Mirage", scoreHome: 13, scoreAway: 9, stats: { create: [{ playerId: h[0], kills: 20, deaths: 10, assists: 3, adr: 90 }, { playerId: a[0], kills: 12, deaths: 18, assists: 2 }] } } });
    } else if (sport === "DOTA2") {
      await prisma.dotaGame.create({ data: { fixtureId: fx.id, number: 1, winner: "HOME", durationMin: 38, stats: { create: [{ playerId: h[0], hero: "Pudge", kills: 8, deaths: 2, assists: 10 }] } } });
    } else if (sport === "CODM") {
      await prisma.codmMap.create({ data: { fixtureId: fx.id, number: 1, mode: "HARDPOINT", mapName: "Summit", scoreHome: 250, scoreAway: 180, stats: { create: [{ playerId: h[0], kills: 30, deaths: 20, assists: 5 }] } } });
    } else if (sport === "PUBG") {
      await prisma.pubgTdmRound.create({ data: { fixtureId: fx.id, number: 1, map: "Warehouse", killsHome: 40, killsAway: 33, stats: { create: [{ playerId: h[0], kills: 12, deaths: 6 }] } } });
    }
  }
  return { t, fixtureId: fx?.id };
}

async function main() {
  const user = await prisma.user.create({ data: { email: `${tag}@example.com`, name: "Render Check", emailVerifiedAt: new Date() } });
  const cookie = sessionCookie(user.id);
  const failures: string[] = [];
  try {
    const cases: [Sport, Record<string, unknown>][] = SPORT_ORDER.map((s) => [s, defaultSettings(s)]);
    cases.push(["PUBG", { ...defaultSettings("PUBG"), mode: "TDM" }], ["CODM", { ...defaultSettings("CODM"), mode: "BATTLE_ROYALE" }]);
    for (const [sport, settings] of cases) {
      const { t, fixtureId } = await seed(user.id, sport, settings);
      const label = `${sport}/${settings.mode ?? "-"}`;
      const admin = ["", "/teams", "/stages", "/prizes", "/staff", "/settings", ...(fixtureId ? [`/fixtures/${fixtureId}`] : [])].map((p) => `/admin/tournaments/${t.id}${p}`);
      const pub = ["", "?tab=standings", "?tab=stats", "?tab=teams", ...(fixtureId ? [`/fixtures/${fixtureId}`] : [])].map((p) => `/t/${t.slug}${p}`);
      for (const path of admin) {
        const r = await get(path, cookie);
        if (r.status !== 200 || r.broken) failures.push(`${label} ${r.status}${r.broken ? " ERROR" : ""} ${path}`);
      }
      for (const path of pub) {
        const r = await get(path);
        if (r.status !== 200 || r.broken) failures.push(`${label} ${r.status}${r.broken ? " ERROR" : ""} ${path}`);
        if (/SECRETPW|@example\.com/.test(r.html)) failures.push(`${label} LEAK (room password or email) on public ${path}`);
      }
      // anonymous viewer can't reach admin
      const anon = await get(`/admin/tournaments/${t.id}`);
      if (anon.status === 200 && !anon.html.includes("login")) failures.push(`${label} admin reachable anonymously`);
    }
    for (const path of ["/admin", "/admin/tournaments/new", "/admin/profile"]) {
      const r = await get(path, cookie);
      if (r.status !== 200 || r.broken) failures.push(`${r.status} ${path}`);
    }
    console.log(failures.length ? `FAILURES:\n${failures.join("\n")}` : "render check: all pages OK");
  } finally {
    await prisma.tournament.deleteMany({ where: { ownerId: user.id } });
    await prisma.player.deleteMany({ where: { ownerId: user.id } });
    await prisma.user.delete({ where: { id: user.id } });
  }
}

main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
