"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { setupMatch } from "./actions";

type P = { id: string; name: string };
type Side = "HOME" | "AWAY";

// toss + playing XI in batting order (tap players in order; none = whole roster)
export function CricketSetup({
  fixtureId,
  teams,
  rosters,
  initial,
  defaultOvers,
}: {
  fixtureId: string;
  teams: Record<Side, string>;
  rosters: Record<Side, P[]>;
  initial: { tossWinner: Side | null; tossDecision: "BAT" | "BOWL" | null; overs: number | null; lineups: Record<Side, string[]> };
  defaultOvers: number;
}) {
  const [toss, setToss] = useState(initial.tossWinner);
  const [decision, setDecision] = useState(initial.tossDecision);
  const [overs, setOvers] = useState(initial.overs ? String(initial.overs) : "");
  const [order, setOrder] = useState(initial.lineups);
  const [pending, start] = useTransition();

  const tap = (side: Side, id: string) =>
    setOrder((o) => ({ ...o, [side]: o[side].includes(id) ? o[side].filter((x) => x !== id) : [...o[side], id] }));

  const save = () => {
    if (!toss || !decision) return toast.error("Enter the toss.");
    start(async () => {
      const res = await setupMatch(fixtureId, {
        tossWinner: toss,
        tossDecision: decision,
        overs: overs ? Number(overs) : null,
        lineups: order,
      });
      if (res && "error" in res) toast.error(res.error);
    });
  };

  const choice = (active: boolean) => cn("h-12 flex-1 text-base", active && "ring-2 ring-primary");

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <Label>Toss won by</Label>
        <div className="flex gap-2">
          {(["HOME", "AWAY"] as const).map((s) => (
            <Button key={s} type="button" variant={toss === s ? "default" : "outline"} className={choice(toss === s)} onClick={() => setToss(s)}>
              <span className="truncate">{teams[s]}</span>
            </Button>
          ))}
        </div>
        <div className="flex gap-2">
          {(["BAT", "BOWL"] as const).map((d) => (
            <Button key={d} type="button" variant={decision === d ? "default" : "outline"} className={choice(decision === d)} onClick={() => setDecision(d)}>
              Chose to {d.toLowerCase()}
            </Button>
          ))}
        </div>
      </div>

      <div className="grid gap-2 sm:max-w-xs">
        <Label htmlFor="overs">Overs per innings</Label>
        <Input id="overs" type="number" inputMode="numeric" min={1} placeholder={String(defaultOvers)} value={overs} onChange={(e) => setOvers(e.target.value)} />
        <p className="text-xs text-muted-foreground">Leave blank for the tournament default ({defaultOvers}).</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {(["HOME", "AWAY"] as const).map((side) => (
          <div key={side} className="grid content-start gap-2">
            <div className="flex items-baseline justify-between gap-2">
              <Label className="truncate">{teams[side]} - batting order</Label>
              {order[side].length > 0 && (
                <button type="button" className="text-xs text-muted-foreground underline" onClick={() => setOrder((o) => ({ ...o, [side]: [] }))}>
                  Clear
                </button>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              {order[side].length ? `${order[side].length} picked` : "Tap players in batting order, or skip to use the whole roster."}
            </p>
            <div className="grid gap-1.5">
              {rosters[side].map((p) => {
                const i = order[side].indexOf(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => tap(side, p.id)}
                    className={cn(
                      "flex h-11 items-center gap-3 rounded-lg border px-3 text-left text-sm transition-colors",
                      i >= 0 ? "border-primary bg-primary/10" : "border-border hover:bg-muted",
                    )}
                  >
                    <span className="w-5 text-right font-heading tabular-nums text-primary">{i >= 0 ? i + 1 : ""}</span>
                    <span className="truncate">{p.name}</span>
                  </button>
                );
              })}
              {!rosters[side].length && <p className="text-sm text-muted-foreground">No players on this roster yet.</p>}
            </div>
          </div>
        ))}
      </div>

      <Button size="lg" className="h-12 text-base" disabled={pending} onClick={save}>
        {pending && <Loader2 className="size-4 animate-spin" />}
        Save toss & teams
      </Button>
    </div>
  );
}
