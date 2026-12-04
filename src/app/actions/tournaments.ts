"use server";

import { revalidatePath } from "next/cache";
import { revalidateTournament as revalidate } from "@/lib/revalidate";
import { redirect } from "next/navigation";
import { requireAdmin, ownsTournament } from "@/lib/auth";
import { randomUUID } from "node:crypto";
import { DEFAULT_BR_POINTS, DEFAULT_H2H_POINTS } from "@/lib/formats";
import { isUniqueError, num, opt, s, type ActionState } from "@/lib/form";
import type { TournamentFormat, TournamentStatus } from "@/generated/prisma/client";
import {
  createTournament as dalCreate,
  updateTournament as dalUpdate,
  setTournamentStatus as dalSetStatus,
  deleteTournament as dalDelete,
  registerTeam as dalRegisterTeam,
  unregisterTeam as dalUnregisterTeam,
  setSeed as dalSetSeed,
} from "@/lib/dal/tournaments";
import { getGame } from "@/lib/dal/games";

// default stage layout per format - admins can regenerate matches any time
function defaultStages(format: TournamentFormat) {
  switch (format) {
    case "SINGLE_ELIMINATION":
      return [{ name: "Playoffs", type: "SINGLE_ELIMINATION" as const, order: 1 }];
    case "DOUBLE_ELIMINATION":
      return [{ name: "Playoffs", type: "DOUBLE_ELIMINATION" as const, order: 1 }];
    case "ROUND_ROBIN":
      return [{ name: "League", type: "ROUND_ROBIN" as const, order: 1 }];
    case "SWISS":
      return [{ name: "Swiss Rounds", type: "SWISS" as const, order: 1, settings: { rounds: 5 } }];
    case "GROUPS_KNOCKOUT":
      return [
        { name: "Group Stage", type: "GROUP" as const, order: 1, settings: { groups: 2, qualify: 2 } },
        { name: "Playoffs", type: "SINGLE_ELIMINATION" as const, order: 2 },
      ];
    case "POINTS_RACE":
      return [{ name: "Leaderboard", type: "LEADERBOARD" as const, order: 1, settings: { lobbies: 4 } }];
  }
}

export async function createTournament(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const name = s(formData, "name");
  const gameId = s(formData, "gameId");
  if (!name || !gameId) return { error: "Name and game are required." };
  const format = s(formData, "format") as TournamentFormat;

  const game = await getGame(gameId);
  if (!game) return { error: "Unknown game." };

  // random UUID slug: the share link is the only way to find a tournament
  const slug = randomUUID();
  const pointsConfig =
    game.kind === "BATTLE_ROYALE" ? ((game.defaultPointsConfig as object) ?? DEFAULT_BR_POINTS) : DEFAULT_H2H_POINTS;

  const tournament = await dalCreate({
    name,
    slug,
    gameId,
    format,
    description: opt(formData, "description"),
    prizePool: opt(formData, "prizePool"),
    rules: opt(formData, "rules"),
    bannerUrl: opt(formData, "bannerUrl"),
    startAt: opt(formData, "startAt") ? new Date(s(formData, "startAt")) : null,
    maxTeams: num(formData, "maxTeams"),
    teamSize: num(formData, "teamSize"),
    pointsConfig,
    tenantId: admin.id,
    createdById: admin.id,
    stages: defaultStages(format),
  });
  redirect(`/admin/tournaments/${tournament.id}`);
}

export async function updateTournament(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const owned = await ownsTournament(id);
  if (!owned) return { error: "Not your tournament." };
  const t = owned.tournament;

  let pointsConfig = (t.pointsConfig ?? undefined) as object | undefined;
  const rawPoints = s(formData, "pointsConfig");
  if (rawPoints) {
    try {
      pointsConfig = JSON.parse(rawPoints);
    } catch {
      return { error: "Points config must be valid JSON." };
    }
  }

  await dalUpdate(id, owned.admin.id, {
    name: s(formData, "name") || t.name,
    description: opt(formData, "description"),
    prizePool: opt(formData, "prizePool"),
    rules: opt(formData, "rules"),
    bannerUrl: opt(formData, "bannerUrl") ?? t.bannerUrl,
    startAt: opt(formData, "startAt") ? new Date(s(formData, "startAt")) : t.startAt,
    maxTeams: num(formData, "maxTeams"),
    pointsConfig,
  });
  revalidate(id, t.slug);
  return { ok: true };
}

export async function setTournamentStatus(id: string, status: TournamentStatus) {
  const owned = await ownsTournament(id);
  if (!owned) return;
  const t = await dalSetStatus(id, owned.admin.id, status);
  if (t) revalidate(id, t.slug);
}

export async function deleteTournament(id: string) {
  const owned = await ownsTournament(id);
  if (!owned) return;
  await dalDelete(id, owned.admin.id);
  revalidatePath("/admin/tournaments");
  redirect("/admin/tournaments");
}

export async function registerTeam(tournamentId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const owned = await ownsTournament(tournamentId);
  if (!owned) return { error: "Not your tournament." };
  const teamId = s(formData, "teamId");
  if (!teamId) return { error: "Pick a team." };

  const result = await dalRegisterTeam(tournamentId, teamId, owned.admin.id);
  if ("error" in result) return { error: result.error ?? "Unknown error." };
  revalidate(tournamentId, owned.tournament.slug);
  return { ok: true };
}

export async function unregisterTeam(tournamentTeamId: string) {
  const admin = await requireAdmin();
  const tt = await dalUnregisterTeam(tournamentTeamId, admin.id);
  if (!tt) return;
  revalidate(tt.tournamentId, tt.tournament.slug);
}

export async function setSeed(tournamentTeamId: string, seed: number) {
  const admin = await requireAdmin();
  const tt = await dalSetSeed(tournamentTeamId, admin.id, seed);
  if (!tt) return;
  revalidate(tt.tournamentId, tt.tournament.slug);
}
