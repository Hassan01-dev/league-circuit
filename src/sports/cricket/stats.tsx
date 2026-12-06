import { BarChart3 } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { TopPlayersChart } from "@/components/charts";
import { EntityAvatar } from "@/components/entity-avatar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DEFAULT_SETTINGS, toBall } from "./data";
import { innings, oversText, rate } from "./engine";

const MIN_BALLS_SR = 20;
const MIN_BALLS_ECON = 12;

export async function CricketStats({ tournamentId }: { tournamentId: string }) {
  const [settingsRow, rows] = await Promise.all([
    prisma.cricketSettings.findUnique({ where: { tournamentId } }),
    prisma.cricketInnings.findMany({
      where: { fixture: { tournamentId }, isSuperOver: false },
      include: { balls: { orderBy: { seq: "asc" } } },
    }),
  ]);
  const s = settingsRow ?? DEFAULT_SETTINGS;
  const bpo = s.ballsPerOver;

  type Bat = { id: string; runs: number; balls: number; inns: number; outs: number; sixes: number; fours: number };
  type Bowl = { id: string; balls: number; runs: number; wickets: number };
  const bat = new Map<string, Bat>();
  const bowl = new Map<string, Bowl>();
  const scores: { id: string; runs: number; balls: number; notOut: boolean }[] = [];
  const figures: { id: string; wickets: number; runs: number; overs: string }[] = [];

  for (const r of rows) {
    // only the per-player cards matter here, so over/all-out limits are irrelevant
    const c = innings(r.balls.map(toBall), { ...s, overs: Infinity, players: Infinity });
    for (const x of c.batting) {
      const t = bat.get(x.playerId) ?? { id: x.playerId, runs: 0, balls: 0, inns: 0, outs: 0, sixes: 0, fours: 0 };
      const out = !!x.out && x.out.wicket !== "RETIRED_HURT";
      bat.set(x.playerId, { ...t, runs: t.runs + x.runs, balls: t.balls + x.balls, inns: t.inns + 1, outs: t.outs + (out ? 1 : 0), sixes: t.sixes + x.sixes, fours: t.fours + x.fours });
      scores.push({ id: x.playerId, runs: x.runs, balls: x.balls, notOut: !out });
    }
    for (const x of c.bowling) {
      const t = bowl.get(x.playerId) ?? { id: x.playerId, balls: 0, runs: 0, wickets: 0 };
      bowl.set(x.playerId, { ...t, balls: t.balls + x.balls, runs: t.runs + x.runs, wickets: t.wickets + x.wickets });
      figures.push({ id: x.playerId, wickets: x.wickets, runs: x.runs, overs: x.overs });
    }
  }

  if (!bat.size) {
    return (
      <div className="flex flex-col items-center gap-2 py-12 text-center text-sm text-muted-foreground">
        <BarChart3 className="size-8" />
        No balls bowled yet - stats appear once matches are scored.
      </div>
    );
  }

  const ids = [...new Set([...bat.keys(), ...bowl.keys()])];
  const players = new Map((await prisma.player.findMany({ where: { id: { in: ids } } })).map((p) => [p.id, p]));
  const name = (id: string) => {
    const p = players.get(id);
    return p ? p.nickname || p.name : "Unknown";
  };

  const batters = [...bat.values()];
  const bowlers = [...bowl.values()];
  const top = <T,>(xs: T[], cmp: (a: T, b: T) => number, n = 10) => [...xs].sort(cmp).slice(0, n);
  const sr = (b: Bat) => (b.balls ? (b.runs / b.balls) * 100 : 0);
  const econ = (b: Bowl) => rate(b.runs, b.balls, bpo);

  const mostRuns = top(batters, (a, b) => b.runs - a.runs || sr(b) - sr(a));
  const mostWkts = top(bowlers.filter((b) => b.wickets), (a, b) => b.wickets - a.wickets || econ(a) - econ(b));

  return (
    <div className="grid gap-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <ChartCard title="Most runs">
          <TopPlayersChart data={mostRuns.slice(0, 8).map((b) => ({ name: name(b.id), value: b.runs }))} unit="runs" />
        </ChartCard>
        <ChartCard title="Most wickets">
          <TopPlayersChart data={mostWkts.slice(0, 8).map((b) => ({ name: name(b.id), value: b.wickets }))} unit="wickets" />
        </ChartCard>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <StatTable
          title="Most runs"
          cols={["Inn", "Runs", "Avg", "SR"]}
          rows={mostRuns.map((b) => ({ id: b.id, cells: [b.inns, b.runs, b.outs ? (b.runs / b.outs).toFixed(1) : "-", sr(b).toFixed(1)] }))}
          name={name}
          photo={(id) => players.get(id)?.photoUrl}
        />
        <StatTable
          title="Most wickets"
          cols={["O", "Runs", "Wkts", "Econ"]}
          rows={mostWkts.map((b) => ({ id: b.id, cells: [oversText(b.balls, bpo), b.runs, b.wickets, econ(b).toFixed(2)] }))}
          name={name}
          photo={(id) => players.get(id)?.photoUrl}
        />
        <StatTable
          title={`Best strike rate (min ${MIN_BALLS_SR} balls)`}
          cols={["Runs", "Balls", "SR"]}
          rows={top(batters.filter((b) => b.balls >= MIN_BALLS_SR), (a, b) => sr(b) - sr(a)).map((b) => ({ id: b.id, cells: [b.runs, b.balls, sr(b).toFixed(1)] }))}
          name={name}
          photo={(id) => players.get(id)?.photoUrl}
        />
        <StatTable
          title={`Best economy (min ${MIN_BALLS_ECON / bpo} overs)`}
          cols={["O", "Runs", "Econ"]}
          rows={top(bowlers.filter((b) => b.balls >= MIN_BALLS_ECON), (a, b) => econ(a) - econ(b)).map((b) => ({ id: b.id, cells: [oversText(b.balls, bpo), b.runs, econ(b).toFixed(2)] }))}
          name={name}
          photo={(id) => players.get(id)?.photoUrl}
        />
        <StatTable
          title="Highest scores"
          cols={["Runs", "Balls"]}
          rows={top(scores, (a, b) => b.runs - a.runs || a.balls - b.balls).map((x) => ({ id: x.id, cells: [`${x.runs}${x.notOut ? "*" : ""}`, x.balls] }))}
          name={name}
          photo={(id) => players.get(id)?.photoUrl}
        />
        <StatTable
          title="Best bowling"
          cols={["O", "Figures"]}
          rows={top(figures.filter((x) => x.wickets), (a, b) => b.wickets - a.wickets || a.runs - b.runs).map((x) => ({ id: x.id, cells: [x.overs, `${x.wickets}/${x.runs}`] }))}
          name={name}
          photo={(id) => players.get(id)?.photoUrl}
        />
        <StatTable
          title="Most sixes"
          cols={["6s", "4s"]}
          rows={top(batters.filter((b) => b.sixes), (a, b) => b.sixes - a.sixes || b.fours - a.fours).map((b) => ({ id: b.id, cells: [b.sixes, b.fours] }))}
          name={name}
          photo={(id) => players.get(id)?.photoUrl}
        />
      </div>
    </div>
  );
}

function ChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function StatTable({
  title,
  cols,
  rows,
  name,
  photo,
}: {
  title: string;
  cols: string[];
  rows: { id: string; cells: (string | number)[] }[];
  name: (id: string) => string;
  photo: (id: string) => string | null | undefined;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {rows.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-8">#</TableHead>
                <TableHead>Player</TableHead>
                {cols.map((c) => (
                  <TableHead key={c} className="text-right">
                    {c}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r, i) => (
                <TableRow key={`${r.id}-${i}`}>
                  <TableCell className="tabular-nums text-muted-foreground">{i + 1}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <EntityAvatar src={photo(r.id)} name={name(r.id)} className="size-6" />
                      <span className="truncate font-medium">{name(r.id)}</span>
                    </div>
                  </TableCell>
                  {r.cells.map((c, j) => (
                    <TableCell key={j} className="text-right tabular-nums">
                      {c}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <p className="py-4 text-center text-sm text-muted-foreground">Not enough data yet.</p>
        )}
      </CardContent>
    </Card>
  );
}
