import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { leagueTable } from "@/lib/sports/standings";
import { SPORTS } from "@/lib/sports/meta";
import { moduleFor } from "@/sports/registry";
import { BracketView } from "@/components/bracket-view";
import { StandingsTable, type TeamLite } from "@/components/standings-table";
import { StatusBadge } from "@/components/status-badge";
import { cn } from "@/lib/utils";

const BRACKETS = new Set(["SINGLE_ELIM", "DOUBLE_ELIM", "LADDER"]);
const TABLES = new Set(["ROUND_ROBIN", "GROUPS", "SWISS"]);

export async function loadStage(stageId: string) {
  return prisma.stage.findUnique({
    where: { id: stageId },
    include: {
      tournament: { include: { pubg: true, codm: true } },
      entries: { include: { team: true } },
      fixtures: {
        orderBy: [{ round: "asc" }, { position: "asc" }],
        include: { homeTeam: true, awayTeam: true },
      },
    },
  });
}

// Standings / bracket + fixture list for one two-sided stage. Shared by admin and public.
export async function StageView({ stageId, linkBase }: { stageId: string; linkBase: string }) {
  const stage = await loadStage(stageId);
  if (!stage) return null;
  const t = stage.tournament;
  const mod = moduleFor(t.sport, (t.pubg ?? t.codm) as never);
  const teams = new Map<string, TeamLite>(stage.entries.map((e) => [e.teamId, e.team]));
  const pts = { win: t.pointsWin, draw: t.pointsDraw, loss: t.pointsLoss, noResult: t.pointsNoResult };
  const adjust = new Map(stage.entries.map((e) => [e.teamId, e.pointsAdjust]));
  const tiebreak = TABLES.has(stage.type) && mod.tiebreak ? await mod.tiebreak(stage.id) : undefined;
  const tiebreakLabel = tiebreak ? (t.sport === "CRICKET" ? "NRR" : "Diff") : undefined;
  const scoreLabel = t.sport === "FOOTBALL" || t.sport === "GENERIC" ? "GD" : t.sport === "CRICKET" ? "Runs" : "Maps";

  const groups = stage.type === "GROUPS" ? [...new Set(stage.entries.map((e) => e.group ?? "A"))].sort() : [null];

  return (
    <div className="space-y-6">
      {TABLES.has(stage.type) && stage.fixtures.length > 0 && (
        <div className={cn("grid gap-4", groups.length > 1 && "lg:grid-cols-2")}>
          {groups.map((g) => {
            const ids = stage.entries.filter((e) => !g || (e.group ?? "A") === g).map((e) => e.teamId);
            const rows = leagueTable(
              stage.fixtures.filter((f) => !g || f.group === g),
              ids,
              pts,
              { adjust, tiebreak },
            );
            return (
              <div key={g ?? "all"} className="space-y-2">
                {g && <h3 className="text-sm font-medium">Group {g}</h3>}
                <StandingsTable
                  rows={rows}
                  teams={teams}
                  advance={stage.advancePerGroup ?? 0}
                  scoreLabel={scoreLabel}
                  tiebreakLabel={tiebreakLabel}
                  showBuchholz={stage.type === "SWISS"}
                />
              </div>
            );
          })}
        </div>
      )}

      {BRACKETS.has(stage.type) && <BracketView fixtures={stage.fixtures} linkBase={linkBase} />}

      {!BRACKETS.has(stage.type) && <FixtureList fixtures={stage.fixtures} linkBase={linkBase} scoreName={SPORTS[t.sport].scoreLabel} />}
    </div>
  );
}

type FixtureItem = NonNullable<Awaited<ReturnType<typeof loadStage>>>["fixtures"][number];

export function FixtureList({ fixtures, linkBase }: { fixtures: FixtureItem[]; linkBase: string; scoreName?: string }) {
  if (!fixtures.length) return null;
  const rounds = [...new Set(fixtures.map((f) => f.round))];
  return (
    <div className="space-y-4">
      {rounds.map((r) => (
        <div key={r} className="space-y-1.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Round {r}</p>
          <div className="divide-y rounded-xl border bg-card">
            {fixtures
              .filter((f) => f.round === r)
              .map((f) => (
                <FixtureRow key={f.id} f={f} href={`${linkBase}/${f.id}`} />
              ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function FixtureRow({ f, href }: { f: FixtureItem; href: string }) {
  const bye = f.resultNote === "Bye";
  const side = (team: FixtureItem["homeTeam"], score: number | null, summary: string | null, won: boolean) => (
    <span className={cn("flex min-w-0 items-center gap-2", won && "font-semibold text-chart-3")}>
      <span className="truncate">{team?.name ?? (bye ? "bye" : "TBD")}</span>
      {f.status !== "PENDING" && f.status !== "SCHEDULED" && !bye && (
        <span className="ml-auto shrink-0 tabular-nums">{summary ?? score ?? 0}</span>
      )}
    </span>
  );
  const body = (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 px-3 py-2.5 text-sm">
      {side(f.homeTeam, f.scoreHome, f.summaryHome, f.winner === "HOME")}
      <span className="flex flex-col items-center gap-0.5">
        {f.status === "COMPLETED" ? (
          <span className="text-[10px] uppercase text-muted-foreground">{bye ? "bye" : f.outcome === "DRAW" ? "draw" : "ft"}</span>
        ) : (
          <StatusBadge status={f.status} />
        )}
        {f.scheduledAt && f.status !== "COMPLETED" && (
          <span className="text-[10px] text-muted-foreground">
            {f.scheduledAt.toLocaleString("en", { dateStyle: "short", timeStyle: "short" })}
          </span>
        )}
      </span>
      {side(f.awayTeam, f.scoreAway, f.summaryAway, f.winner === "AWAY")}
    </div>
  );
  return bye ? body : (
    <Link href={href} className="block transition-colors hover:bg-muted/40">
      {body}
    </Link>
  );
}
