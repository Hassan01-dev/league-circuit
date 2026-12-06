import { Award, CalendarClock, MapPin, Tv } from "lucide-react";
import { EntityAvatar } from "@/components/entity-avatar";
import { StatusBadge } from "@/components/status-badge";
import { cn } from "@/lib/utils";

type Team = { name: string; logoUrl: string | null } | null;

export interface HeaderFixture {
  status: string;
  label: string | null;
  round: number;
  bestOf: number;
  scheduledAt: Date | null;
  venue: string | null;
  streamUrl: string | null;
  scoreHome: number | null;
  scoreAway: number | null;
  summaryHome: string | null;
  summaryAway: string | null;
  winner: "HOME" | "AWAY" | null;
  outcome: string | null;
  resultNote: string | null;
  homeTeam: Team;
  awayTeam: Team;
  playerOfMatch: { name: string } | null;
  stage: { name: string };
}

// big scoreboard shared by the admin scoring page and the public scorecard
export function FixtureHeader({ fixture: f }: { fixture: HeaderFixture }) {
  const started = f.status === "LIVE" || f.status === "COMPLETED";
  const side = (team: Team, score: number | null, summary: string | null, won: boolean, right?: boolean) => (
    <div className={cn("flex min-w-0 flex-col items-center gap-2 text-center", right && "")}>
      <EntityAvatar src={team?.logoUrl} name={team?.name ?? "TBD"} className="size-12" />
      <span className={cn("truncate text-sm font-medium sm:text-base", won && "text-chart-3")}>{team?.name ?? "TBD"}</span>
      {started && (
        <span className={cn("font-heading text-3xl font-bold tabular-nums sm:text-4xl", won && "text-chart-3")}>
          {summary ?? score ?? 0}
        </span>
      )}
    </div>
  );

  return (
    <div className={cn("rounded-2xl border bg-card p-5", f.status === "LIVE" && "border-destructive/50 glow-live")}>
      <div className="mb-4 flex flex-wrap items-center justify-center gap-2 text-xs text-muted-foreground">
        <span>{f.stage.name}</span>
        <span>·</span>
        <span>{f.label ?? `Round ${f.round}`}</span>
        {f.bestOf > 1 && <span>· Bo{f.bestOf}</span>}
        <StatusBadge status={f.status} />
      </div>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4">
        {side(f.homeTeam, f.scoreHome, f.summaryHome, f.winner === "HOME")}
        <span className="text-sm text-muted-foreground">vs</span>
        {side(f.awayTeam, f.scoreAway, f.summaryAway, f.winner === "AWAY", true)}
      </div>
      {(f.resultNote || f.outcome === "DRAW" || f.outcome === "NO_RESULT") && (
        <p className="mt-4 text-center text-sm font-medium">
          {f.outcome === "DRAW"
            ? "Draw"
            : f.outcome === "NO_RESULT"
              ? "No result"
              : `${(f.winner === "HOME" ? f.homeTeam : f.awayTeam)?.name ?? ""} ${f.resultNote}`.trim()}
        </p>
      )}
      <div className="mt-4 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {f.scheduledAt && (
          <span className="flex items-center gap-1">
            <CalendarClock className="size-3.5" />
            {f.scheduledAt.toLocaleString("en", { dateStyle: "medium", timeStyle: "short" })}
          </span>
        )}
        {f.venue && (
          <span className="flex items-center gap-1">
            <MapPin className="size-3.5" /> {f.venue}
          </span>
        )}
        {f.streamUrl && /^https?:\/\//.test(f.streamUrl) && (
          <a href={f.streamUrl} target="_blank" rel="noopener noreferrer nofollow" className="flex items-center gap-1 text-primary hover:underline">
            <Tv className="size-3.5" /> Watch
          </a>
        )}
        {f.playerOfMatch && (
          <span className="flex items-center gap-1 text-primary">
            <Award className="size-3.5" /> {f.playerOfMatch.name}
          </span>
        )}
      </div>
    </div>
  );
}
