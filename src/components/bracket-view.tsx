import Link from "next/link";
import { cn } from "@/lib/utils";

export interface BracketFixture {
  id: string;
  round: number;
  position: number;
  bracket: string | null;
  label: string | null;
  status: string;
  winner: "HOME" | "AWAY" | null;
  scoreHome: number | null;
  scoreAway: number | null;
  resultNote: string | null;
  homeTeam: { name: string; tag: string | null } | null;
  awayTeam: { name: string; tag: string | null } | null;
}

function Card({ f, href }: { f: BracketFixture; href?: string }) {
  const rows = [
    { team: f.homeTeam, score: f.scoreHome, won: f.winner === "HOME" },
    { team: f.awayTeam, score: f.scoreAway, won: f.winner === "AWAY" },
  ];
  const bye = f.resultNote === "Bye";
  const body = (
    <div
      className={cn(
        "w-52 shrink-0 divide-y rounded-md border bg-card text-sm",
        f.status === "LIVE" && "border-destructive/60 glow-live",
        bye && "opacity-60",
        href && "transition-colors hover:border-primary",
      )}
    >
      {rows.map((r, i) => (
        <div key={i} className="flex items-center justify-between gap-2 px-3 py-1.5">
          <span className={cn("truncate", r.won ? "font-semibold text-chart-3" : !r.team && "italic text-muted-foreground")}>
            {r.team ? (r.team.tag ?? r.team.name) : bye ? "bye" : "TBD"}
          </span>
          <span className={cn("tabular-nums", r.won && "font-semibold text-chart-3")}>
            {f.status === "PENDING" || bye || r.score == null ? "–" : r.score}
          </span>
        </div>
      ))}
    </div>
  );
  return href && !bye ? <Link href={href}>{body}</Link> : body;
}

function Rounds({ fixtures, linkBase }: { fixtures: BracketFixture[]; linkBase?: string }) {
  const rounds = [...new Set(fixtures.map((f) => f.round))].sort((a, b) => a - b);
  return (
    <div className="flex gap-8">
      {rounds.map((r) => {
        const inRound = fixtures.filter((f) => f.round === r).sort((a, b) => a.position - b.position);
        const title = inRound.length === 1 && inRound[0].label ? inRound[0].label : `Round ${r}`;
        return (
          <div key={r} className="flex flex-col justify-around gap-4">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{title}</p>
            {inRound.map((f) => (
              <Card key={f.id} f={f} href={linkBase ? `${linkBase}/${f.id}` : undefined} />
            ))}
          </div>
        );
      })}
    </div>
  );
}

// ponytail: columns without SVG connectors; add connector lines if users ask
export function BracketView({ fixtures, linkBase }: { fixtures: BracketFixture[]; linkBase?: string }) {
  if (fixtures.length === 0) return <p className="text-sm text-muted-foreground">No bracket yet.</p>;
  const upper = fixtures.filter((f) => f.bracket === "UPPER" || f.bracket === null);
  const lower = fixtures.filter((f) => f.bracket === "LOWER");
  const final = fixtures.filter((f) => f.bracket === "GRAND_FINAL");
  return (
    <div className="space-y-8 overflow-x-auto pb-2">
      <div className="flex items-center gap-8">
        <Rounds fixtures={upper} linkBase={linkBase} />
        {final.length > 0 && <Rounds fixtures={final} linkBase={linkBase} />}
      </div>
      {lower.length > 0 && (
        <div>
          <p className="mb-3 text-sm font-medium">Lower bracket</p>
          <Rounds fixtures={lower} linkBase={linkBase} />
        </div>
      )}
    </div>
  );
}
