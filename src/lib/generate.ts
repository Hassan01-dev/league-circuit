import { prisma } from "@/lib/prisma";
import { resolveInitialByes } from "@/lib/match-engine";
import {
  doubleElimination,
  pairKey,
  roundRobinRounds,
  singleElimination,
  swissPairings,
  type BracketMatch,
} from "@/lib/formats";
import { h2hStandings } from "@/lib/standings";

export type GenResult = { error: string } | { ok: true };

const ACTIVE = ["PENDING", "CONFIRMED", "CHECKED_IN"] as const;

export async function loadStage(stageId: string) {
  return prisma.stage.findUniqueOrThrow({
    where: { id: stageId },
    include: {
      tournament: {
        include: {
          teams: {
            where: { status: { in: [...ACTIVE] } },
            orderBy: [{ seed: { sort: "asc", nulls: "last" } }, { id: "asc" }],
          },
        },
      },
      matches: { select: { id: true } },
    },
  });
}

export async function generateForStage(stageId: string): Promise<GenResult> {
  const stage = await loadStage(stageId);
  if (stage.matches.length > 0) return { error: "Stage already has matches - clear them first." };
  const teamIds = stage.tournament.teams.map((t) => t.id);
  if (teamIds.length < 2) return { error: "Register at least 2 teams first." };
  const { maxTeams } = stage.tournament;
  if (maxTeams != null && teamIds.length < maxTeams) {
    return {
      error: `This tournament requires ${maxTeams} registered teams to generate matches (currently ${teamIds.length}).`,
    };
  }
  const settings = (stage.settings ?? {}) as { groups?: number; lobbies?: number; bestOf?: number };
  const bestOf = settings.bestOf ?? 1;

  switch (stage.type) {
    case "ROUND_ROBIN":
      await createRoundRobin(stageId, teamIds, bestOf, null);
      break;
    case "GROUP": {
      const groupCount = Math.max(1, Math.min(settings.groups ?? 2, Math.floor(teamIds.length / 2)));
      // snake distribution by seed
      const buckets: string[][] = Array.from({ length: groupCount }, () => []);
      teamIds.forEach((id, i) => {
        const dir = Math.floor(i / groupCount) % 2;
        const g = dir === 0 ? i % groupCount : groupCount - 1 - (i % groupCount);
        buckets[g].push(id);
      });
      for (let g = 0; g < groupCount; g++) {
        const group = await prisma.group.create({
          data: {
            stageId,
            name: `Group ${String.fromCharCode(65 + g)}`,
            teams: { create: buckets[g].map((id) => ({ tournamentTeamId: id })) },
          },
        });
        await createRoundRobin(stageId, buckets[g], bestOf, group.id);
      }
      break;
    }
    case "SINGLE_ELIMINATION":
    case "DOUBLE_ELIMINATION": {
      const bracket = stage.type === "SINGLE_ELIMINATION" ? singleElimination(teamIds) : doubleElimination(teamIds);
      await createBracket(stageId, bracket, bestOf);
      await resolveInitialByes(stageId);
      break;
    }
    case "SWISS": {
      const pairs = swissPairings(teamIds, new Set());
      for (let i = 0; i < pairs.length; i++) await createPairMatch(stageId, 1, i, bestOf, pairs[i]);
      break;
    }
    case "LEADERBOARD": {
      const lobbies = settings.lobbies ?? 4;
      for (let r = 1; r <= lobbies; r++) await createLobby(stageId, r, teamIds);
      break;
    }
  }
  return { ok: true };
}

async function createPairMatch(
  stageId: string,
  round: number,
  position: number,
  bestOf: number,
  [a, b]: [string, string],
  groupId: string | null = null,
) {
  await prisma.match.create({
    data: {
      stageId,
      groupId,
      round,
      position,
      bestOf,
      status: "SCHEDULED",
      participants: {
        create: [
          { tournamentTeamId: a, slot: 1 },
          { tournamentTeamId: b, slot: 2 },
        ],
      },
    },
  });
}

async function createRoundRobin(stageId: string, teamIds: string[], bestOf: number, groupId: string | null) {
  const rounds = roundRobinRounds(teamIds);
  for (let r = 0; r < rounds.length; r++) {
    for (let p = 0; p < rounds[r].length; p++) {
      await createPairMatch(stageId, r + 1, p, bestOf, rounds[r][p], groupId);
    }
  }
}

async function createBracket(stageId: string, bracket: BracketMatch[], bestOf: number) {
  const idByKey = new Map<string, string>();
  for (const bm of bracket) {
    const created = await prisma.match.create({
      data: {
        stageId,
        round: bm.round,
        position: bm.position,
        bracket: bm.bracket,
        bestOf,
        name: bm.bracket === "GRAND_FINAL" ? "Grand Final" : null,
        status: (bm.slots?.length ?? 0) >= 2 ? "SCHEDULED" : "PENDING",
        participants: { create: (bm.slots ?? []).map((sl) => ({ tournamentTeamId: sl.teamId, slot: sl.slot })) },
      },
    });
    idByKey.set(bm.key, created.id);
  }
  for (const bm of bracket) {
    if (!bm.winnerNextKey && !bm.loserNextKey) continue;
    await prisma.match.update({
      where: { id: idByKey.get(bm.key)! },
      data: {
        winnerNextMatchId: bm.winnerNextKey ? idByKey.get(bm.winnerNextKey) : null,
        winnerNextSlot: bm.winnerNextSlot ?? null,
        loserNextMatchId: bm.loserNextKey ? idByKey.get(bm.loserNextKey) : null,
        loserNextSlot: bm.loserNextSlot ?? null,
      },
    });
  }
}

async function createLobby(stageId: string, round: number, teamIds: string[]) {
  await prisma.match.create({
    data: {
      stageId,
      round,
      position: 0,
      name: `Lobby ${round}`,
      status: "SCHEDULED",
      participants: { create: teamIds.map((id, i) => ({ tournamentTeamId: id, slot: i + 1 })) },
    },
  });
}

export async function addLobbyToStage(stageId: string): Promise<GenResult> {
  const stage = await loadStage(stageId);
  const last = await prisma.match.aggregate({ where: { stageId }, _max: { round: true } });
  await createLobby(
    stageId,
    (last._max.round ?? 0) + 1,
    stage.tournament.teams.map((t) => t.id),
  );
  return { ok: true };
}

export async function generateNextSwissRound(stageId: string): Promise<GenResult> {
  const stage = await loadStage(stageId);
  const matches = await prisma.match.findMany({ where: { stageId }, include: { participants: true } });
  if (matches.some((m) => m.status !== "COMPLETED" && m.status !== "CANCELLED")) {
    return { error: "Finish the current round first." };
  }
  const settings = (stage.settings ?? {}) as { rounds?: number; bestOf?: number };
  const rounds = settings.rounds ?? 5;
  const currentRound = Math.max(...matches.map((m) => m.round ?? 0), 0);
  if (currentRound >= rounds) return { error: "All swiss rounds are done." };

  const teamIds = stage.tournament.teams.map((t) => t.id);
  const standings = h2hStandings(matches, teamIds, (stage.tournament.pointsConfig as never) ?? undefined);
  const played = new Set(
    matches
      .filter((m) => m.participants.length === 2)
      .map((m) => pairKey(m.participants[0].tournamentTeamId, m.participants[1].tournamentTeamId)),
  );
  const pairs = swissPairings(
    standings.map((r) => r.teamId),
    played,
  );
  for (let i = 0; i < pairs.length; i++) {
    await createPairMatch(stageId, currentRound + 1, i, settings.bestOf ?? 1, pairs[i]);
  }
  return { ok: true };
}

// build the knockout stage from group standings (top `qualify` per group, cross-seeded)
export async function generateKnockoutFromGroups(groupStageId: string, knockoutStageId: string): Promise<GenResult> {
  const groupStage = await prisma.stage.findUniqueOrThrow({
    where: { id: groupStageId },
    include: {
      tournament: true,
      groups: { include: { teams: true } },
      matches: { include: { participants: true } },
    },
  });
  const knockout = await prisma.stage.findUniqueOrThrow({
    where: { id: knockoutStageId },
    include: { matches: { select: { id: true } } },
  });
  if (knockout.matches.length > 0) return { error: "Knockout stage already has matches - clear them first." };
  if (groupStage.matches.some((m) => m.status !== "COMPLETED" && m.status !== "CANCELLED")) {
    return { error: "Finish all group matches first." };
  }
  const { maxTeams } = groupStage.tournament;
  if (maxTeams != null) {
    const activeTeamCount = await prisma.tournamentTeam.count({
      where: { tournamentId: groupStage.tournamentId, status: { in: [...ACTIVE] } },
    });
    if (activeTeamCount < maxTeams) {
      return {
        error: `This tournament requires ${maxTeams} registered teams to generate matches (currently ${activeTeamCount}).`,
      };
    }
  }

  const qualify = ((groupStage.settings ?? {}) as { qualify?: number }).qualify ?? 2;
  const perGroup = groupStage.groups.map((g) => {
    const ids = g.teams.map((t) => t.tournamentTeamId);
    const groupMatches = groupStage.matches.filter((m) => m.groupId === g.id);
    return h2hStandings(groupMatches, ids, (groupStage.tournament.pointsConfig as never) ?? undefined).slice(
      0,
      qualify,
    );
  });

  // interleave groups (A1, B1, A2, B2...) so #1s meet #2s of other groups first
  const seeds: string[] = [];
  for (let rank = 0; rank < qualify; rank++) {
    for (const rows of perGroup) if (rows[rank]) seeds.push(rows[rank].teamId);
  }
  if (seeds.length < 2) return { error: "Not enough qualified teams." };

  const bestOf = ((knockout.settings ?? {}) as { bestOf?: number }).bestOf ?? 1;
  const bracket = knockout.type === "DOUBLE_ELIMINATION" ? doubleElimination(seeds) : singleElimination(seeds);
  await createBracket(knockoutStageId, bracket, bestOf);
  await resolveInitialByes(knockoutStageId);
  return { ok: true };
}
