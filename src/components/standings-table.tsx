import { EntityAvatar } from "@/components/entity-avatar";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { StandingRow } from "@/lib/sports/standings";
import { cn } from "@/lib/utils";

export type TeamLite = { id: string; name: string; tag: string | null; logoUrl: string | null };

// medal chips for the podium, plain numbers below
export function Rank({ index }: { index: number }) {
  const medal = [
    "bg-primary/15 text-primary ring-1 ring-primary/40",
    "bg-secondary text-secondary-foreground ring-1 ring-border",
    "bg-chart-4/15 text-chart-4 ring-1 ring-chart-4/40",
  ][index];
  if (!medal) return <span className="pl-1.5 text-sm tabular-nums text-muted-foreground">{index + 1}</span>;
  return (
    <span className={cn("grid size-6 place-items-center rounded-md font-heading text-xs font-bold", medal)}>
      {index + 1}
    </span>
  );
}

function Form({ form }: { form: StandingRow["form"] }) {
  return (
    <span className="inline-flex gap-0.5">
      {form.slice(-5).map((r, i) => (
        <span
          key={i}
          title={r === "W" ? "Win" : r === "L" ? "Loss" : "Draw"}
          className={cn(
            "grid size-4 place-items-center rounded-sm text-[9px] font-bold",
            r === "W" && "bg-chart-3/20 text-chart-3",
            r === "L" && "bg-destructive/20 text-destructive",
            r === "D" && "bg-muted text-muted-foreground",
          )}
        >
          {r}
        </span>
      ))}
    </span>
  );
}

const head = "text-[11px] font-medium uppercase tracking-wider text-muted-foreground";

// two-sided league table; `advance` highlights the qualifying spots
export function StandingsTable({
  rows,
  teams,
  advance = 0,
  scoreLabel = "+/-",
  tiebreakLabel,
  showBuchholz,
}: {
  rows: StandingRow[];
  teams: Map<string, TeamLite>;
  advance?: number;
  scoreLabel?: string;
  tiebreakLabel?: string;
  showBuchholz?: boolean;
}) {
  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/40 hover:bg-muted/40">
            <TableHead className={cn("w-10", head)}>#</TableHead>
            <TableHead className={head}>Team</TableHead>
            <TableHead className={cn("text-right", head)}>P</TableHead>
            <TableHead className={cn("text-right", head)}>W</TableHead>
            <TableHead className={cn("text-right", head)}>D</TableHead>
            <TableHead className={cn("text-right", head)}>L</TableHead>
            <TableHead className={cn("text-right", head)}>{scoreLabel}</TableHead>
            {tiebreakLabel && <TableHead className={cn("text-right", head)}>{tiebreakLabel}</TableHead>}
            {showBuchholz && <TableHead className={cn("text-right", head)} title="Buchholz: opponents' combined points">Bh</TableHead>}
            <TableHead className={cn("hidden sm:table-cell", head)}>Form</TableHead>
            <TableHead className={cn("text-right", head)}>Pts</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody className="stagger">
          {rows.map((r, i) => {
            const t = teams.get(r.teamId);
            const diff = r.scoreFor - r.scoreAgainst;
            return (
              <TableRow key={r.teamId} className={cn("border-l-2 border-l-transparent", i < advance && "border-l-chart-3/70 bg-chart-3/5")}>
                <TableCell>
                  <Rank index={i} />
                </TableCell>
                <TableCell>
                  <span className="flex items-center gap-2">
                    <EntityAvatar src={t?.logoUrl} name={t?.name ?? "?"} className="size-6" />
                    <span className="font-medium">{t?.name ?? "Unknown"}</span>
                  </span>
                </TableCell>
                <TableCell className="text-right tabular-nums text-muted-foreground">{r.played}</TableCell>
                <TableCell className="text-right tabular-nums text-chart-3">{r.wins}</TableCell>
                <TableCell className="text-right tabular-nums text-muted-foreground">{r.draws + r.noResults}</TableCell>
                <TableCell className="text-right tabular-nums text-destructive/80">{r.losses}</TableCell>
                <TableCell className="text-right tabular-nums">{diff > 0 ? `+${diff}` : diff}</TableCell>
                {tiebreakLabel && (
                  <TableCell className="text-right tabular-nums">{r.tiebreak >= 0 ? "+" : ""}{r.tiebreak.toFixed(3)}</TableCell>
                )}
                {showBuchholz && <TableCell className="text-right tabular-nums text-muted-foreground">{r.buchholz}</TableCell>}
                <TableCell className="hidden sm:table-cell">
                  <Form form={r.form} />
                </TableCell>
                <TableCell className="text-right font-heading font-semibold tabular-nums text-primary">{r.points}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
