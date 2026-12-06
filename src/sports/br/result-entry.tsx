"use client";

import { Fragment, useState } from "react";
import { ChevronDown, Users } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { EntityAvatar } from "@/components/entity-avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { brPoints, validateBrEntries, type BrConfig } from "./points";
import { saveBrResults } from "./actions";

type Stat = { kills: string; assists: string; damage: string };
export type EntryTeam = {
  teamId: string;
  name: string;
  logoUrl: string | null;
  placement: number | null;
  kills: number;
  penalty: number;
  players: { id: string; name: string; stat: Stat }[];
};

const str = (n: number | null) => (n == null ? "" : String(n));
const int = (v: string) => (v.trim() === "" ? null : Number(v));
const numCls = "h-10 text-center tabular-nums";

export function ResultEntry({ matchId, cfg, teams }: { matchId: string; cfg: BrConfig; teams: EntryTeam[] }) {
  const [rows, setRows] = useState(() =>
    Object.fromEntries(teams.map((t) => [t.teamId, { placement: str(t.placement), kills: str(t.kills), penalty: str(t.penalty) }])),
  );
  const [stats, setStats] = useState(() =>
    Object.fromEntries(teams.map((t) => [t.teamId, Object.fromEntries(t.players.map((p) => [p.id, p.stat]))])),
  );
  const [open, setOpen] = useState<string | null>(null);

  const setRow = (teamId: string, k: "placement" | "kills" | "penalty", v: string) =>
    setRows((r) => ({ ...r, [teamId]: { ...r[teamId], [k]: v } }));
  const setStat = (teamId: string, playerId: string, k: keyof Stat, v: string) =>
    setStats((s) => ({ ...s, [teamId]: { ...s[teamId], [playerId]: { ...s[teamId][playerId], [k]: v } } }));

  // team kills = sum of player kills once any player kill is entered
  const playerKills = (teamId: string) => {
    const ks = Object.values(stats[teamId]).map((p) => p.kills).filter((k) => k.trim() !== "");
    return ks.length ? ks.reduce((a, k) => a + Number(k), 0) : null;
  };
  const parsed = teams.map((t) => ({
    teamId: t.teamId,
    placement: int(rows[t.teamId].placement),
    kills: playerKills(t.teamId) ?? int(rows[t.teamId].kills) ?? 0,
    penalty: int(rows[t.teamId].penalty) ?? 0,
  }));
  const error = validateBrEntries(parsed, teams.length);
  const counts = new Map<number, number>();
  for (const p of parsed) if (p.placement != null) counts.set(p.placement, (counts.get(p.placement) ?? 0) + 1);
  const badPlacement = (p: number | null) =>
    p != null && (!Number.isInteger(p) || p < 1 || p > teams.length || (counts.get(p) ?? 0) > 1);

  return (
    <ActionForm action={saveBrResults.bind(null, matchId)} className="grid gap-4" successMessage="Results saved">
      <div className="grid grid-cols-[minmax(0,1fr)_3.5rem_3.5rem_3.5rem_2.5rem_2rem] items-center gap-x-2 gap-y-1.5 sm:grid-cols-[minmax(0,1fr)_4.5rem_4.5rem_4.5rem_3.5rem_2rem]">
        <span className="text-[11px] uppercase tracking-wider text-muted-foreground">Team</span>
        <span className="text-center text-[11px] uppercase tracking-wider text-muted-foreground">Place</span>
        <span className="text-center text-[11px] uppercase tracking-wider text-muted-foreground">Kills</span>
        <span className="text-center text-[11px] uppercase tracking-wider text-muted-foreground">Pen</span>
        <span className="text-right text-[11px] uppercase tracking-wider text-muted-foreground">Pts</span>
        <span />
        {teams.map((t, i) => {
          const p = parsed[i];
          const pk = playerKills(t.teamId);
          return (
            <Fragment key={t.teamId}>
              <span className="flex min-w-0 items-center gap-2">
                <EntityAvatar src={t.logoUrl} name={t.name} className="hidden size-6 sm:flex" />
                <span className="truncate text-sm font-medium">{t.name}</span>
              </span>
              {/* ponytail: positive tabIndex so Tab runs down the placement column, then kills, then penalty */}
              <Input
                name={`p_${t.teamId}`}
                aria-label={`${t.name} placement`}
                type="number"
                inputMode="numeric"
                min={1}
                max={teams.length}
                tabIndex={1}
                value={rows[t.teamId].placement}
                onChange={(e) => setRow(t.teamId, "placement", e.target.value)}
                aria-invalid={badPlacement(p.placement) || undefined}
                className={numCls}
              />
              <Input
                name={`k_${t.teamId}`}
                aria-label={`${t.name} kills`}
                type="number"
                inputMode="numeric"
                min={0}
                tabIndex={2}
                readOnly={pk != null}
                title={pk != null ? "Sum of player kills" : undefined}
                value={pk != null ? String(pk) : rows[t.teamId].kills}
                onChange={(e) => setRow(t.teamId, "kills", e.target.value)}
                className={cn(numCls, pk != null && "text-muted-foreground")}
              />
              <Input
                name={`pen_${t.teamId}`}
                aria-label={`${t.name} penalty`}
                type="number"
                inputMode="numeric"
                min={0}
                tabIndex={3}
                value={rows[t.teamId].penalty}
                onChange={(e) => setRow(t.teamId, "penalty", e.target.value)}
                className={numCls}
              />
              <span className="text-right font-heading font-semibold tabular-nums text-primary">
                {p.placement != null || p.kills ? brPoints(cfg, p) : "–"}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`${t.name} player stats`}
                aria-expanded={open === t.teamId}
                disabled={!t.players.length}
                onClick={() => setOpen(open === t.teamId ? null : t.teamId)}
              >
                {open === t.teamId ? <ChevronDown className="size-4" /> : <Users className="size-4" />}
              </Button>
              {/* kept mounted while collapsed so the values still submit */}
              <div className={cn("col-span-full mb-2 rounded-lg bg-muted/40 p-3", open !== t.teamId && "hidden")}>
                <div className="grid grid-cols-[minmax(0,1fr)_3.5rem_3.5rem_4.5rem] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_4.5rem_4.5rem_5.5rem]">
                  <span className="text-[11px] uppercase tracking-wider text-muted-foreground">Player</span>
                  <span className="text-center text-[11px] uppercase tracking-wider text-muted-foreground">Kills</span>
                  <span className="text-center text-[11px] uppercase tracking-wider text-muted-foreground">Ast</span>
                  <span className="text-center text-[11px] uppercase tracking-wider text-muted-foreground">Dmg</span>
                  {t.players.map((pl) => (
                    <Fragment key={pl.id}>
                      <span className="truncate text-sm">{pl.name}</span>
                      {(["kills", "assists", "damage"] as const).map((k) => (
                        <Input
                          key={k}
                          name={`p${k[0]}_${t.teamId}_${pl.id}`}
                          aria-label={`${pl.name} ${k}`}
                          type="number"
                          inputMode="numeric"
                          min={0}
                          value={stats[t.teamId][pl.id][k]}
                          onChange={(e) => setStat(t.teamId, pl.id, k, e.target.value)}
                          className={numCls}
                        />
                      ))}
                    </Fragment>
                  ))}
                </div>
              </div>
            </Fragment>
          );
        })}
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <SubmitButton name="mode" value="live" variant="outline" disabled={!!error}>
          Save as live
        </SubmitButton>
        <SubmitButton name="mode" value="final" disabled={!!error}>
          Mark completed
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
