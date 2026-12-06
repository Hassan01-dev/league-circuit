import { notFound } from "next/navigation";
import { CalendarClock, KeyRound, Map as MapIcon, Trophy } from "lucide-react";
import { EntityAvatar } from "@/components/entity-avatar";
import { StatusBadge } from "@/components/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { brStageData, canSeeRoom, flatResults, fmtWhen } from "./engine";
import { brPoints, brStandings, placementPointsFor } from "./points";

const MEDAL = [
  "bg-primary/15 text-primary ring-1 ring-primary/40",
  "bg-chart-2/15 text-chart-2 ring-1 ring-chart-2/40",
  "bg-chart-4/15 text-chart-4 ring-1 ring-chart-4/40",
];

export function Rank({ index }: { index: number }) {
  const medal = MEDAL[index];
  if (!medal) return <span className="pl-1.5 text-sm tabular-nums text-muted-foreground">{index + 1}</span>;
  return <span className={cn("grid size-6 place-items-center rounded-md font-heading text-xs font-bold", medal)}>{index + 1}</span>;
}

const head = "text-[11px] font-medium uppercase tracking-wider text-muted-foreground";
const numHead = cn(head, "text-right");
const num = "text-right tabular-nums";

function TeamCell({ team }: { team: { name: string; tag: string | null; logoUrl: string | null } | undefined }) {
  if (!team) return <span className="text-muted-foreground">Unknown team</span>;
  return (
    <span className="flex items-center gap-2.5">
      <EntityAvatar src={team.logoUrl} name={team.name} className="size-7" />
      <span className="font-medium">{team.name}</span>
      {team.tag && <span className="rounded-sm bg-muted px-1.5 py-0.5 font-mono text-[10px] tracking-wider text-muted-foreground">{team.tag}</span>}
    </span>
  );
}

export async function BrStagePublic({ stageId }: { stageId: string; slug: string }) {
  const data = await brStageData(stageId);
  if (!data) notFound();
  const { stage, cfg } = data;
  const teams = new Map(stage.entries.map((e) => [e.teamId, e.team]));
  const rows = brStandings(flatResults(stage.brMatches), cfg, stage.entries);
  const hasAdjust = rows.some((r) => r.adjust !== 0);
  const showRoom = stage.brMatches.some((m) => m.status !== "COMPLETED" && (m.roomId || m.roomPassword))
    ? await canSeeRoom(stage.tournamentId)
    : false;

  return (
    <div className="grid gap-4">
      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Trophy className="size-4 text-primary" /> Overall standings
          </CardTitle>
        </CardHeader>
        <CardContent className="px-0">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40 hover:bg-muted/40">
                <TableHead className={cn("w-12", head)}>#</TableHead>
                <TableHead className={head}>Team</TableHead>
                <TableHead className={numHead}>M</TableHead>
                <TableHead className={numHead} title="Winner winner chicken dinner">WWCD</TableHead>
                <TableHead className={numHead}>Place pts</TableHead>
                <TableHead className={numHead}>Kill pts</TableHead>
                <TableHead className={numHead}>Pen</TableHead>
                {hasAdjust && <TableHead className={numHead}>Adj</TableHead>}
                <TableHead className={numHead}>Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="stagger">
              {rows.map((r, i) => (
                <TableRow key={r.teamId} className={cn("border-l-2 border-l-transparent", i === 0 && "border-l-primary bg-primary/5")}>
                  <TableCell><Rank index={i} /></TableCell>
                  <TableCell><TeamCell team={teams.get(r.teamId)} /></TableCell>
                  <TableCell className={cn(num, "text-muted-foreground")}>{r.played}</TableCell>
                  <TableCell className={num}>{r.wins}</TableCell>
                  <TableCell className={num}>{r.placementPoints}</TableCell>
                  <TableCell className={num}>{r.killPoints}</TableCell>
                  <TableCell className={cn(num, r.penalty && "text-destructive")}>{r.penalty ? `-${r.penalty}` : 0}</TableCell>
                  {hasAdjust && (
                    <TableCell className={cn(num, r.adjust < 0 && "text-destructive", r.adjust > 0 && "text-chart-3")}>
                      {r.adjust > 0 ? `+${r.adjust}` : r.adjust}
                    </TableCell>
                  )}
                  <TableCell className={cn(num, "font-heading text-[15px] font-semibold text-primary")}>{r.total}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {stage.brMatches.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Matches</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2">
            {stage.brMatches.map((m) => {
              const results = [...m.results].sort((a, b) => (a.placement ?? 999) - (b.placement ?? 999));
              const room = showRoom && m.status !== "COMPLETED" && (m.roomId || m.roomPassword);
              return (
                <details key={m.id} open={m.status === "LIVE"} className="rounded-lg border">
                  <summary className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 text-sm">
                    <span className="font-heading font-semibold">Match {m.number}</span>
                    <StatusBadge status={m.status} />
                    {m.map && (
                      <span className="inline-flex items-center gap-1 text-muted-foreground">
                        <MapIcon className="size-3.5" /> {m.map}
                      </span>
                    )}
                    {m.scheduledAt && (
                      <span className="inline-flex items-center gap-1 text-muted-foreground">
                        <CalendarClock className="size-3.5" /> {fmtWhen(m.scheduledAt)}
                      </span>
                    )}
                  </summary>
                  {room && (
                    <div className="mx-3 mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md bg-primary/10 px-3 py-2 text-sm">
                      <KeyRound className="size-4 text-primary" />
                      {m.roomId && <span>Room ID <span className="font-mono font-semibold">{m.roomId}</span></span>}
                      {m.roomPassword && <span>Password <span className="font-mono font-semibold">{m.roomPassword}</span></span>}
                    </div>
                  )}
                  {results.some((r) => r.placement != null) ? (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className={cn("w-12", head)}>#</TableHead>
                          <TableHead className={head}>Team</TableHead>
                          <TableHead className={numHead}>Kills</TableHead>
                          <TableHead className={numHead}>Place pts</TableHead>
                          <TableHead className={numHead}>Kill pts</TableHead>
                          <TableHead className={numHead}>Pen</TableHead>
                          <TableHead className={numHead}>Pts</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {results.map((r) => (
                          <TableRow key={r.id}>
                            <TableCell>{r.placement ? <Rank index={r.placement - 1} /> : <span className="pl-1.5 text-muted-foreground">–</span>}</TableCell>
                            <TableCell><TeamCell team={teams.get(r.teamId)} /></TableCell>
                            <TableCell className={num}>{r.kills}</TableCell>
                            <TableCell className={num}>{placementPointsFor(cfg, r.placement)}</TableCell>
                            <TableCell className={num}>{r.kills * cfg.killPoints}</TableCell>
                            <TableCell className={cn(num, r.penalty && "text-destructive")}>{r.penalty ? `-${r.penalty}` : 0}</TableCell>
                            <TableCell className={cn(num, "font-semibold")}>{r.placement != null ? brPoints(cfg, r) : "–"}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  ) : (
                    <p className="px-3 pb-3 text-sm text-muted-foreground">No results yet.</p>
                  )}
                </details>
              );
            })}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
