import { notFound } from "next/navigation";
import { ConfirmButton } from "@/components/confirm-button";
import { Card, CardContent } from "@/components/ui/card";
import { loadCricket } from "./data";
import { other } from "./engine";
import { confirmResult, reopen } from "./actions";
import { CricketPad } from "./pad";
import { CricketSetup } from "./setup";

export async function CricketScoreFixture({ fixtureId }: { fixtureId: string }) {
  const ctx = await loadCricket(fixtureId);
  if (!ctx) notFound();
  const { f, cm, state, settings } = ctx;
  const teams = { HOME: f.homeTeam?.name ?? "TBD", AWAY: f.awayTeam?.name ?? "TBD" };
  const lite = (ps: { id: string; name: string; nickname: string | null }[]) => ps.map((p) => ({ id: p.id, name: p.nickname || p.name }));
  const started = ctx.rows.some((r) => r.balls.length);

  if (!f.homeTeam || !f.awayTeam) {
    return <p className="text-sm text-muted-foreground">Both teams must be known before scoring.</p>;
  }

  if (f.status === "COMPLETED") {
    return (
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {f.winner ? `${teams[f.winner]} ${f.resultNote ?? "won"}` : f.resultNote ?? "Result is final"}. Reopen to correct it.
          </p>
          <ConfirmButton variant="outline" action={reopen.bind(null, fixtureId)} confirmText="Reopen this result?">
            Reopen result
          </ConfirmButton>
        </CardContent>
      </Card>
    );
  }

  const setup = (
    <CricketSetup
      fixtureId={fixtureId}
      teams={teams}
      rosters={{ HOME: lite(f.homeTeam.roster.map((r) => r.player)), AWAY: lite(f.awayTeam.roster.map((r) => r.player)) }}
      initial={{
        tossWinner: cm?.tossWinner ?? null,
        tossDecision: cm?.tossDecision ?? null,
        overs: cm?.overs ?? null,
        lineups: {
          HOME: f.lineups.filter((l) => l.side === "HOME").map((l) => l.playerId),
          AWAY: f.lineups.filter((l) => l.side === "AWAY").map((l) => l.playerId),
        },
      }}
      defaultOvers={settings.oversPerInnings}
    />
  );
  if (!ctx.firstBatting) return <Card><CardContent>{setup}</CardContent></Card>;

  if (state.result) {
    // only reached after a reopen: the balls already decide it
    return (
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm">
            {state.result.winner ? `${teams[state.result.winner]} ${state.result.note}` : state.result.note}
          </p>
          <ConfirmButton action={confirmResult.bind(null, fixtureId)}>Confirm result</ConfirmButton>
        </CardContent>
      </Card>
    );
  }

  const cur = state.current!;
  const row = ctx.rows.find((r) => r.number === cur.number);
  const seq = (row?.balls.at(-1)?.seq ?? 0) + 1;
  const toss = `${teams[cm!.tossWinner!]} won the toss and chose to ${cm!.tossDecision === "BAT" ? "bat" : "bowl"}.`;

  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted-foreground">{toss}</p>
      <CricketPad
        key={`${cur.number}-${seq}`}
        fixtureId={fixtureId}
        seq={seq}
        battingName={teams[cur.battingSide]}
        number={cur.number}
        isSuperOver={cur.isSuperOver}
        card={cur.card}
        overs={ctx.overs}
        batters={lite(ctx.players[cur.battingSide])}
        bowlers={lite(ctx.players[other(cur.battingSide)])}
        rules={{
          ballsPerOver: settings.ballsPerOver,
          wideRuns: settings.wideRuns,
          noBallRuns: settings.noBallRuns,
          maxOversPerBowler: settings.maxOversPerBowler,
        }}
        canAbandon={!ctx.knockout}
        canEditOvers={!cur.isSuperOver}
      />
      {!started && (
        <details className="text-sm">
          <summary className="cursor-pointer text-muted-foreground">Edit toss & playing XI</summary>
          <div className="mt-3">{setup}</div>
        </details>
      )}
    </div>
  );
}
