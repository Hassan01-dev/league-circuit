import type { ReactNode } from "react";
import { ArrowLeftRight, CircleX, Goal } from "lucide-react";
import { sidePlayers, type ScoringFixture } from "@/lib/tournament/queries";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { isGoal, sentOff, type Side } from "./engine";
import { shirtNumbers, type FootballEventRow } from "./data";

const Card_ = ({ red }: { red?: boolean }) => (
  <span
    aria-label={red ? "Red card" : "Yellow card"}
    className={cn("inline-block h-3.5 w-2.5 shrink-0 rounded-[2px]", red ? "bg-destructive" : "bg-chart-1")}
  />
);

function EventIcon({ e, secondYellow }: { e: FootballEventRow; secondYellow: boolean }) {
  if (isGoal(e)) return <Goal className={cn("size-4", e.type === "OWN_GOAL" ? "text-destructive" : "text-primary")} />;
  if (e.type === "PENALTY_MISS") return <CircleX className="size-4 text-muted-foreground" />;
  if (e.type === "SUB") return <ArrowLeftRight className="size-4 text-chart-3" />;
  if (secondYellow)
    return (
      <span className="inline-flex -space-x-1">
        <Card_ />
        <Card_ red />
      </span>
    );
  return <Card_ red={e.type === "RED"} />;
}

function describe(e: FootballEventRow, secondYellow: boolean): { main: string; sub?: string } {
  const p = e.player?.name;
  const r = e.relatedPlayer?.name;
  switch (e.type) {
    case "GOAL":
      return { main: p ?? "Goal", sub: r ? `Assist: ${r}` : undefined };
    case "PENALTY_GOAL":
      return { main: `${p ?? "Goal"} (pen)` };
    case "OWN_GOAL":
      return { main: `${p ?? "Own goal"} (og)` };
    case "PENALTY_MISS":
      return { main: p ?? "Penalty", sub: "Missed penalty" };
    case "YELLOW":
      return { main: p ?? "Yellow card", sub: secondYellow ? "Second yellow - sent off" : undefined };
    case "RED":
      return { main: p ?? "Red card", sub: p ? "Sent off" : undefined };
    case "SUB":
      return { main: p ? `On: ${p}` : "Substitution", sub: r ? `Off: ${r}` : undefined };
  }
}

const minuteText = (m: number | null) => (m == null ? "" : `${m}'`);

// home events on the left, away on the right, minute down the middle
export function Timeline({
  events,
  action,
}: {
  events: FootballEventRow[];
  action?: (e: FootballEventRow) => ReactNode;
}) {
  if (!events.length) return <p className="py-6 text-center text-sm text-muted-foreground">No events yet.</p>;
  const yellows = new Map<string, number>();
  return (
    <ol className="grid gap-1">
      {events.map((e) => {
        let second = false;
        if (e.type === "YELLOW" && e.playerId) {
          const n = (yellows.get(e.playerId) ?? 0) + 1;
          yellows.set(e.playerId, n);
          second = n === 2;
        }
        const d = describe(e, second);
        const home = e.side === "HOME";
        const body = (
          <div className={cn("flex min-w-0 items-center gap-2", !home && "flex-row-reverse text-right")}>
            <EventIcon e={e} secondYellow={second} />
            <div className="min-w-0">
              <p className={cn("truncate text-sm", isGoal(e) && "font-medium")}>{d.main}</p>
              {d.sub && <p className="truncate text-xs text-muted-foreground">{d.sub}</p>}
            </div>
            {action?.(e)}
          </div>
        );
        return (
          <li key={e.id} className="grid grid-cols-[1fr_3rem_1fr] items-center gap-2 rounded-md px-1 py-1.5 even:bg-muted/30">
            <div>{home && body}</div>
            <span className="text-center font-heading text-sm tabular-nums text-muted-foreground">{minuteText(e.minute)}</span>
            <div className="flex justify-end">{!home && body}</div>
          </li>
        );
      })}
    </ol>
  );
}

// "Name 12', 67' (pen)" per scorer, own goals listed under the credited side
export function scorerLines(events: FootballEventRow[], side: Side) {
  const lines = new Map<string, string[]>();
  for (const e of events) {
    if (!isGoal(e) || e.side !== side) continue;
    const label = `${e.player?.name ?? "Goal"}${e.type === "OWN_GOAL" ? " (og)" : ""}`;
    const bit = [minuteText(e.minute), e.type === "PENALTY_GOAL" ? "(pen)" : ""].filter(Boolean).join(" ");
    lines.set(label, [...(lines.get(label) ?? []), bit]);
  }
  return [...lines].map(([name, mins]) => `${name} ${mins.filter(Boolean).join(", ")}`.trim());
}

export function ScorersSummary({ events }: { events: FootballEventRow[] }) {
  const home = scorerLines(events, "HOME");
  const away = scorerLines(events, "AWAY");
  if (!home.length && !away.length) return null;
  return (
    <div className="grid grid-cols-2 gap-4 text-sm text-muted-foreground">
      <ul className="grid gap-0.5">
        {home.map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
      <ul className="grid gap-0.5 text-right">
        {away.map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
    </div>
  );
}

// starters + bench per side with goal/card/sub markers; no lineup set = squad list
export function Lineups({ f, events }: { f: ScoringFixture; events: FootballEventRow[] }) {
  const nums = shirtNumbers(f);
  const off = sentOff(events);
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {(["HOME", "AWAY"] as const).map((side) => {
        const team = side === "HOME" ? f.homeTeam : f.awayTeam;
        const lineup = f.lineups.filter((l) => l.side === side);
        const groups = lineup.length
          ? [
              { title: "Starting", players: lineup.filter((l) => l.starter).map((l) => l.player) },
              { title: "Bench", players: lineup.filter((l) => !l.starter).map((l) => l.player) },
            ]
          : [{ title: "Squad", players: sidePlayers(f, side) }];
        return (
          <Card key={side}>
            <CardHeader>
              <CardTitle className="truncate">{team?.name ?? "TBD"}</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              {groups.map(
                (g) =>
                  g.players.length > 0 && (
                    <div key={g.title} className="grid gap-1">
                      <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{g.title}</p>
                      <ul className="grid gap-1">
                        {g.players.map((p) => {
                          const goals = events.filter((e) => e.playerId === p.id && (e.type === "GOAL" || e.type === "PENALTY_GOAL")).length;
                          const yellow = events.some((e) => e.playerId === p.id && e.type === "YELLOW");
                          const on = events.find((e) => e.type === "SUB" && e.playerId === p.id);
                          const subOff = events.find((e) => e.type === "SUB" && e.relatedPlayerId === p.id);
                          return (
                            <li key={p.id} className="flex items-center gap-2 text-sm">
                              <span className="w-6 text-right tabular-nums text-muted-foreground">{nums.get(p.id) ?? ""}</span>
                              <span className="min-w-0 flex-1 truncate">{p.name}</span>
                              {Array.from({ length: goals }, (_, i) => (
                                <Goal key={i} className="size-3.5 text-primary" />
                              ))}
                              {off.has(p.id) ? <Card_ red /> : yellow && <Card_ />}
                              {on && (
                                <span className="text-xs tabular-nums text-chart-3">↑{minuteText(on.minute)}</span>
                              )}
                              {subOff && (
                                <span className="text-xs tabular-nums text-muted-foreground">↓{minuteText(subOff.minute)}</span>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ),
              )}
              {groups.every((g) => !g.players.length) && <p className="text-sm text-muted-foreground">No players listed.</p>}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
