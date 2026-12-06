import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EntityAvatar } from "@/components/entity-avatar";
import { loadCricket } from "./data";
import { dismissalText, type Innings } from "./engine";
import { ManhattanChart, OverLineChart } from "./charts";

const num = "text-right tabular-nums";

export async function CricketScorecard({ fixtureId }: { fixtureId: string }) {
  const ctx = await loadCricket(fixtureId);
  if (!ctx) notFound();
  const { f, cm, state } = ctx;
  const teams = { HOME: f.homeTeam?.name ?? "TBD", AWAY: f.awayTeam?.name ?? "TBD" };
  const name = (id: string) => ctx.names.get(id)?.name ?? "Unknown";

  const toss = cm?.tossWinner && cm.tossDecision ? `${teams[cm.tossWinner]} won the toss and chose to ${cm.tossDecision === "BAT" ? "bat" : "bowl"}.` : null;
  const result =
    f.status === "COMPLETED"
      ? f.winner
        ? `${teams[f.winner]} ${f.resultNote ?? "won"}`
        : f.resultNote ?? "No result"
      : state.current?.card.need != null
        ? `${teams[state.current.battingSide]} need ${state.current.card.need} off ${state.current.card.ballsLeft} balls`
        : null;

  if (!state.innings.length) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-sm text-muted-foreground">{toss ?? "The match hasn't started yet."}</CardContent>
      </Card>
    );
  }

  const main = state.innings.filter((i) => !i.isSuperOver);
  const series = main.map((i) => teams[i.battingSide]);
  const overs = Math.max(...main.map((i) => i.card.perOver.length));
  const rows = (pick: (c: Innings, team: string, o: number) => Record<string, number | null>) =>
    Array.from({ length: overs }, (_, o) => Object.assign({ over: o + 1 }, ...main.map((i) => pick(i.card, teams[i.battingSide], o))));
  const worm = rows((c, t, o) => ({ [t]: c.worm[o]?.runs ?? null }));
  const manhattan = rows((c, t, o) => ({ [t]: c.perOver[o]?.runs ?? null, [`${t} W`]: c.perOver[o]?.wickets ?? 0 }));
  const rr = rows((c, t, o) => ({ [t]: c.worm[o] ? Number(c.worm[o].rr.toFixed(2)) : null }));

  return (
    <div className="grid gap-6">
      {(toss || result) && (
        <div className="grid gap-1 text-sm">
          {result && <p className="font-medium">{result}</p>}
          {toss && <p className="text-muted-foreground">{toss}</p>}
        </div>
      )}

      {state.innings.map((inn) => {
        const c = inn.card;
        return (
          <Card key={inn.number}>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2">
                {teams[inn.battingSide]}
                {inn.isSuperOver && <Badge variant="outline">Super over</Badge>}
              </CardTitle>
              <span className="font-heading text-xl tabular-nums">{c.score}</span>
            </CardHeader>
            <CardContent className="grid gap-5">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Batter</TableHead>
                    <TableHead className={num}>R</TableHead>
                    <TableHead className={num}>B</TableHead>
                    <TableHead className={num}>4s</TableHead>
                    <TableHead className={num}>6s</TableHead>
                    <TableHead className={num}>SR</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {c.batting.map((r) => (
                    <TableRow key={r.playerId}>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <EntityAvatar src={ctx.names.get(r.playerId)?.photoUrl} name={name(r.playerId)} className="size-6" />
                          <div className="min-w-0">
                            <p className="truncate font-medium">{name(r.playerId)}</p>
                            <p className="truncate text-xs text-muted-foreground">{dismissalText(r.out, name)}</p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className={`${num} font-semibold`}>{r.runs}</TableCell>
                      <TableCell className={num}>{r.balls}</TableCell>
                      <TableCell className={num}>{r.fours}</TableCell>
                      <TableCell className={num}>{r.sixes}</TableCell>
                      <TableCell className={num}>{r.sr.toFixed(1)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
                <TableFooter>
                  <TableRow>
                    <TableCell>
                      Extras <span className="text-xs text-muted-foreground">(b {c.extras.b}, lb {c.extras.lb}, w {c.extras.w}, nb {c.extras.nb}, p {c.extras.p})</span>
                    </TableCell>
                    <TableCell className={num}>{c.extras.total}</TableCell>
                    <TableCell colSpan={4} />
                  </TableRow>
                  <TableRow>
                    <TableCell className="font-semibold">Total</TableCell>
                    <TableCell className={`${num} font-semibold`} colSpan={5}>
                      {c.score} <span className="text-xs font-normal text-muted-foreground">RR {c.crr.toFixed(2)}</span>
                    </TableCell>
                  </TableRow>
                </TableFooter>
              </Table>
              {c.didNotBat.length > 0 && !inn.isSuperOver && (
                <p className="text-sm text-muted-foreground">
                  <span className="font-medium text-foreground">{c.over ? "Did not bat" : "Yet to bat"}:</span> {c.didNotBat.map(name).join(", ")}
                </p>
              )}
              {c.fow.length > 0 && (
                <p className="text-sm text-muted-foreground">
                  <span className="font-medium text-foreground">Fall of wickets:</span>{" "}
                  {c.fow.map((w) => `${w.runs}-${w.wicket} (${name(w.playerId)}, ${w.overs} ov)`).join(", ")}
                </p>
              )}

              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Bowler</TableHead>
                    <TableHead className={num}>O</TableHead>
                    <TableHead className={num}>M</TableHead>
                    <TableHead className={num}>R</TableHead>
                    <TableHead className={num}>W</TableHead>
                    <TableHead className={num}>Econ</TableHead>
                    <TableHead className={num}>Wd</TableHead>
                    <TableHead className={num}>Nb</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {c.bowling.map((r) => (
                    <TableRow key={r.playerId}>
                      <TableCell className="font-medium">{name(r.playerId)}</TableCell>
                      <TableCell className={num}>{r.overs}</TableCell>
                      <TableCell className={num}>{r.maidens}</TableCell>
                      <TableCell className={num}>{r.runs}</TableCell>
                      <TableCell className={`${num} font-semibold`}>{r.wickets}</TableCell>
                      <TableCell className={num}>{r.econ.toFixed(2)}</TableCell>
                      <TableCell className={num}>{r.wides}</TableCell>
                      <TableCell className={num}>{r.noBalls}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              {c.partnerships.length > 0 && (
                <div className="grid gap-1.5">
                  <p className="text-sm font-medium">Partnerships</p>
                  {c.partnerships.map((p, i) => (
                    <div key={i} className="flex items-center justify-between gap-3 text-sm">
                      <span className="truncate text-muted-foreground">
                        {name(p.a)}
                        {p.b && ` & ${name(p.b)}`}
                      </span>
                      <span className="tabular-nums">
                        {p.runs} ({p.balls})
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}

      {overs > 0 && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Worm</CardTitle>
            </CardHeader>
            <CardContent>
              <OverLineChart data={worm} series={series} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Runs per over</CardTitle>
            </CardHeader>
            <CardContent>
              <ManhattanChart data={manhattan} series={series} />
            </CardContent>
          </Card>
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Run rate</CardTitle>
            </CardHeader>
            <CardContent>
              <OverLineChart data={rr} series={series} decimals={2} />
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
