import { BarChart3 } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { TopPlayersChart } from "@/components/charts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { aggregate, byImpact, kindOf, type Aggregate } from "./engine";
import { loadMaps, MODE_LABEL, UNIT, type SeriesMap } from "./data";
import { GroupedBars } from "./charts";

const pct = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)}%` : "-");
const num = "text-right tabular-nums";

export async function SeriesStats({ tournamentId }: { tournamentId: string }) {
  const t = await prisma.tournament.findUnique({ where: { id: tournamentId }, select: { sport: true } });
  const kind = t && kindOf(t.sport);
  if (!kind) return null;
  const [maps, teams] = await Promise.all([
    loadMaps(kind, { tournamentId }),
    prisma.team.findMany({ where: { tournamentId }, select: { id: true, name: true, roster: { select: { playerId: true } } } }),
  ]);
  if (!maps.length) {
    return (
      <div className="grid place-items-center gap-2 py-12 text-center text-sm text-muted-foreground">
        <BarChart3 className="size-8" />
        Stats show up once the first {UNIT[kind].map.toLowerCase()} is entered.
      </div>
    );
  }

  const teamName = new Map(teams.map((x) => [x.id, x.name]));
  const playerTeam = new Map(teams.flatMap((x) => x.roster.map((r) => [r.playerId, x.name] as const)));
  const lines = maps.flatMap((m) => m.stats);
  const names = new Map(lines.map((l) => [l.playerId, l.name]));
  const players = aggregate(lines).map((a) => ({ ...a, name: names.get(a.playerId) ?? "?", team: playerTeam.get(a.playerId) ?? "" }));
  const top = (key: (p: Aggregate) => number | null, n = 10) =>
    players.filter((p) => key(p) != null).sort((a, b) => key(b)! - key(a)! || byImpact(a, b)).slice(0, n);
  const killsChart = top((p) => p.kills, 8).map((p) => ({ name: p.name, value: p.kills }));

  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Tile label={`${UNIT[kind].map}s played`} value={maps.length} />
        <Tile label="Total kills" value={lines.reduce((s, l) => s + l.kills, 0)} />
        {kind === "TDM" && <Tile label="Avg kills per round" value={avg(maps.map((m) => (m.scoreHome ?? 0) + (m.scoreAway ?? 0)))} />}
        {kind === "DOTA" && <DotaTiles maps={maps} />}
      </div>

      {kind === "CS" && <CsMaps maps={maps} />}
      {kind === "DOTA" && <Heroes maps={maps} />}
      {kind === "CODM" && <ModeRecords maps={maps} teamName={teamName} />}

      {killsChart.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Most kills</CardTitle>
          </CardHeader>
          <CardContent>
            <TopPlayersChart data={killsChart} />
          </CardContent>
        </Card>
      )}

      {players.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-2">
          {kind === "TDM" ? (
            <Leaders title="Kills leaders" cols={["K", "D", "K/D"]} rows={top((p) => p.kills).map((p) => ({ ...p, values: [p.kills, p.deaths, p.kd] }))} />
          ) : kind === "DOTA" ? (
            <Leaders title="KDA leaders" cols={["K", "D", "A", "KDA"]} rows={top((p) => p.kda).map((p) => ({ ...p, values: [p.kills, p.deaths, p.assists, p.kda] }))} />
          ) : (
            <Leaders title="K/D leaders" cols={["K", "D", "A", "K/D"]} rows={top((p) => p.kd).map((p) => ({ ...p, values: [p.kills, p.deaths, p.assists, p.kd] }))} />
          )}
          {kind === "CS" && (
            <Leaders title="ADR leaders" cols={["Maps", "ADR"]} rows={top((p) => p.adr).map((p) => ({ ...p, values: [p.maps, p.adr ?? "-"] }))} />
          )}
        </div>
      )}
    </div>
  );
}

function avg(xs: number[]) {
  return xs.length ? Math.round((xs.reduce((s, x) => s + x, 0) / xs.length) * 10) / 10 : "-";
}

function Tile({ label, value }: { label: string; value: string | number }) {
  return (
    <Card size="sm">
      <CardContent>
        <p className="font-heading text-2xl tabular-nums">{value}</p>
        <p className="text-xs text-muted-foreground">{label}</p>
      </CardContent>
    </Card>
  );
}

function DotaTiles({ maps }: { maps: SeriesMap[] }) {
  const decided = maps.filter((m) => m.winner && m.radiant);
  const radiantWins = decided.filter((m) => m.winner === m.radiant).length;
  return (
    <>
      <Tile label="Avg game (min)" value={avg(maps.flatMap((m) => (m.durationMin != null ? [m.durationMin] : [])))} />
      <Tile label="Radiant / Dire wins" value={`${pct(radiantWins, decided.length)} / ${pct(decided.length - radiantWins, decided.length)}`} />
    </>
  );
}

function CsMaps({ maps }: { maps: SeriesMap[] }) {
  const by = new Map<string, { played: number; picked: number; pickWon: number }>();
  for (const m of maps) {
    if (!m.mapName) continue;
    const t = by.get(m.mapName) ?? { played: 0, picked: 0, pickWon: 0 };
    t.played++;
    if (m.pickedBy) t.picked++;
    if (m.pickedBy && m.pickedBy === m.winner) t.pickWon++;
    by.set(m.mapName, t);
  }
  const rows = [...by].sort((a, b) => b[1].played - a[1].played);
  if (!rows.length) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Map pool</CardTitle>
        <CardDescription>How often each map was played and picked, and how often the picking team won it.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <GroupedBars
          data={rows.map(([label, t]) => ({ label, played: t.played, picked: t.picked }))}
          series={[
            { key: "played", label: "Played" },
            { key: "picked", label: "Picked" },
          ]}
        />
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Map</TableHead>
              <TableHead className={num}>Played</TableHead>
              <TableHead className={num}>Picked</TableHead>
              <TableHead className={num}>Picker won</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(([name, t]) => (
              <TableRow key={name}>
                <TableCell>{name}</TableCell>
                <TableCell className={num}>{t.played}</TableCell>
                <TableCell className={num}>{t.picked}</TableCell>
                <TableCell className={num}>{pct(t.pickWon, t.picked)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function Heroes({ maps }: { maps: SeriesMap[] }) {
  const by = new Map<string, { picks: number; wins: number }>();
  for (const m of maps)
    for (const l of m.stats) {
      if (!l.hero) continue;
      const t = by.get(l.hero) ?? { picks: 0, wins: 0 };
      t.picks++;
      if (m.winner === l.side) t.wins++;
      by.set(l.hero, t);
    }
  const rows = [...by].sort((a, b) => b[1].picks - a[1].picks || b[1].wins - a[1].wins).slice(0, 10);
  if (!rows.length) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Most picked heroes</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        <GroupedBars
          data={rows.map(([label, t]) => ({ label, picks: t.picks, wins: t.wins }))}
          series={[
            { key: "picks", label: "Picks" },
            { key: "wins", label: "Wins" },
          ]}
        />
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Hero</TableHead>
              <TableHead className={num}>Picks</TableHead>
              <TableHead className={num}>Wins</TableHead>
              <TableHead className={num}>Win rate</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(([hero, t]) => (
              <TableRow key={hero}>
                <TableCell>{hero}</TableCell>
                <TableCell className={num}>{t.picks}</TableCell>
                <TableCell className={num}>{t.wins}</TableCell>
                <TableCell className={num}>{pct(t.wins, t.picks)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

// CODM: each team's map record per mode
function ModeRecords({ maps, teamName }: { maps: SeriesMap[]; teamName: Map<string, string> }) {
  const modes = [...new Set(maps.map((m) => m.mode).filter((m): m is string => !!m))];
  const rec = new Map<string, Record<string, { w: number; l: number }>>();
  for (const m of maps) {
    if (!m.winner || !m.mode || !m.homeTeamId || !m.awayTeamId) continue;
    for (const [teamId, won] of [
      [m.homeTeamId, m.winner === "HOME"],
      [m.awayTeamId, m.winner === "AWAY"],
    ] as const) {
      const r = rec.get(teamId) ?? {};
      const x = (r[m.mode] ??= { w: 0, l: 0 });
      if (won) x.w++;
      else x.l++;
      rec.set(teamId, r);
    }
  }
  if (!rec.size) return null;
  const total = (r: Record<string, { w: number; l: number }>) => Object.values(r).reduce((s, x) => s + x.w, 0);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Win rate by mode</CardTitle>
        <CardDescription>Maps won-lost per mode.</CardDescription>
      </CardHeader>
      <CardContent className="px-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Team</TableHead>
              {modes.map((m) => (
                <TableHead key={m} className={num}>
                  {MODE_LABEL[m] ?? m}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {[...rec]
              .sort((a, b) => total(b[1]) - total(a[1]))
              .map(([teamId, r]) => (
                <TableRow key={teamId}>
                  <TableCell>{teamName.get(teamId) ?? "?"}</TableCell>
                  {modes.map((m) => (
                    <TableCell key={m} className={num}>
                      {r[m] ? `${r[m].w}-${r[m].l} (${pct(r[m].w, r[m].w + r[m].l)})` : "-"}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function Leaders({
  title,
  cols,
  rows,
}: {
  title: string;
  cols: string[];
  rows: { playerId: string; name: string; team: string; values: (string | number)[] }[];
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="px-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">#</TableHead>
              <TableHead>Player</TableHead>
              {cols.map((c) => (
                <TableHead key={c} className={num}>
                  {c}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r, i) => (
              <TableRow key={r.playerId}>
                <TableCell className="tabular-nums text-muted-foreground">{i + 1}</TableCell>
                <TableCell>
                  <span className="block truncate">{r.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{r.team}</span>
                </TableCell>
                {r.values.map((v, j) => (
                  <TableCell key={j} className={num}>
                    {v}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
