import { notFound } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { ConfirmButton } from "@/components/confirm-button";
import { NativeSelect } from "@/components/native-select";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { sideTeam, type ScoringFixture } from "@/lib/tournament/queries";
import { deleteEvent, fullTime, reopen, saveLineup, setExtraTime } from "./actions";
import { getFootballFixture, isKnockout, pickList, shirtNumbers } from "./data";
import { score, subsUsed, type Side } from "./engine";
import { EventDialog } from "./event-dialog";
import { ScorersSummary, Timeline } from "./view";

export async function FootballScoreFixture({ fixtureId }: { fixtureId: string }) {
  const data = await getFootballFixture(fixtureId);
  if (!data) notFound();
  const { f, events, match } = data;
  const settings = f.tournament.football;
  const knockout = isKnockout(f);
  const { home, away } = score(events);

  if (f.status === "COMPLETED") {
    return (
      <div className="grid gap-4">
        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">Result is final. Reopen to correct it.</p>
            <ConfirmButton variant="outline" action={reopen.bind(null, fixtureId)} confirmText="Reopen this result?">
              Reopen result
            </ConfirmButton>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <Timeline events={events} />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!f.homeTeam || !f.awayTeam) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-sm text-muted-foreground">Waiting for both teams to be known.</CardContent>
      </Card>
    );
  }

  const sides = (["HOME", "AWAY"] as const).map((side) => ({
    side,
    team: sideTeam(f, side)!.name,
    goals: side === "HOME" ? home : away,
    players: pickList(f, side),
    opponents: pickList(f, side === "HOME" ? "AWAY" : "HOME"),
    subs: subsUsed(events, side),
  }));
  const level = home === away;

  return (
    <div className="grid gap-4">
      <Card>
        <CardContent className="grid gap-4">
          <div className="grid grid-cols-2 gap-3">
            {sides.map((s) => (
              <div key={s.side} className="grid gap-2">
                <p className="truncate text-center text-sm font-medium">{s.team}</p>
                <p className="text-center font-heading text-5xl tabular-nums">{s.goals}</p>
                <EventDialog
                  fixtureId={fixtureId}
                  side={s.side}
                  kind="goal"
                  team={s.team}
                  players={s.players}
                  opponents={s.opponents}
                  trigger={{ size: "lg", className: "h-14 text-base", children: <><Plus className="size-5" /> Goal</> }}
                />
                <div className="grid grid-cols-2 gap-2">
                  <EventDialog fixtureId={fixtureId} side={s.side} kind="card" team={s.team} players={s.players} opponents={s.opponents} trigger={{ variant: "outline", className: "h-10", children: "Card" }} />
                  <EventDialog fixtureId={fixtureId} side={s.side} kind="sub" team={s.team} players={s.players} opponents={s.opponents} trigger={{ variant: "outline", className: "h-10", children: "Sub" }} />
                </div>
                <p className="text-center text-xs tabular-nums text-muted-foreground">
                  Subs {s.subs}
                  {settings?.maxSubs != null && ` / ${settings.maxSubs}`}
                </p>
              </div>
            ))}
          </div>
          <ScorersSummary events={events} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Timeline</CardTitle>
        </CardHeader>
        <CardContent>
          <Timeline
            events={events}
            action={(e) => (
              <ConfirmButton variant="ghost" size="icon-sm" aria-label="Delete event" action={deleteEvent.bind(null, fixtureId, e.id)} confirmText="Delete this event?">
                <Trash2 className="text-muted-foreground" />
              </ConfirmButton>
            )}
          />
        </CardContent>
      </Card>

      <Card>
        <CardContent className="grid gap-4">
          {knockout && settings?.extraTime && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-sm">
                Extra time {match?.extraTime ? <Badge>On</Badge> : <Badge variant="outline">Off</Badge>}
              </span>
              <ConfirmButton variant="outline" size="sm" action={setExtraTime.bind(null, fixtureId, !match?.extraTime)}>
                {match?.extraTime ? "Remove extra time" : "Go to extra time"}
              </ConfirmButton>
            </div>
          )}
          <ActionForm action={fullTime.bind(null, fixtureId)} successMessage="Full time" className="grid gap-4">
            {knockout && level && settings?.penalties !== false && (
              <div className="grid gap-2">
                <p className="text-sm font-medium">Penalty shootout</p>
                <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-3">
                  {sides.map((s, i) => (
                    <div key={s.side} className={i ? "order-3 grid gap-2" : "grid gap-2"}>
                      <Label htmlFor={`pens-${s.side}`} className="truncate">{s.team}</Label>
                      <Input
                        id={`pens-${s.side}`}
                        name={s.side === "HOME" ? "pensHome" : "pensAway"}
                        type="number"
                        min={0}
                        inputMode="numeric"
                        defaultValue={(s.side === "HOME" ? match?.pensHome : match?.pensAway) ?? ""}
                        className="h-12 text-center font-heading text-2xl"
                      />
                    </div>
                  ))}
                  <span className="order-2 pb-3 text-muted-foreground">-</span>
                </div>
              </div>
            )}
            <SubmitButton size="lg" className="h-12 text-base">Full time</SubmitButton>
          </ActionForm>
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2">
        {(["HOME", "AWAY"] as const).map((side) => (
          <LineupForm key={side} f={f} side={side} max={settings?.playersPerSide ?? 11} />
        ))}
      </div>
    </div>
  );
}

// optional: leave every row blank and the whole roster is available
function LineupForm({ f, side, max }: { f: ScoringFixture; side: Side; max: number }) {
  const team = sideTeam(f, side)!;
  const nums = shirtNumbers(f);
  const current = new Map(f.lineups.filter((l) => l.side === side).map((l) => [l.playerId, l.starter ? "starter" : "bench"]));
  return (
    <Card>
      <CardContent>
        <details>
          <summary className="cursor-pointer text-sm font-medium">
            {team.name} lineup{" "}
            <span className="text-muted-foreground">
              {current.size ? `(${[...current.values()].filter((v) => v === "starter").length} starting)` : "(whole squad)"}
            </span>
          </summary>
          {team.roster.length ? (
            <ActionForm action={saveLineup.bind(null, f.id, side)} className="mt-4 grid gap-2">
              <p className="text-xs text-muted-foreground">Up to {max} starters. Leave all blank to use the whole squad.</p>
              {team.roster.map((r) => (
                <div key={r.playerId} className="flex items-center gap-2">
                  <span className="w-6 text-right text-sm tabular-nums text-muted-foreground">{nums.get(r.playerId) ?? ""}</span>
                  <Label htmlFor={`l-${r.playerId}`} className="min-w-0 flex-1 truncate">{r.player.name}</Label>
                  <NativeSelect id={`l-${r.playerId}`} name={`p-${r.playerId}`} defaultValue={current.get(r.playerId) ?? ""} className="w-28">
                    <option value="">-</option>
                    <option value="starter">Starter</option>
                    <option value="bench">Bench</option>
                  </NativeSelect>
                </div>
              ))}
              <SubmitButton variant="outline" className="mt-2">Save lineup</SubmitButton>
            </ActionForm>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">No players on this roster.</p>
          )}
        </details>
      </CardContent>
    </Card>
  );
}
