import type { SportModule } from "../types";
import { GenericScoreFixture } from "./score-fixture";

// The fallback: one score per side. The shell renders the header score, standings
// and form guide for every sport, so the generic scorecard needs nothing extra.
export const genericModule: SportModule = {
  ScoreFixture: GenericScoreFixture,
};
