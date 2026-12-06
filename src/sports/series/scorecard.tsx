import { notFound } from "next/navigation";
import { Clock, Crown, Swords } from "lucide-react";
import { getFixtureForScoring } from "@/lib/tournament/queries";
import { EntityAvatar } from "@/components/entity-avatar";
import { StatusBadge } from "@/components/status-badge";
import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { aggregate, byImpact, kindOf, type Aggregate, type Kind, type Side } from "./engine";
import { loadMaps, MODE_LABEL, UNIT, type PlayerLine } from "./data";

type Row = Aggregate & { name: string; photoUrl: string | null; hero: string | null; netWorth: number | null };

// aggregate lines and keep the name; hero / net worth only mean something for a single game
function rows(lines: PlayerLine[], single: boolean): Row[] {
  return aggregate(lines)
    .map((a) => {
      const l = lines.find((x) => x.playerId === a.playerId)!;
      return { ...a, name: l.name, photoUrl: l.photoUrl, hero: single ? l.hero : null, netWorth: single ? l.netWorth : null };
    })
    .sort(byImpact);
}

export async function SeriesScorecard({ fixtureId }: { fixtureId: string }) {
  const f = await getFixtureForScoring(fixtureId);
  const kind = f && kindOf(f.tournament.sport);
  if (!f || !kind) notFound();
  const maps = await loadMaps(kind, { fixtureId });
  const team = (side: Side) => (side === "HOME" ? f.homeTeam : f.awayTeam);
  const name = (side: Side) => team(side)?.name ?? "TBD";
  const all = maps.flatMap((m) => m.stats);
  const mvp = rows(all, false)[0];
  const mvpSide = all.find((l) => l.playerId === mvp?.playerId)?.side;

  return (
    <div className="grid gap-4">
      <Card>
        <CardContent className="grid gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <StatusBadge status={f.status} />
            <span>Best of {f.bestOf}</span>
            {f.resultNote && <span>· {f.resultNote}</span>}
          </div>
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
            {(["HOME", "AWAY"] as const).map((side, i) => (
              <div key={side} className={cn("flex min-w-0 items-center gap-2", i === 1 && "order-3 flex-row-reverse text-right")}>
                <EntityAvatar src={team(side)?.logoUrl} name={name(side)} className="size-10" />
                <span className={cn("truncate font-medium", f.winner === side && "text-primary")}>{name(side)}</span>
              </div>
            ))}
            <p className="order-2 font-heading text-4xl tabular-nums">
              {f.scoreHome ?? 0}
              <span className="px-2 text-muted-foreground">-</span>
              {f.scoreAway ?? 0}
            </p>
          </div>
          {maps.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {maps.map((m) => (
                <Badge key={m.id} variant={m.winner ? "secondary" : "outline"} className="tabular-nums">
                  {m.mapName ?? (m.mode ? MODE_LABEL[m.mode] : `${UNIT[kind].map} ${m.number}`)} {m.scoreHome ?? "-"}-{m.scoreAway ?? "-"}
                </Badge>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {mvp && (
        <Card size="sm" className="ring-primary/40">
          <CardContent className="flex items-center gap-3">
            <Crown className="size-5 text-primary" />
            <EntityAvatar src={mvp.photoUrl} name={mvp.name} />
            <div className="min-w-0">
              <p className="truncate font-medium">
                {mvp.name} <span className="text-muted-foreground">· {mvpSide ? name(mvpSide) : ""}</span>
              </p>
              <p className="text-xs text-muted-foreground tabular-nums">
                {mvp.kills} kills · {mvp.kd} K/D{mvp.adr != null && ` · ${mvp.adr} ADR`}
              </p>
            </div>
            <Badge className="ml-auto">MVP</Badge>
          </CardContent>
        </Card>
      )}

      {maps.length === 0 && (
        <div className="grid place-items-center gap-2 py-10 text-center text-sm text-muted-foreground">
          <Swords className="size-8" />
          No {UNIT[kind].map.toLowerCase()}s played yet.
        </div>
      )}

      {all.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-2">
          {(["HOME", "AWAY"] as const).map((side) => (
            <StatTable key={side} kind={kind} title={`${name(side)} · series`} rows={rows(all.filter((l) => l.side === side), false)} />
          ))}
        </div>
      )}

      {maps.map((m) => (
        <Card key={m.id} size="sm">
          <CardHeader>
            <CardTitle className="truncate">
              {UNIT[kind].map} {m.number}
              {m.mode && ` · ${MODE_LABEL[m.mode]}`}
              {m.mapName && ` · ${m.mapName}`}
            </CardTitle>
            <CardAction className="font-heading text-lg tabular-nums">
              {m.scoreHome ?? "-"} - {m.scoreAway ?? "-"}
            </CardAction>
          </CardHeader>
          <CardContent className="grid gap-3">
            <div className="flex flex-wrap gap-2">
              {m.winner ? <Badge variant="secondary">{name(m.winner)} won</Badge> : <Badge variant="outline">Draw</Badge>}
              {kind === "CS" && <Badge variant="outline">{m.pickedBy ? `Picked by ${name(m.pickedBy)}` : "Decider"}</Badge>}
              {m.radiant && <Badge variant="outline">Radiant: {name(m.radiant)}</Badge>}
              {m.durationMin != null && (
                <Badge variant="outline">
                  <Clock /> {m.durationMin} min
                </Badge>
              )}
            </div>
            {m.stats.length > 0 && (
              <details>
                <summary className="cursor-pointer text-sm text-muted-foreground">Player stats</summary>
                <div className="mt-3 grid gap-4 lg:grid-cols-2">
                  {(["HOME", "AWAY"] as const).map((side) => (
                    <StatTable key={side} kind={kind} title={name(side)} rows={rows(m.stats.filter((l) => l.side === side), true)} single />
                  ))}
                </div>
              </details>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function StatTable({ kind, title, rows, single }: { kind: Kind; title: string; rows: Row[]; single?: boolean }) {
  const num = "text-right tabular-nums";
  const hero = kind === "DOTA" && single;
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="truncate">{title}</CardTitle>
      </CardHeader>
      <CardContent className="px-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Player</TableHead>
              {hero && <TableHead>Hero</TableHead>}
              <TableHead className={num}>K</TableHead>
              <TableHead className={num}>D</TableHead>
              {kind !== "TDM" && <TableHead className={num}>A</TableHead>}
              <TableHead className={num}>{kind === "DOTA" ? "KDA" : "K/D"}</TableHead>
              {kind === "CS" && <TableHead className={num}>ADR</TableHead>}
              {hero && <TableHead className={num}>NW</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r, i) => (
              <TableRow key={r.playerId}>
                <TableCell>
                  <span className="flex items-center gap-2">
                    <EntityAvatar src={r.photoUrl} name={r.name} className="size-6" />
                    <span className={cn("truncate", i === 0 && "font-medium text-primary")}>{r.name}</span>
                  </span>
                </TableCell>
                {hero && <TableCell className="text-muted-foreground">{r.hero ?? "-"}</TableCell>}
                <TableCell className={num}>{r.kills}</TableCell>
                <TableCell className={num}>{r.deaths}</TableCell>
                {kind !== "TDM" && <TableCell className={num}>{r.assists}</TableCell>}
                <TableCell className={num}>{kind === "DOTA" ? r.kda : r.kd}</TableCell>
                {kind === "CS" && <TableCell className={num}>{r.adr ?? "-"}</TableCell>}
                {hero && <TableCell className={num}>{r.netWorth?.toLocaleString() ?? "-"}</TableCell>}
              </TableRow>
            ))}
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="text-center text-muted-foreground">
                  No stats entered.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
