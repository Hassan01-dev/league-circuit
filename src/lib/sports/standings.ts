// League table for any two-sided sport, computed from Fixture roll-ups.
// Sport-specific tiebreaks (cricket NRR, CS round diff) come in as `tiebreak`.

export interface FixtureLike {
  homeTeamId: string | null;
  awayTeamId: string | null;
  scoreHome: number | null;
  scoreAway: number | null;
  status: string;
  outcome: string | null;
  winner: "HOME" | "AWAY" | null;
}

export interface Points {
  win: number;
  draw: number;
  loss: number;
  noResult: number;
}

export interface StandingRow {
  teamId: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  noResults: number;
  scoreFor: number;
  scoreAgainst: number;
  points: number;
  buchholz: number; // sum of opponents' points (Swiss tiebreak)
  tiebreak: number;
  form: ("W" | "D" | "L")[]; // oldest first
}

export function leagueTable(
  fixtures: FixtureLike[], // in play order
  teamIds: string[],
  pts: Points,
  opts: { adjust?: Map<string, number>; tiebreak?: Map<string, number> } = {},
): StandingRow[] {
  const rows = new Map<string, StandingRow>(
    teamIds.map((id) => [
      id,
      {
        teamId: id,
        played: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        noResults: 0,
        scoreFor: 0,
        scoreAgainst: 0,
        points: opts.adjust?.get(id) ?? 0,
        buchholz: 0,
        tiebreak: opts.tiebreak?.get(id) ?? 0,
        form: [],
      },
    ]),
  );
  const opponents = new Map<string, string[]>();

  for (const f of fixtures) {
    if (f.status !== "COMPLETED" || !f.homeTeamId || !f.awayTeamId) continue;
    const home = rows.get(f.homeTeamId);
    const away = rows.get(f.awayTeamId);
    if (!home || !away) continue;
    // byes (no opponent played) don't count; walkovers do
    for (const [me, other] of [
      [home, away],
      [away, home],
    ] as const) {
      me.played++;
      opponents.set(me.teamId, [...(opponents.get(me.teamId) ?? []), other.teamId]);
    }
    home.scoreFor += f.scoreHome ?? 0;
    home.scoreAgainst += f.scoreAway ?? 0;
    away.scoreFor += f.scoreAway ?? 0;
    away.scoreAgainst += f.scoreHome ?? 0;

    if (f.outcome === "NO_RESULT") {
      home.noResults++;
      away.noResults++;
      home.points += pts.noResult;
      away.points += pts.noResult;
    } else if (f.outcome === "DRAW" || !f.winner) {
      for (const r of [home, away]) {
        r.draws++;
        r.points += pts.draw;
        r.form.push("D");
      }
    } else {
      const [w, l] = f.winner === "HOME" ? [home, away] : [away, home];
      w.wins++;
      w.points += pts.win;
      w.form.push("W");
      l.losses++;
      l.points += pts.loss;
      l.form.push("L");
    }
  }

  for (const r of rows.values()) {
    r.buchholz = (opponents.get(r.teamId) ?? []).reduce((s, id) => s + (rows.get(id)?.points ?? 0), 0);
  }

  return [...rows.values()].sort(
    (a, b) =>
      b.points - a.points ||
      b.tiebreak - a.tiebreak ||
      b.buchholz - a.buchholz ||
      b.scoreFor - b.scoreAgainst - (a.scoreFor - a.scoreAgainst) ||
      b.scoreFor - a.scoreFor ||
      b.wins - a.wins,
  );
}
