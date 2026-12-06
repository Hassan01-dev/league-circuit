import "server-only";
import { prisma } from "@/lib/prisma";
import { getAccess } from "@/lib/access";
import { getUser } from "@/lib/auth";
import { brStandings, type BrConfig, type BrResultLike } from "./points";

// PUBG BR and CODM BR keep identical scoring knobs on their own settings tables
export async function brConfig(tournamentId: string): Promise<BrConfig & { teamsPerLobby: number; maps: string[] }> {
  const t = await prisma.tournament.findUniqueOrThrow({
    where: { id: tournamentId },
    include: { pubg: true, codm: true },
  });
  const s = t.pubg ?? t.codm;
  return {
    placementPoints: s?.placementPoints ?? [10, 6, 5, 4, 3, 2, 1, 1],
    killPoints: s?.killPoints ?? 1,
    teamsPerLobby: s?.teamsPerLobby ?? 16,
    maps: s?.maps ?? [],
  };
}

// next lobby with every stage entry in it (or one group's); map rotates through the pool
export async function createBrMatch(stageId: string, group?: string | null) {
  const stage = await prisma.stage.findUniqueOrThrow({ where: { id: stageId }, include: { entries: true } });
  const cfg = await brConfig(stage.tournamentId);
  const last = await prisma.brMatch.aggregate({ where: { stageId }, _max: { number: true } });
  const number = (last._max.number ?? 0) + 1;
  const entries = group ? stage.entries.filter((e) => e.group === group) : stage.entries;
  return prisma.brMatch.create({
    data: {
      stageId,
      number,
      map: cfg.maps.length ? cfg.maps[(number - 1) % cfg.maps.length] : null,
      results: { create: entries.map((e) => ({ teamId: e.teamId })) },
    },
  });
}

export async function brLeaderboard(stageId: string) {
  const stage = await prisma.stage.findUniqueOrThrow({
    where: { id: stageId },
    include: { entries: true, brMatches: { include: { results: true } } },
  });
  const cfg = await brConfig(stage.tournamentId);
  return brStandings(flatResults(stage.brMatches), cfg, stage.entries);
}

export function flatResults(
  matches: { number: number; results: { teamId: string; placement: number | null; kills: number; penalty: number }[] }[],
): BrResultLike[] {
  return matches.flatMap((m) => m.results.map((r) => ({ ...r, matchNumber: m.number })));
}

// everything the admin + public stage views render
export async function brStageData(stageId: string) {
  const stage = await prisma.stage.findUnique({
    where: { id: stageId },
    include: {
      tournament: { select: { id: true, slug: true } },
      entries: {
        include: {
          team: {
            select: {
              id: true,
              name: true,
              tag: true,
              logoUrl: true,
              roster: { select: { player: { select: { id: true, name: true, nickname: true } } } },
            },
          },
        },
        orderBy: [{ group: "asc" }, { seed: "asc" }],
      },
      brMatches: { orderBy: { number: "asc" }, include: { results: { include: { players: true } } } },
    },
  });
  if (!stage) return null;
  return { stage, cfg: await brConfig(stage.tournamentId) };
}

// room ID/password: staff, or a signed-in player on a roster in this tournament. Never anonymous.
export async function canSeeRoom(tournamentId: string) {
  if (await getAccess(tournamentId)) return true;
  const user = await getUser();
  if (!user) return false;
  const n = await prisma.teamPlayer.count({ where: { team: { tournamentId }, player: { userId: user.id } } });
  return n > 0;
}

export function fmtWhen(d: Date | null) {
  return d ? d.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : null;
}
