"use server";

import { prisma } from "@/lib/prisma";
import { fixtureAccess } from "@/lib/access";
import { revalidateTournament } from "@/lib/revalidate";
import { completeFixture, isKnockout, reopenFixture, saveLiveScore } from "@/lib/tournament/results";
import { getFixtureForScoring, sidePlayers, type ScoringFixture } from "@/lib/tournament/queries";
import { num, opt, s, type ActionState } from "@/lib/form";
import { codmMap, csMap, dotaGame, kindOf, rollup, tdmRound, type Kind, type Side } from "./engine";
import { loadMaps, MODE_LABEL, STAT_COLS } from "./data";
import type { CodmMpMode } from "@/generated/prisma/enums";

const DENIED = { error: "You can't score this fixture." };

async function load(fixtureId: string) {
  const a = await fixtureAccess(fixtureId, "SCORER");
  if (!a) return DENIED;
  const f = await getFixtureForScoring(fixtureId);
  const kind = f && kindOf(f.tournament.sport);
  if (!f || !kind) return { error: "Fixture not found." };
  return { a, f, kind };
}

const sideOf = (fd: FormData, name: string): Side | null => {
  const v = s(fd, name);
  return v === "HOME" || v === "AWAY" ? v : null;
};

// recompute maps won, push the live score, and finish the fixture once the series is decided
async function sync(f: ScoringFixture, kind: Kind, slug: string): Promise<ActionState> {
  const maps = await loadMaps(kind, { fixtureId: f.id });
  const series = rollup(maps.map((m) => m.winner), f.bestOf, isKnockout(f));
  await saveLiveScore(f.id, { scoreHome: series.home, scoreAway: series.away });
  let out: ActionState = { ok: true };
  if (series.finished) {
    const res = await completeFixture(f.id, {
      scoreHome: series.home,
      scoreAway: series.away,
      outcome: series.winner ? "DECIDED" : "DRAW",
      winner: series.winner,
      resultNote: series.note,
    });
    if ("error" in res) out = { error: `Map saved, but the series can't be finished: ${res.error}` };
  }
  revalidateTournament(f.tournamentId, slug);
  return out;
}

export async function saveMap(fixtureId: string, number: number, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await load(fixtureId);
  if ("error" in ctx) return ctx;
  const { a, f, kind } = ctx;
  if (f.status === "COMPLETED") return { error: "Reopen the result before changing maps." };
  if (!f.homeTeamId || !f.awayTeamId) return { error: "Both teams must be known first." };
  const knockout = isKnockout(f);
  // knockouts may go past bestOf with decider maps while the series is level (see rollup)
  if (!Number.isInteger(number) || number < 1 || (!knockout && number > f.bestOf)) return { error: `Map number must be 1-${f.bestOf}.` };
  const existing = await loadMaps(kind, { fixtureId });
  if (!existing.some((m) => m.number === number)) {
    if (number !== existing.length + 1) return { error: "Enter maps in order." };
    if (rollup(existing.map((m) => m.winner), f.bestOf, knockout).finished) return { error: "The series is already decided." };
  }

  let bad = false;
  const int = (name: string) => {
    const v = num(fd, name);
    if (v === null) return null;
    if (!Number.isInteger(v) || v < 0) bad = true;
    return v;
  };
  const dec = (name: string) => {
    const v = num(fd, name);
    if (v !== null && v < 0) bad = true;
    return v;
  };

  // per-player rows - only players on that side's roster/lineup are read, so nobody else can be credited
  const rows: { playerId: string; kills: number; deaths: number; assists: number; adr: number | null; hero: string | null; netWorth: number | null }[] = [];
  const trackStats = kind !== "DOTA" || (f.tournament.dota?.trackHeroes ?? true);
  const seen = new Set<string>();
  for (const side of ["HOME", "AWAY"] as const) {
    for (const p of sidePlayers(f, side)) {
      if (!trackStats || seen.has(p.id)) continue;
      seen.add(p.id);
      const v: Record<string, number | string | null> = {};
      for (const c of STAT_COLS[kind]) {
        const name = `${c.key}_${p.id}`;
        v[c.field] = c.text ? opt(fd, name) : c.decimal ? dec(name) : int(name);
      }
      if (Object.values(v).every((x) => x === null)) continue;
      rows.push({
        playerId: p.id,
        kills: (v.kills as number | null) ?? 0,
        deaths: (v.deaths as number | null) ?? 0,
        assists: (v.assists as number | null) ?? 0,
        adr: (v.adr as number | null) ?? null,
        hero: (v.hero as string | null)?.slice(0, 40) ?? null,
        netWorth: (v.netWorth as number | null) ?? null,
      });
    }
  }

  const scoreHome = int("scoreHome") ?? 0;
  const scoreAway = int("scoreAway") ?? 0;
  const mapName = opt(fd, "mapName")?.slice(0, 60) ?? null;
  const durationMin = int("durationMin");
  if (bad) return { error: "Numbers must be whole and 0 or more (ADR can have decimals)." };
  const key = { fixtureId_number: { fixtureId, number } };

  switch (kind) {
    case "CS": {
      const rules = f.tournament.cs ?? { roundsToWin: 13, overtime: true, mapVeto: true };
      const res = csMap(scoreHome, scoreAway, rules);
      if ("error" in res) return res;
      const data = { mapName, scoreHome, scoreAway, pickedBy: rules.mapVeto ? sideOf(fd, "pickedBy") : null };
      await prisma.$transaction(async (tx) => {
        const m = await tx.csMap.upsert({ where: key, create: { fixtureId, number, ...data }, update: data });
        await tx.csPlayerStat.deleteMany({ where: { mapId: m.id } });
        await tx.csPlayerStat.createMany({
          data: rows.map((r) => ({ mapId: m.id, playerId: r.playerId, kills: r.kills, deaths: r.deaths, assists: r.assists, adr: r.adr })),
        });
      });
      break;
    }
    case "DOTA": {
      const res = dotaGame(sideOf(fd, "winner"));
      if ("error" in res) return res;
      const data = {
        radiant: sideOf(fd, "radiant") ?? "HOME",
        winner: res.winner,
        durationMin,
        killsHome: int("scoreHome"),
        killsAway: int("scoreAway"),
      };
      await prisma.$transaction(async (tx) => {
        const m = await tx.dotaGame.upsert({ where: key, create: { fixtureId, number, ...data }, update: data });
        await tx.dotaPlayerStat.deleteMany({ where: { gameId: m.id } });
        await tx.dotaPlayerStat.createMany({
          data: rows.map((r) => ({ gameId: m.id, playerId: r.playerId, hero: r.hero, kills: r.kills, deaths: r.deaths, assists: r.assists, netWorth: r.netWorth })),
        });
      });
      break;
    }
    case "CODM": {
      const res = codmMap(scoreHome, scoreAway);
      if ("error" in res) return res;
      const picked = s(fd, "mode");
      const mode = (picked in MODE_LABEL ? picked : (f.tournament.codm?.modeRotation[number - 1] ?? "HARDPOINT")) as CodmMpMode;
      const data = { mode, mapName, scoreHome, scoreAway };
      await prisma.$transaction(async (tx) => {
        const m = await tx.codmMap.upsert({ where: key, create: { fixtureId, number, ...data }, update: data });
        await tx.codmPlayerStat.deleteMany({ where: { mapId: m.id } });
        await tx.codmPlayerStat.createMany({
          data: rows.map((r) => ({ mapId: m.id, playerId: r.playerId, kills: r.kills, deaths: r.deaths, assists: r.assists })),
        });
      });
      break;
    }
    case "TDM": {
      const res = tdmRound(scoreHome, scoreAway, f.tournament.pubg?.killLimit ?? 40);
      if ("error" in res) return res;
      const data = { map: mapName, killsHome: scoreHome, killsAway: scoreAway };
      await prisma.$transaction(async (tx) => {
        const m = await tx.pubgTdmRound.upsert({ where: key, create: { fixtureId, number, ...data }, update: data });
        await tx.pubgTdmPlayerStat.deleteMany({ where: { roundId: m.id } });
        await tx.pubgTdmPlayerStat.createMany({
          data: rows.map((r) => ({ roundId: m.id, playerId: r.playerId, kills: r.kills, deaths: r.deaths })),
        });
      });
      break;
    }
  }
  return sync(f, kind, a.tournament.slug);
}

export async function deleteMap(fixtureId: string, number: number): Promise<ActionState> {
  const ctx = await load(fixtureId);
  if ("error" in ctx) return ctx;
  const { a, f, kind } = ctx;
  if (f.status === "COMPLETED") return { error: "Reopen the result before changing maps." };
  const where = { fixtureId, number };
  if (kind === "CS") await prisma.csMap.deleteMany({ where });
  if (kind === "DOTA") await prisma.dotaGame.deleteMany({ where });
  if (kind === "CODM") await prisma.codmMap.deleteMany({ where });
  if (kind === "TDM") await prisma.pubgTdmRound.deleteMany({ where });
  return sync(f, kind, a.tournament.slug);
}

export async function walkover(fixtureId: string, winner: Side): Promise<ActionState> {
  const ctx = await load(fixtureId);
  if ("error" in ctx) return ctx;
  if (ctx.f.status === "COMPLETED") return { error: "Reopen the result first." };
  if (winner !== "HOME" && winner !== "AWAY") return { error: "Pick a winner." };
  const res = await completeFixture(fixtureId, { scoreHome: 0, scoreAway: 0, outcome: "WALKOVER", winner, resultNote: "Walkover" });
  if ("error" in res) return res;
  revalidateTournament(ctx.a.tournament.id, ctx.a.tournament.slug);
  return { ok: true };
}

export async function reopen(fixtureId: string): Promise<ActionState> {
  const a = await fixtureAccess(fixtureId, "SCORER");
  if (!a) return DENIED;
  const res = await reopenFixture(fixtureId);
  if ("error" in res) return res;
  revalidateTournament(a.tournament.id, a.tournament.slug);
  return { ok: true };
}
