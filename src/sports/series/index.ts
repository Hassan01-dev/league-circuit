import type { SportModule } from "../types";
import { SeriesScoreFixture } from "./score-fixture";
import { SeriesScorecard } from "./scorecard";
import { SeriesStats } from "./stats";
import { seriesTiebreak } from "./tiebreak";

// CS2, Dota 2, CODM multiplayer and PUBG TDM: Bo-N series of maps/games/rounds.
// Each component reads tournament.sport and switches per game.
export const seriesModule: SportModule = {
  ScoreFixture: SeriesScoreFixture,
  Scorecard: SeriesScorecard,
  Stats: SeriesStats,
  tiebreak: seriesTiebreak,
};
