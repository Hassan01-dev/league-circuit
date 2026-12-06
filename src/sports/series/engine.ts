// Pure series math for CS2, Dota 2, CODM multiplayer and PUBG TDM. No DB, no React.
// A "map" is a CS map, a Dota game, a CODM map or a TDM round - all roll up the same way.

export type Side = "HOME" | "AWAY";
export type Kind = "CS" | "DOTA" | "CODM" | "TDM";
export type MapResult = { winner: Side | null } | { error: string };

export function kindOf(sport: string): Kind | null {
  return sport === "CS2" ? "CS" : sport === "DOTA2" ? "DOTA" : sport === "CODM" ? "CODM" : sport === "PUBG" ? "TDM" : null;
}

export const winsNeeded = (bestOf: number) => Math.floor(bestOf / 2) + 1;

const higher = (h: number, a: number): Side | null => (h > a ? "HOME" : a > h ? "AWAY" : null);

export interface Series {
  home: number;
  away: number;
  played: number;
  finished: boolean;
  winner: Side | null; // null + finished = draw (Dota Bo2 at 1-1, or drawn CS maps)
  note: string | null; // "2-1"
}

// maps won per side; over when one side can't be caught or every map is played.
// Knockouts can't draw: a level series stays open for decider maps until someone wins.
// ponytail: deciders are uncapped; cap them if a no-overtime CS knockout ever loops on drawn maps.
export function rollup(winners: (Side | null)[], bestOf: number, knockout = false): Series {
  const home = winners.filter((w) => w === "HOME").length;
  const away = winners.filter((w) => w === "AWAY").length;
  const need = winsNeeded(bestOf);
  const winner: Side | null = home >= need ? "HOME" : away >= need ? "AWAY" : null;
  const finished = !!winner || (!knockout && winners.length >= bestOf);
  return {
    home,
    away,
    played: winners.length,
    finished,
    winner,
    note: finished ? `${Math.max(home, away)}-${Math.min(home, away)}` : null,
  };
}

// CS: regulation = first to roundsToWin, loser at most roundsToWin-2 (R-1 all goes to OT).
// Overtime = MR3 blocks of 6 starting at (R-1)+3k each: first to +4, loser within +2 of the start.
export function csMap(h: number, a: number, rules: { roundsToWin: number; overtime: boolean }): MapResult {
  const R = rules.roundsToWin;
  const hi = Math.max(h, a);
  const lo = Math.min(h, a);
  if (h === a) {
    if (!rules.overtime && h === R - 1) return { winner: null };
    return { error: rules.overtime ? "A CS map can't end level with overtime on." : `A tied map must be ${R - 1}-${R - 1}.` };
  }
  if (hi === R && lo <= R - 2) return { winner: higher(h, a) };
  if (rules.overtime && lo >= R - 1) {
    const start = hi - 4; // score when the deciding overtime began
    const k = start - (R - 1);
    if (k >= 0 && k % 3 === 0 && lo <= start + 2) return { winner: higher(h, a) };
  }
  return {
    error: rules.overtime
      ? `Not a final CS score: first to ${R}, or 4 rounds into an overtime (e.g. ${R + 3}-${R - 1}).`
      : `Not a final CS score: the winner needs exactly ${R} rounds.`,
  };
}

export function dotaGame(winner: Side | null): MapResult {
  return winner ? { winner } : { error: "Pick who won the game." };
}

export function codmMap(h: number, a: number): MapResult {
  const winner = higher(h, a);
  return winner ? { winner } : { error: "A CODM map needs a winner (scores are level)." };
}

// TDM: first to the kill limit, otherwise whoever led when time ran out
export function tdmRound(h: number, a: number, killLimit: number): MapResult {
  if (h > killLimit || a > killLimit) return { error: `Kills can't go past the limit of ${killLimit}.` };
  if (h === killLimit && a === killLimit) return { error: "Only one team can reach the kill limit." };
  const winner = higher(h, a);
  return winner ? { winner } : { error: "Kills are level - a round needs a winner." };
}

export interface StatLine {
  playerId: string;
  kills: number;
  deaths: number;
  assists?: number | null;
  adr?: number | null;
}

export interface Aggregate {
  playerId: string;
  maps: number;
  kills: number;
  deaths: number;
  assists: number;
  kd: number;
  kda: number; // (K+A)/D
  adr: number | null; // average over maps with ADR entered
}

const ratio = (n: number, d: number) => Math.round((n / Math.max(1, d)) * 100) / 100;

export function aggregate(rows: StatLine[]): Aggregate[] {
  const by = new Map<string, { maps: number; kills: number; deaths: number; assists: number; adr: number[] }>();
  for (const r of rows) {
    const t = by.get(r.playerId) ?? { maps: 0, kills: 0, deaths: 0, assists: 0, adr: [] };
    t.maps++;
    t.kills += r.kills;
    t.deaths += r.deaths;
    t.assists += r.assists ?? 0;
    if (r.adr != null) t.adr.push(r.adr);
    by.set(r.playerId, t);
  }
  return [...by].map(([playerId, t]) => ({
    playerId,
    maps: t.maps,
    kills: t.kills,
    deaths: t.deaths,
    assists: t.assists,
    kd: ratio(t.kills, t.deaths),
    kda: ratio(t.kills + t.assists, t.deaths),
    adr: t.adr.length ? Math.round((t.adr.reduce((s, x) => s + x, 0) / t.adr.length) * 10) / 10 : null,
  }));
}

// most kills, then best K/D - the "MVP-ish" pick
export function byImpact(a: Aggregate, b: Aggregate) {
  return b.kills - a.kills || b.kd - a.kd || (b.adr ?? 0) - (a.adr ?? 0);
}

// league tiebreak: each fixture adds (home - away) to home and the reverse to away
export function differences(fixtures: { homeTeamId: string; awayTeamId: string; diff: number }[]) {
  const out = new Map<string, number>();
  for (const f of fixtures) {
    out.set(f.homeTeamId, (out.get(f.homeTeamId) ?? 0) + f.diff);
    out.set(f.awayTeamId, (out.get(f.awayTeamId) ?? 0) - f.diff);
  }
  return out;
}
