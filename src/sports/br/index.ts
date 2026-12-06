import type { SportModule } from "../types";
import { BrStageAdmin } from "./stage-admin";
import { BrStagePublic } from "./stage-public";
import { BrStats } from "./stats";

// PUBG BR + CODM BR: lobbies on LEADERBOARD stages, no two-sided fixtures
export const brModule: SportModule = {
  StageAdmin: BrStageAdmin,
  StagePublic: BrStagePublic,
  Stats: BrStats,
};
