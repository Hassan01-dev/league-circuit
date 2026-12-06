import type { SportModule } from "../types";
import { CricketScoreFixture } from "./score-fixture";
import { CricketScorecard } from "./scorecard";
import { CricketStats } from "./stats";
import { cricketTiebreak } from "./tiebreak";

export const cricketModule: SportModule = {
  ScoreFixture: CricketScoreFixture,
  Scorecard: CricketScorecard,
  Stats: CricketStats,
  tiebreak: cricketTiebreak,
};
