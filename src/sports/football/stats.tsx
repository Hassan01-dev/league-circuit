import { BarChart3 } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { EntityAvatar } from "@/components/entity-avatar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { goalsByBucket, other, playerTotals, type PlayerTotals } from "./engine";
import { GoalsByMinuteChart, GoalsForAgainstChart } from "./charts";

type TeamLite = { id: string; name: string; logoUrl: string | null };

export async function FootballStats({ tournamentId }: { tournamentId: string }) {
  const all = await prisma.fixture.findMany({
    where: {
      tournamentId,
      status: { in: ["LIVE", "COMPLETED"] },
      // walkovers were never played; `not` alone would also drop NULL (live) outcomes
      OR: [{ outcome: null }, { outcome: { not: "WALKOVER" } }],
    },
    select: {
      status: true,
      scoreHome: true,
      scoreAway: true,
      homeTeam: { select: { id: true, name: true, logoUrl: true } },
      awayTeam: { select: { id: true, name: true, logoUrl: true } },
      footballEvents: { select: { side: true, type: true, minute: true, playerId: true, relatedPlayerId: true } },
    },
  });

  if (!all.length) {
    return (
      <div className="flex flex-col items-center gap-2 py-16 text-center text-muted-foreground">
        <BarChart3 className="size-8" />
        <p className="text-sm">Stats appear once the first match kicks off.</p>
      </div>
    );
  }

  // player -> team, from the side of the events they appear in
  const playerTeam = new Map<string, TeamLite>();
  const teams = new Map<string, TeamLite & { played: number; for: number; against: number; cleanSheets: number }>();
  for (const f of all) {
    const bySide = { HOME: f.homeTeam, AWAY: f.awayTeam };
    for (const e of f.footballEvents) {
      const own = bySide[e.side];
      const pTeam = e.type === "OWN_GOAL" ? bySide[other(e.side)] : own;
      if (e.playerId && pTeam) playerTeam.set(e.playerId, pTeam);
      if (e.relatedPlayerId && own) playerTeam.set(e.relatedPlayerId, own);
    }
    for (const [t, gf, ga] of [
      [f.homeTeam, f.scoreHome ?? 0, f.scoreAway ?? 0],
      [f.awayTeam, f.scoreAway ?? 0, f.scoreHome ?? 0],
    ] as const) {
      if (!t) continue;
      const row = teams.get(t.id) ?? { ...t, played: 0, for: 0, against: 0, cleanSheets: 0 };
      row.for += gf;
      row.against += ga;
      if (f.status === "COMPLETED") {
        row.played++;
        if (ga === 0) row.cleanSheets++;
      }
      teams.set(t.id, row);
    }
  }

  const totals = playerTotals(all.map((f) => f.footballEvents));
  const players = await prisma.player.findMany({
    where: { id: { in: [...totals.keys()] } },
    select: { id: true, name: true, photoUrl: true },
  });
  const rows = players.map((p) => ({ ...p, team: playerTeam.get(p.id), ...(totals.get(p.id) as PlayerTotals) }));

  const scorers = rows.filter((r) => r.goals).sort((a, b) => b.goals - a.goals || b.assists - a.assists).slice(0, 10);
  const assists = rows.filter((r) => r.assists).sort((a, b) => b.assists - a.assists || b.goals - a.goals).slice(0, 10);
  const discipline = rows.filter((r) => r.yellows || r.reds).sort((a, b) => b.reds - a.reds || b.yellows - a.yellows).slice(0, 10);
  const teamRows = [...teams.values()].sort((a, b) => b.cleanSheets - a.cleanSheets || a.against - b.against);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <PlayerTable title="Top scorers" rows={scorers} cols={[["Goals", "goals"], ["Assists", "assists"]]} />
      <PlayerTable title="Top assists" rows={assists} cols={[["Assists", "assists"], ["Goals", "goals"]]} />
      <PlayerTable title="Discipline" rows={discipline} cols={[["Yellow", "yellows"], ["Red", "reds"]]} />
      <Card>
        <CardHeader>
          <CardTitle>Clean sheets</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Team</TableHead>
                <TableHead className="text-right">P</TableHead>
                <TableHead className="text-right">CS</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {teamRows.map((t) => (
                <TableRow key={t.id}>
                  <TableCell>
                    <span className="flex items-center gap-2">
                      <EntityAvatar src={t.logoUrl} name={t.name} className="size-6" />
                      <span className="truncate">{t.name}</span>
                    </span>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{t.played}</TableCell>
                  <TableCell className="text-right font-medium tabular-nums">{t.cleanSheets}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Goals by minute</CardTitle>
        </CardHeader>
        <CardContent>
          <GoalsByMinuteChart data={goalsByBucket(all.flatMap((f) => f.footballEvents))} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Goals for / against</CardTitle>
        </CardHeader>
        <CardContent>
          <GoalsForAgainstChart data={[...teams.values()].sort((a, b) => b.for - a.for).map((t) => ({ name: t.name, for: t.for, against: t.against }))} />
        </CardContent>
      </Card>
    </div>
  );
}

type Row = { id: string; name: string; photoUrl: string | null; team?: TeamLite } & PlayerTotals;

function PlayerTable({ title, rows, cols }: { title: string; rows: Row[]; cols: [string, keyof PlayerTotals][] }) {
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
                {cols.map(([label]) => (
                  <TableHead key={label} className="text-right">{label}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r, i) => (
                <TableRow key={r.id}>
                  <TableCell className="tabular-nums text-muted-foreground">{i + 1}</TableCell>
                  <TableCell>
                    <span className="flex items-center gap-2">
                      <EntityAvatar src={r.photoUrl} name={r.name} className="size-6" />
                      <span className="min-w-0">
                        <span className="block truncate">{r.name}</span>
                        {r.team && <span className="block truncate text-xs text-muted-foreground">{r.team.name}</span>}
                      </span>
                    </span>
                  </TableCell>
                  {cols.map(([label, key], j) => (
                    <TableCell key={label} className={j ? "text-right tabular-nums" : "text-right font-medium tabular-nums"}>
                      {r[key]}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <p className="py-6 text-center text-sm text-muted-foreground">Nothing yet.</p>
        )}
      </CardContent>
    </Card>
  );
}
