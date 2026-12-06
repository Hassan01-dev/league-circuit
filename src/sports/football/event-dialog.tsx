"use client";

import { useCallback, useState } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { NativeSelect } from "@/components/native-select";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { addEvent } from "./actions";
import type { PickPlayer } from "./data";
import type { EventType, Side } from "./engine";

type Kind = "goal" | "card" | "sub";

const TYPES: Record<Kind, [EventType, string][]> = {
  goal: [
    ["GOAL", "Goal"],
    ["PENALTY_GOAL", "Penalty goal"],
    ["OWN_GOAL", "Own goal (by opponent)"],
    ["PENALTY_MISS", "Penalty missed"],
  ],
  card: [
    ["YELLOW", "Yellow card"],
    ["RED", "Red card"],
  ],
  sub: [["SUB", "Substitution"]],
};

function PlayerSelect({ id, name, label, players }: { id: string; name: string; label: string; players: PickPlayer[] }) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <NativeSelect id={id} name={name} defaultValue="" className="h-10">
        <option value="">Unknown / skip</option>
        {players.map((p) => (
          <option key={p.id} value={p.id}>
            {p.label}
          </option>
        ))}
      </NativeSelect>
    </div>
  );
}

// quick picker: every field optional so a friendly can just tap "Add"
export function EventDialog({
  fixtureId,
  side,
  kind,
  team,
  players,
  opponents,
  trigger,
}: {
  fixtureId: string;
  side: Side;
  kind: Kind;
  team: string;
  players: PickPlayer[];
  opponents: PickPlayer[];
  trigger: React.ComponentProps<typeof Button>;
}) {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<EventType>(TYPES[kind][0][0]);
  const close = useCallback(() => setOpen(false), []);
  const k = `${side}-${kind}`;

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) setType(TYPES[kind][0][0]);
      }}
    >
      <DialogTrigger render={<Button {...trigger} />} />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{team}</DialogTitle>
        </DialogHeader>
        <ActionForm action={addEvent.bind(null, fixtureId)} onSuccess={close} successMessage="Added" className="grid gap-4">
          <input type="hidden" name="side" value={side} />
          <input type="hidden" name="type" value={type} />
          {TYPES[kind].length > 1 && (
            <div className="grid grid-cols-2 gap-2">
              {TYPES[kind].map(([t, label]) => (
                <Button key={t} type="button" variant={type === t ? "default" : "outline"} onClick={() => setType(t)} className="h-10 whitespace-normal">
                  {label}
                </Button>
              ))}
            </div>
          )}
          {kind === "sub" ? (
            <>
              <PlayerSelect id={`${k}-on`} name="playerId" label="Player on" players={players} />
              <PlayerSelect id={`${k}-off`} name="relatedPlayerId" label="Player off" players={players} />
            </>
          ) : (
            <PlayerSelect
              key={type === "OWN_GOAL" ? "og" : "own"}
              id={`${k}-player`}
              name="playerId"
              label={type === "OWN_GOAL" ? "Scored by (opponent)" : kind === "card" ? "Player" : type === "PENALTY_MISS" ? "Taker" : "Scorer"}
              players={type === "OWN_GOAL" ? opponents : players}
            />
          )}
          {type === "GOAL" && <PlayerSelect id={`${k}-assist`} name="relatedPlayerId" label="Assist" players={players} />}
          <div className="grid gap-2">
            <Label htmlFor={`${k}-minute`}>Minute</Label>
            <Input id={`${k}-minute`} name="minute" type="number" min={0} max={150} inputMode="numeric" className="h-10" />
          </div>
          <SubmitButton size="lg" className="h-12 text-base">
            Add
          </SubmitButton>
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}
