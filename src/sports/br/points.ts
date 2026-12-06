// Pure battle royale scoring (PUBG BR + CODM BR). No DB access.

export interface BrConfig {
  placementPoints: number[]; // index 0 = 1st place
  killPoints: number;
}

export interface BrResultLike {
  matchNumber: number;
  teamId: string;
  placement: number | null;
  kills: number;
  penalty: number;
}

export interface BrRow {
  teamId: string;
  played: number;
  wins: number; // chicken dinners
  kills: number;
  placementPoints: number;
  killPoints: number;
  penalty: number;
  total: number;
  lastPlacement: number | null;
  placements: (number | null)[]; // by match order
}

export function placementPointsFor(cfg: BrConfig, placement: number | null) {
  return placement ? (cfg.placementPoints[placement - 1] ?? 0) : 0;
}

export function brPoints(cfg: BrConfig, r: Pick<BrResultLike, "placement" | "kills" | "penalty">) {
  return placementPointsFor(cfg, r.placement) + r.kills * cfg.killPoints - r.penalty;
}

// Official-style tiebreak order: total points, chicken dinners, placement points,
// kills, then best placement in the most recent match.
export function brTable(results: BrResultLike[], cfg: BrConfig, teamIds: string[]): BrRow[] {
  const matchNumbers = [...new Set(results.map((r) => r.matchNumber))].sort((a, b) => a - b);
  const rows = new Map<string, BrRow>(
    teamIds.map((id) => [
      id,
      { teamId: id, played: 0, wins: 0, kills: 0, placementPoints: 0, killPoints: 0, penalty: 0, total: 0, lastPlacement: null, placements: matchNumbers.map(() => null) },
    ]),
  );
  for (const r of results) {
    const row = rows.get(r.teamId);
    if (!row || r.placement == null) continue;
    row.played++;
    if (r.placement === 1) row.wins++;
    row.kills += r.kills;
    row.placementPoints += placementPointsFor(cfg, r.placement);
    row.killPoints += r.kills * cfg.killPoints;
    row.penalty += r.penalty;
    row.placements[matchNumbers.indexOf(r.matchNumber)] = r.placement;
  }
  for (const row of rows.values()) {
    row.total = row.placementPoints + row.killPoints - row.penalty;
    row.lastPlacement = [...row.placements].reverse().find((p) => p != null) ?? null;
  }
  return [...rows.values()].sort(compareBr);
}

export function compareBr(a: BrRow, b: BrRow) {
  return (
    b.total - a.total ||
    b.wins - a.wins ||
    b.placementPoints - a.placementPoints ||
    b.kills - a.kills ||
    (a.lastPlacement ?? 999) - (b.lastPlacement ?? 999)
  );
}

// stage standings: brTable + StageEntry.pointsAdjust folded into the total, re-sorted
export function brStandings(
  results: BrResultLike[],
  cfg: BrConfig,
  entries: { teamId: string; pointsAdjust: number }[],
): (BrRow & { adjust: number })[] {
  const adjust = new Map(entries.map((e) => [e.teamId, e.pointsAdjust]));
  return brTable(results, cfg, entries.map((e) => e.teamId))
    .map((r) => ({ ...r, adjust: adjust.get(r.teamId) ?? 0, total: r.total + (adjust.get(r.teamId) ?? 0) }))
    .sort(compareBr);
}

// result entry check (client preview + server): returns an error message or null
export function validateBrEntries(
  rows: { placement: number | null; kills: number; penalty: number }[],
  teamCount: number,
): string | null {
  const seen = new Set<number>();
  for (const r of rows) {
    if (!Number.isInteger(r.kills) || r.kills < 0) return "Kills must be whole numbers, 0 or more.";
    if (!Number.isInteger(r.penalty) || r.penalty < 0) return "Penalties must be whole numbers, 0 or more.";
    if (r.placement == null) continue;
    if (!Number.isInteger(r.placement) || r.placement < 1 || r.placement > teamCount)
      return `Placements must be between 1 and ${teamCount}.`;
    if (seen.has(r.placement)) return `Placement ${r.placement} is used more than once.`;
    seen.add(r.placement);
  }
  return null;
}

// cumulative total after each match - feeds the "points race" chart
export function brProgression(results: BrResultLike[], cfg: BrConfig) {
  const matchNumbers = [...new Set(results.map((r) => r.matchNumber))].sort((a, b) => a - b);
  const running = new Map<string, number>();
  return matchNumbers.map((n) => {
    for (const r of results.filter((x) => x.matchNumber === n && x.placement != null)) {
      running.set(r.teamId, (running.get(r.teamId) ?? 0) + brPoints(cfg, r));
    }
    return { match: n, totals: new Map(running) };
  });
}
