"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeftRight, Loader2, Undo2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/native-select";
import { cn } from "@/lib/utils";
import { ballLabel, type Innings, type Wicket } from "./engine";
import { abandonMatch, recordBall, setOvers, undoBall, type BallInput } from "./actions";

type P = { id: string; name: string };
type Mode = "bat" | "bye" | "legbye";

const WICKETS: [Wicket, string][] = [
  ["BOWLED", "Bowled"],
  ["CAUGHT", "Caught"],
  ["LBW", "LBW"],
  ["RUN_OUT", "Run out"],
  ["STUMPED", "Stumped"],
  ["HIT_WICKET", "Hit wicket"],
  ["RETIRED_HURT", "Retired hurt"],
  ["RETIRED_OUT", "Retired out"],
  ["OTHER", "Other"],
];
const EITHER_END: Wicket[] = ["RUN_OUT", "RETIRED_HURT", "RETIRED_OUT", "OTHER"];

// Ball-by-ball pad. The server remounts it (key = next seq) after every ball,
// so all local state here is just "the ball being entered".
export function CricketPad(p: {
  fixtureId: string;
  seq: number;
  battingName: string;
  number: number;
  isSuperOver: boolean;
  card: Innings;
  overs: number;
  batters: P[];
  bowlers: P[];
  rules: { ballsPerOver: number; wideRuns: number; noBallRuns: number; maxOversPerBowler: number | null };
  canAbandon: boolean;
  canEditOvers: boolean;
}) {
  const { card, rules } = p;
  const router = useRouter();
  const [pending, start] = useTransition();
  const [pick, setPick] = useState<{ striker?: string; nonStriker?: string; bowler?: string }>({});
  const [swapped, setSwapped] = useState(false);
  const [extra, setExtra] = useState<"NONE" | "WIDE" | "NO_BALL">("NONE");
  const [mode, setMode] = useState<Mode>("bat");
  const [wk, setWk] = useState<{ type: Wicket; nonStriker: boolean; fielderId: string; runs: number } | null>(null);
  const [newOvers, setNewOvers] = useState(String(p.overs));

  const name = (id: string | null | undefined) => p.batters.concat(p.bowlers).find((x) => x.id === id)?.name ?? "?";
  let striker = card.striker ?? pick.striker;
  let nonStriker = card.alone ? striker : card.nonStriker ?? pick.nonStriker;
  if (swapped && !card.alone) [striker, nonStriker] = [nonStriker, striker];
  const bowler = card.needBowler ? pick.bowler : card.bowler ?? undefined;
  const ready = !!(striker && nonStriker && bowler);

  const run = (fn: () => Promise<{ error: string } | { ok: true } | null>) =>
    start(async () => {
      const res = await fn();
      if (res && "error" in res) {
        toast.error(res.error);
        router.refresh();
      }
    });

  const send = (b: Omit<BallInput, "seq" | "strikerId" | "nonStrikerId" | "bowlerId">) => {
    if (!ready) return toast.error("Pick the batters and bowler first.");
    run(() => recordBall(p.fixtureId, { ...b, seq: p.seq, strikerId: striker!, nonStrikerId: nonStriker!, bowlerId: bowler! }));
  };

  // runs in the current extra/mode
  const ball = (r: number, boundary = false) => ({
    extra,
    extraRuns: extra === "WIDE" ? rules.wideRuns + r : extra === "NO_BALL" ? rules.noBallRuns : 0,
    batRuns: extra !== "WIDE" && mode === "bat" ? r : 0,
    byes: extra !== "WIDE" && mode !== "bat" ? r : 0,
    legBye: extra !== "WIDE" && mode === "legbye",
    boundary: boundary && extra !== "WIDE" && mode === "bat",
    wicket: null,
    dismissedNonStriker: false,
    fielderId: null,
  });

  const confirmWicket = () => {
    if (!wk) return;
    const retire = wk.type.startsWith("RETIRED");
    const base = retire
      ? { ...ball(0), extra: "DEAD_BALL" as const, extraRuns: 0 }
      : ball(wk.type === "RUN_OUT" ? wk.runs : 0);
    send({ ...base, wicket: wk.type, dismissedNonStriker: wk.nonStriker, fielderId: wk.fielderId || null });
  };

  const atCrease = new Set([card.striker, card.nonStriker].filter(Boolean));
  const outIds = new Set(card.batting.filter((r) => r.out && r.out.wicket !== "RETIRED_HURT").map((r) => r.playerId));
  const canBat = p.batters.filter((b) => !outIds.has(b.id) && !atCrease.has(b.id));
  const bowled = (id: string) => (card.bowling.find((r) => r.playerId === id)?.balls ?? 0) / rules.ballsPerOver;
  const fresh = card.legal === 0 && card.batting.length === 0;
  const bowlerRow = card.bowling.find((r) => r.playerId === bowler);
  const maxed = bowler && card.needBowler && rules.maxOversPerBowler != null && bowled(bowler) >= rules.maxOversPerBowler;

  const batterSlot = (slot: "striker" | "nonStriker", label: string) => (
    <div className="grid gap-1.5">
      <Label>{label}</Label>
      <NativeSelect className="h-11 text-base" value={pick[slot] ?? ""} onChange={(e) => setPick((x) => ({ ...x, [slot]: e.target.value || undefined }))}>
        <option value="">Pick batter</option>
        {canBat
          .filter((b) => b.id !== pick[slot === "striker" ? "nonStriker" : "striker"])
          .map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
      </NativeSelect>
    </div>
  );

  return (
    <div className="grid gap-4">
      {/* live scoreboard */}
      <Card>
        <CardContent className="grid gap-3">
          {fresh && p.number > 1 && (
            <p className="text-sm font-medium text-primary">
              {p.isSuperOver ? "Super over" : "Innings break"}
              {card.target != null && ` - target ${card.target}`}
            </p>
          )}
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="text-sm text-muted-foreground">
                {p.battingName} {p.isSuperOver && <Badge variant="outline">Super over</Badge>}
              </p>
              <p className="font-heading text-4xl tabular-nums">
                {card.runs}/{card.wickets}{" "}
                <span className="text-xl text-muted-foreground">
                  ({card.overs}/{p.isSuperOver ? 1 : p.overs})
                </span>
              </p>
            </div>
            <div className="text-right text-sm tabular-nums text-muted-foreground">
              <p>CRR {card.crr.toFixed(2)}</p>
              {card.rrr != null && <p>RRR {card.rrr.toFixed(2)}</p>}
              {card.freeHit && <Badge variant="destructive">Free hit</Badge>}
            </div>
          </div>
          {card.need != null && (
            <p className="text-sm font-medium">
              Need {card.need} off {card.ballsLeft} {card.ballsLeft === 1 ? "ball" : "balls"}
            </p>
          )}
          <div className="grid gap-1 text-sm">
            {[striker, card.alone ? undefined : nonStriker].map((id, i) => {
              const r = card.batting.find((x) => x.playerId === id);
              return id ? (
                <div key={id} className="flex items-center justify-between gap-2">
                  <span className={cn("truncate", i === 0 && "font-semibold")}>
                    {name(id)}
                    {i === 0 && " *"}
                  </span>
                  <span className="tabular-nums">
                    {r?.runs ?? 0} ({r?.balls ?? 0})
                  </span>
                </div>
              ) : null;
            })}
            {bowler && (
              <div className="flex items-center justify-between gap-2 text-muted-foreground">
                <span className="truncate">{name(bowler)}</span>
                <span className="tabular-nums">
                  {bowlerRow ? `${bowlerRow.overs}-${bowlerRow.maidens}-${bowlerRow.runs}-${bowlerRow.wickets}` : "0-0-0-0"}
                </span>
              </div>
            )}
          </div>
          {card.thisOver.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {card.thisOver.map((b, i) => {
                const l = ballLabel(b, rules.wideRuns);
                return (
                  <span
                    key={i}
                    className={cn(
                      "flex h-8 min-w-8 items-center justify-center rounded-full border px-2 text-xs font-semibold tabular-nums",
                      l.includes("W") && !l.includes("Wd") ? "border-destructive bg-destructive/15 text-destructive" : /^[46]$/.test(l) ? "border-primary bg-primary/15 text-primary" : "border-border",
                    )}
                  >
                    {l}
                  </span>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* who's on */}
      {(!striker || !nonStriker || !bowler) && (
        <Card>
          <CardContent className="grid gap-3 sm:grid-cols-3">
            {!card.striker && !card.alone && batterSlot("striker", fresh ? "Striker" : "New batter")}
            {!card.nonStriker && !card.alone && batterSlot("nonStriker", fresh ? "Non-striker" : "New batter")}
            {card.needBowler && (
              <div className="grid gap-1.5">
                <Label>{fresh ? "Opening bowler" : "Next over"}</Label>
                <NativeSelect className="h-11 text-base" value={pick.bowler ?? ""} onChange={(e) => setPick((x) => ({ ...x, bowler: e.target.value || undefined }))}>
                  <option value="">Pick bowler</option>
                  {p.bowlers
                    .filter((b) => b.id !== card.lastOverBowler)
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({Math.floor(bowled(b.id))} ov)
                      </option>
                    ))}
                </NativeSelect>
              </div>
            )}
          </CardContent>
        </Card>
      )}
      {maxed && <p className="text-sm text-destructive">{name(bowler)} has bowled the maximum {rules.maxOversPerBowler} overs.</p>}

      {/* the pad */}
      <div className={cn("grid gap-2", (pending || !ready) && "pointer-events-none opacity-60")}>
        <div className="grid grid-cols-4 gap-2">
          {(
            [
              ["Wd", extra === "WIDE", () => { setExtra(extra === "WIDE" ? "NONE" : "WIDE"); setMode("bat"); }],
              ["Nb", extra === "NO_BALL", () => setExtra(extra === "NO_BALL" ? "NONE" : "NO_BALL")],
              ["B", mode === "bye", () => { setMode(mode === "bye" ? "bat" : "bye"); if (extra === "WIDE") setExtra("NONE"); }],
              ["Lb", mode === "legbye", () => { setMode(mode === "legbye" ? "bat" : "legbye"); if (extra === "WIDE") setExtra("NONE"); }],
            ] as const
          ).map(([label, on, fn]) => (
            <Button key={label} type="button" variant={on ? "default" : "secondary"} className="h-12 text-base" onClick={fn}>
              {label}
            </Button>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-2">
          {[0, 1, 2, 3, 4, 6].map((r) => (
            <Button
              key={r}
              type="button"
              variant={r === 4 || r === 6 ? "default" : "outline"}
              className="h-16 font-heading text-2xl"
              onClick={() => send(ball(r, r === 4 || r === 6))}
            >
              {r === 0 && extra === "NONE" && mode === "bat" ? "•" : r}
            </Button>
          ))}
        </div>
        <div className="grid grid-cols-4 gap-2">
          <Button type="button" variant="outline" className="h-11" onClick={() => send(ball(4))}>
            4 ran
          </Button>
          <Button type="button" variant="outline" className="h-11" onClick={() => send(ball(5))}>
            5
          </Button>
          <Button type="button" variant="outline" className="h-11" onClick={() => send({ ...ball(0), extra: "DEAD_BALL", extraRuns: 0 })}>
            Dead
          </Button>
          <Button type="button" variant="destructive" className="h-11 text-base font-bold" onClick={() => setWk(wk ? null : { type: "BOWLED", nonStriker: false, fielderId: "", runs: 0 })}>
            W
          </Button>
        </div>
        {(extra !== "NONE" || mode !== "bat") && (
          <p className="text-center text-xs text-muted-foreground">
            {extra === "WIDE" ? "Wide: tap runs run (0 = just the wide)" : extra === "NO_BALL" ? `No-ball: tap runs ${mode === "bat" ? "off the bat" : mode === "bye" ? "as byes" : "as leg-byes"}` : `Tap ${mode === "bye" ? "byes" : "leg-byes"} run`}
          </p>
        )}
      </div>

      {wk && (
        <Card>
          <CardContent className="grid gap-3">
            <div className="grid grid-cols-3 gap-2">
              {WICKETS.map(([w, label]) => (
                <Button key={w} type="button" size="sm" variant={wk.type === w ? "default" : "outline"} className="h-10" onClick={() => setWk({ ...wk, type: w, nonStriker: EITHER_END.includes(w) ? wk.nonStriker : false })}>
                  {label}
                </Button>
              ))}
            </div>
            {EITHER_END.includes(wk.type) && !card.alone && (
              <div className="grid grid-cols-2 gap-2">
                {[false, true].map((ns) => (
                  <Button key={String(ns)} type="button" variant={wk.nonStriker === ns ? "default" : "outline"} className="h-10" onClick={() => setWk({ ...wk, nonStriker: ns })}>
                    <span className="truncate">{name(ns ? nonStriker : striker)}</span>
                  </Button>
                ))}
              </div>
            )}
            {["CAUGHT", "RUN_OUT", "STUMPED"].includes(wk.type) && (
              <NativeSelect className="h-11 text-base" value={wk.fielderId} onChange={(e) => setWk({ ...wk, fielderId: e.target.value })}>
                <option value="">{wk.type === "RUN_OUT" ? "Fielder (optional)" : "Fielder"}</option>
                {p.bowlers.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </NativeSelect>
            )}
            {wk.type === "RUN_OUT" && (
              <div className="flex items-center gap-2 text-sm">
                <span className="text-muted-foreground">Runs completed</span>
                {[0, 1, 2, 3].map((r) => (
                  <Button key={r} type="button" size="icon" variant={wk.runs === r ? "default" : "outline"} onClick={() => setWk({ ...wk, runs: r })}>
                    {r}
                  </Button>
                ))}
              </div>
            )}
            <Button type="button" variant="destructive" className="h-12 text-base" disabled={pending || !ready} onClick={confirmWicket}>
              Confirm {WICKETS.find(([w]) => w === wk.type)?.[1].toLowerCase()}
              {extra !== "NONE" && ` (${extra === "WIDE" ? "wide" : "no-ball"})`}
            </Button>
          </CardContent>
        </Card>
      )}

      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" className="h-11" disabled={pending} onClick={() => run(() => undoBall(p.fixtureId))}>
          {pending ? <Loader2 className="size-4 animate-spin" /> : <Undo2 className="size-4" />}
          Undo last ball
        </Button>
        {!card.alone && striker && nonStriker && (
          <Button type="button" variant="outline" className="h-11" onClick={() => setSwapped(!swapped)}>
            <ArrowLeftRight className="size-4" /> Swap strike
          </Button>
        )}
      </div>

      <details className="text-sm">
        <summary className="cursor-pointer text-muted-foreground">Match options</summary>
        <div className="mt-3 grid gap-3">
          {p.canEditOvers && (
            <div className="flex items-end gap-2">
              <div className="grid gap-1.5">
                <Label htmlFor="reduce">Overs per innings</Label>
                <Input id="reduce" type="number" min={1} inputMode="numeric" className="w-24" value={newOvers} onChange={(e) => setNewOvers(e.target.value)} />
              </div>
              <Button type="button" variant="secondary" disabled={pending} onClick={() => run(() => setOvers(p.fixtureId, Number(newOvers)))}>
                Set overs
              </Button>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="secondary" disabled={pending} onClick={() => send({ ...ball(0), extra: "PENALTY", extraRuns: 5, batRuns: 0, byes: 0, legBye: false, boundary: false })}>
              5 penalty runs
            </Button>
            {p.canAbandon && (
              <Button
                type="button"
                variant="destructive"
                disabled={pending}
                onClick={() => window.confirm("Abandon the match as no result?") && run(() => abandonMatch(p.fixtureId))}
              >
                Abandon (no result)
              </Button>
            )}
          </div>
        </div>
      </details>
    </div>
  );
}
