import { BarChart3 } from "lucide-react";
import { TopPlayersChart, TrendChart } from "@/components/charts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { prisma } from "@/lib/prisma";
import { brConfig } from "./engine";
import { brProgression, brTable, type BrResultLike } from "./points";
import { BrBarChart } from "./br-charts";

// Stats tab: every LEADERBOARD stage of the tournament as one sequence of matches.
// ponytail: StageEntry.pointsAdjust is left out here - stage tables show the official totals
export async function BrStats({ tournamentId }: { tournamentId: string }) {
  const [cfg, stages, teamList] = await Promise.all([
    brConfig(tournamentId),
    prisma.stage.findMany({
      where: { tournamentId, type: "LEADERBOARD" },
      orderBy: { order: "asc" },
      include: {
        brMatches: {
          orderBy: { number: "asc" },
          include: { results: { include: { players: { include: { player: { select: { name: true, nickname: true } } } } } } },
        },
      },
    }),
    prisma.team.findMany({ where: { tournamentId }, select: { id: true, name: true } }),
  ]);
  const teamName = new Map(teamList.map((t) => [t.id, t.name]));
  const multi = stages.length > 1;
  const matches = stages.flatMap((s, si) =>
    s.brMatches
      .filter((m) => m.results.some((r) => r.placement != null))
      .map((m) => ({ ...m, label: multi ? `S${si + 1} M${m.number}` : `M${m.number}` })),
  );

  if (!matches.length) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-2 py-10 text-center">
          <BarChart3 className="size-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Stats appear once match results are in.</p>
        </CardContent>
      </Card>
    );
  }

  // global sequence number so matches from different stages don't collide
  const results: BrResultLike[] = matches.flatMap((m, i) => m.results.map((r) => ({ ...r, matchNumber: i + 1 })));
  const table = brTable(results, cfg, teamList.map((t) => t.id)).filter((r) => r.played > 0);
  const name = (id: string) => teamName.get(id) ?? "Unknown";

  const top8 = table.slice(0, 8);
  const race = brProgression(results, cfg).map((p, i) => ({
    label: matches[i].label,
    ...Object.fromEntries(top8.map((r) => [name(r.teamId), p.totals.get(r.teamId) ?? 0])),
  }));

  const split = table.slice(0, 16).map((r) => ({ label: name(r.teamId), Placement: r.placementPoints, Kills: r.killPoints }));
  const killsPerMatch = matches.map((m) => ({ label: m.label, Kills: m.results.reduce((a, r) => a + r.kills, 0) }));

  const players = new Map<string, { name: string; kills: number; damage: number }>();
  for (const pr of matches.flatMap((m) => m.results.flatMap((r) => r.players))) {
    const p = players.get(pr.playerId) ?? { name: pr.player.nickname || pr.player.name, kills: 0, damage: 0 };
    p.kills += pr.kills;
    p.damage += pr.damage ?? 0;
    players.set(pr.playerId, p);
  }
  const top = (k: "kills" | "damage") =>
    [...players.values()].filter((p) => p[k] > 0).sort((a, b) => b[k] - a[k]).slice(0, 10).map((p) => ({ name: p.name, value: p[k] }));
  const fraggers = top("kills");
  const damage = top("damage");

  const lobby = Math.max(...matches.map((m) => m.results.length), 2);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>Points race</CardTitle>
          <CardDescription>Cumulative points for the top {top8.length} teams</CardDescription>
        </CardHeader>
        <CardContent>
          <TrendChart data={race} series={top8.map((r) => name(r.teamId))} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Placement vs kill points</CardTitle>
        </CardHeader>
        <CardContent>
          <BrBarChart data={split} bars={["Placement", "Kills"]} horizontal height={Math.max(240, split.length * 26)} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Kills per match</CardTitle>
        </CardHeader>
        <CardContent>
          <BrBarChart data={killsPerMatch} bars={["Kills"]} />
        </CardContent>
      </Card>

      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>Placement heatmap</CardTitle>
          <CardDescription>Brighter = better finish</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <div
            className="grid min-w-max gap-1 text-xs"
            style={{ gridTemplateColumns: `minmax(8rem, 12rem) repeat(${matches.length}, 2.25rem)` }}
          >
            <span />
            {matches.map((m) => (
              <span key={m.id} className="text-center text-[10px] text-muted-foreground">{m.label}</span>
            ))}
            {table.map((r) => (
              <Row key={r.teamId} name={name(r.teamId)} placements={r.placements} lobby={lobby} />
            ))}
          </div>
        </CardContent>
      </Card>

      {fraggers.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Top fraggers</CardTitle>
          </CardHeader>
          <CardContent>
            <TopPlayersChart data={fraggers} unit="kills" />
          </CardContent>
        </Card>
      )}
      {damage.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Most damage</CardTitle>
          </CardHeader>
          <CardContent>
            <TopPlayersChart data={damage} unit="damage" />
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function Row({ name, placements, lobby }: { name: string; placements: (number | null)[]; lobby: number }) {
  return (
    <>
      <span className="truncate self-center pr-2 font-medium">{name}</span>
      {placements.map((p, i) => (
        <span
          key={i}
          title={p ? `#${p}` : "Did not play"}
          className="grid h-7 place-items-center rounded-sm tabular-nums"
          style={{
            background: p ? `color-mix(in oklch, var(--primary) ${Math.round(90 - ((p - 1) / Math.max(lobby - 1, 1)) * 80)}%, transparent)` : "var(--muted)",
            color: p && p <= lobby / 3 ? "var(--primary-foreground)" : undefined,
          }}
        >
          {p ?? "–"}
        </span>
      ))}
    </>
  );
}
