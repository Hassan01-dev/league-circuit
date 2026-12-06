import type { ReactNode } from "react";

// What a sport module plugs into the shared shell. Every piece is optional;
// the shell falls back to the plain score UI (generic module) when one is missing.
// All components are async Server Components that load their own data by id.
export interface SportModule {
  // admin: scoring screen body for one two-sided fixture (/admin/tournaments/[id]/fixtures/[fixtureId])
  ScoreFixture?: (p: { fixtureId: string }) => Promise<ReactNode>;
  // public: full scorecard for one fixture (/t/[slug]/fixtures/[fixtureId])
  Scorecard?: (p: { fixtureId: string }) => Promise<ReactNode>;
  // public: sport-specific stats + charts for the whole tournament (Stats tab)
  Stats?: (p: { tournamentId: string }) => Promise<ReactNode>;
  // admin + public: replaces the fixture list for LEADERBOARD stages (battle royale lobbies)
  StageAdmin?: (p: { stageId: string }) => Promise<ReactNode>;
  StagePublic?: (p: { stageId: string; slug: string }) => Promise<ReactNode>;
  // extra league-table tiebreak per team (cricket net run rate, CS round difference)
  tiebreak?: (stageId: string) => Promise<Map<string, number>>;
}
