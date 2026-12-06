import type { SportModule } from "../types";
import { FootballScoreFixture } from "./score-fixture";
import { FootballScorecard } from "./scorecard";
import { FootballStats } from "./stats";

// event-driven: the score is always derived from FootballEvent rows (engine.ts)
export const footballModule: SportModule = {
  ScoreFixture: FootballScoreFixture,
  Scorecard: FootballScorecard,
  Stats: FootballStats,
};
