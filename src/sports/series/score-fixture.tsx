import { notFound } from "next/navigation";
import { ChevronDown, Trash2 } from "lucide-react";
import { isKnockout } from "@/lib/tournament/results";
import { getFixtureForScoring, sidePlayers, type ScoringFixture } from "@/lib/tournament/queries";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { ConfirmButton } from "@/components/confirm-button";
import { NativeSelect } from "@/components/native-select";
import { StatusBadge } from "@/components/status-badge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardAction } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { kindOf, rollup, winsNeeded, type Kind } from "./engine";
import { loadMaps, MODE_LABEL, STAT_COLS, UNIT, type SeriesMap } from "./data";
import { deleteMap, reopen, saveMap, walkover } from "./actions";

export async function SeriesScoreFixture({ fixtureId }: { fixtureId: string }) {
  const f = await getFixtureForScoring(fixtureId);
  const kind = f && kindOf(f.tournament.sport);
  if (!f || !kind) notFound();
  const maps = await loadMaps(kind, { fixtureId });
  const knockout = isKnockout(f);
  const series = rollup(maps.map((m) => m.winner), f.bestOf, knockout);
  const home = f.homeTeam?.name ?? "TBD";
  const away = f.awayTeam?.name ?? "TBD";
  const done = f.status === "COMPLETED";
  const ready = !!(f.homeTeamId && f.awayTeamId);
  const next = done || series.finished || !ready ? 0 : 1;
  const slots = knockout ? maps.length + next : Math.min(f.bestOf, maps.length + next);

  return (
    <div className="grid gap-4">
      <Card>
        <CardContent className="grid gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <StatusBadge status={f.status} />
            <span>
              Best of {f.bestOf} · first to {winsNeeded(f.bestOf)}
            </span>
            <RulesHint f={f} kind={kind} />
            {knockout && <span>· knockout: a level series goes to a decider</span>}
          </div>
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
            <p className="truncate font-medium">{home}</p>
            <p className="font-heading text-4xl tabular-nums">
              {f.scoreHome ?? series.home}
              <span className="px-2 text-muted-foreground">-</span>
              {f.scoreAway ?? series.away}
            </p>
            <p className="truncate text-right font-medium">{away}</p>
          </div>
          {f.resultNote && <p className="text-sm text-muted-foreground">{f.resultNote}</p>}
        </CardContent>
      </Card>

      {done && (
        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">Result is final. Reopen to change maps.</p>
            <ConfirmButton variant="outline" action={reopen.bind(null, fixtureId)} confirmText="Reopen this result?">
              Reopen result
            </ConfirmButton>
          </CardContent>
        </Card>
      )}
      {!ready && <p className="text-sm text-muted-foreground">Both teams must be known before scoring.</p>}

      {Array.from({ length: slots }, (_, i) => (
        <MapCard key={i} f={f} kind={kind} number={i + 1} map={maps.find((m) => m.number === i + 1)} editable={!done && ready} />
      ))}

      {!done && ready && (
        <details className="text-sm">
          <summary className="cursor-pointer text-muted-foreground">Walkover</summary>
          <div className="mt-3 flex flex-wrap gap-2">
            {(["HOME", "AWAY"] as const).map((side) => (
              <ConfirmButton
                key={side}
                variant="secondary"
                size="sm"
                action={walkover.bind(null, fixtureId, side)}
                confirmText="Award this series by walkover?"
              >
                {side === "HOME" ? home : away} wins by walkover
              </ConfirmButton>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

function RulesHint({ f, kind }: { f: ScoringFixture; kind: Kind }) {
  const t = f.tournament;
  if (kind === "TDM" && t.pubg) return <span>· {t.pubg.killLimit} kills or {t.pubg.timeLimitMin} min</span>;
  if (kind === "CS" && t.cs) return <span>· first to {t.cs.roundsToWin} rounds{t.cs.overtime ? ", overtime on" : ", ties allowed"}</span>;
  return null;
}

function MapCard({ f, kind, number, map, editable }: { f: ScoringFixture; kind: Kind; number: number; map?: SeriesMap; editable: boolean }) {
  const home = f.homeTeam?.name ?? "Home";
  const away = f.awayTeam?.name ?? "Away";
  const title = [`${UNIT[kind].map} ${number}`, map?.mode && MODE_LABEL[map.mode], map?.mapName].filter(Boolean).join(" · ");
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="truncate">{map ? title : `${UNIT[kind].map} ${number}`}</CardTitle>
        <CardAction className="flex items-center gap-2">
          {map && (
            <span className="font-heading tabular-nums">
              {map.scoreHome ?? "-"} - {map.scoreAway ?? "-"}
            </span>
          )}
          {map?.winner ? (
            <Badge variant="secondary">{map.winner === "HOME" ? home : away}</Badge>
          ) : map ? (
            <Badge variant="outline">Draw</Badge>
          ) : (
            <Badge variant="outline">Not played</Badge>
          )}
        </CardAction>
      </CardHeader>
      {editable && (
        <CardContent>
          <details open={!map} className="group">
            <summary className="flex cursor-pointer list-none items-center gap-1 text-sm text-muted-foreground">
              <ChevronDown className="size-4 transition-transform group-open:rotate-180" />
              {map ? "Edit" : "Enter result"}
            </summary>
            <ActionForm action={saveMap.bind(null, f.id, number)} className="mt-4 grid gap-4" successMessage="Map saved">
              <MapFields f={f} kind={kind} number={number} map={map} />
              {(kind !== "DOTA" || (f.tournament.dota?.trackHeroes ?? true)) && <StatFields f={f} kind={kind} map={map} />}
              <div className="flex flex-wrap gap-2">
                <SubmitButton>Save {UNIT[kind].map.toLowerCase()}</SubmitButton>
              </div>
            </ActionForm>
            {map && (
              <ConfirmButton
                variant="ghost"
                size="sm"
                className="mt-2 text-destructive"
                action={deleteMap.bind(null, f.id, number)}
                confirmText={`Delete ${UNIT[kind].map.toLowerCase()} ${number}?`}
              >
                <Trash2 className="size-4" /> Delete
              </ConfirmButton>
            )}
          </details>
        </CardContent>
      )}
    </Card>
  );
}

function SideSelect({ name, f, value, empty }: { name: string; f: ScoringFixture; value: string | null | undefined; empty?: string }) {
  return (
    <NativeSelect id={name} name={name} defaultValue={value ?? ""}>
      {empty !== undefined && <option value="">{empty}</option>}
      <option value="HOME">{f.homeTeam?.name ?? "Home"}</option>
      <option value="AWAY">{f.awayTeam?.name ?? "Away"}</option>
    </NativeSelect>
  );
}

function MapName({ pool, value }: { pool: string[]; value: string | null | undefined }) {
  if (!pool.length) return <Input id="mapName" name="mapName" defaultValue={value ?? ""} placeholder="Map" />;
  const options = value && !pool.includes(value) ? [...pool, value] : pool;
  return (
    <NativeSelect id="mapName" name="mapName" defaultValue={value ?? ""}>
      <option value="">-</option>
      {options.map((m) => (
        <option key={m}>{m}</option>
      ))}
    </NativeSelect>
  );
}

function Field({ label, htmlFor, children }: { label: string; htmlFor: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
    </div>
  );
}

function MapFields({ f, kind, number, map }: { f: ScoringFixture; kind: Kind; number: number; map?: SeriesMap }) {
  const t = f.tournament;
  const scoreLabel = UNIT[kind].score;
  const scores = (
    <>
      <Field label={`${f.homeTeam?.name ?? "Home"} ${scoreLabel.toLowerCase()}`} htmlFor="scoreHome">
        <Input id="scoreHome" name="scoreHome" type="number" min={0} inputMode="numeric" defaultValue={map?.scoreHome ?? ""} className="h-12 text-center font-heading text-2xl" />
      </Field>
      <Field label={`${f.awayTeam?.name ?? "Away"} ${scoreLabel.toLowerCase()}`} htmlFor="scoreAway">
        <Input id="scoreAway" name="scoreAway" type="number" min={0} inputMode="numeric" defaultValue={map?.scoreAway ?? ""} className="h-12 text-center font-heading text-2xl" />
      </Field>
    </>
  );
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {kind === "CS" && (
        <>
          <Field label="Map" htmlFor="mapName">
            <MapName pool={t.cs?.mapPool ?? []} value={map?.mapName} />
          </Field>
          {(t.cs?.mapVeto ?? true) ? (
            <Field label="Picked by" htmlFor="pickedBy">
              <SideSelect name="pickedBy" f={f} value={map?.pickedBy} empty="Decider" />
            </Field>
          ) : (
            <div />
          )}
          {scores}
        </>
      )}
      {kind === "DOTA" && (
        <>
          <Field label="Radiant" htmlFor="radiant">
            <SideSelect name="radiant" f={f} value={map?.radiant ?? "HOME"} />
          </Field>
          <Field label="Winner" htmlFor="winner">
            <SideSelect name="winner" f={f} value={map?.winner} empty="-" />
          </Field>
          <Field label="Duration (min)" htmlFor="durationMin">
            <Input id="durationMin" name="durationMin" type="number" min={0} inputMode="numeric" defaultValue={map?.durationMin ?? ""} />
          </Field>
          <div className="hidden sm:block" />
          {scores}
        </>
      )}
      {kind === "CODM" && (
        <>
          <Field label="Mode" htmlFor="mode">
            <NativeSelect id="mode" name="mode" defaultValue={map?.mode ?? t.codm?.modeRotation[number - 1] ?? "HARDPOINT"}>
              {Object.entries(MODE_LABEL).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Map" htmlFor="mapName">
            <MapName pool={t.codm?.mapPool ?? []} value={map?.mapName} />
          </Field>
          {scores}
        </>
      )}
      {kind === "TDM" && (
        <>
          <Field label="Map" htmlFor="mapName">
            <Input id="mapName" name="mapName" defaultValue={map?.mapName ?? ""} placeholder="Warehouse" />
          </Field>
          <div className="hidden sm:block" />
          {scores}
        </>
      )}
    </div>
  );
}

function StatFields({ f, kind, map }: { f: ScoringFixture; kind: Kind; map?: SeriesMap }) {
  const cols = STAT_COLS[kind];
  const grid = { gridTemplateColumns: `minmax(6rem,1fr) ${cols.map((c) => (c.text ? "7rem" : c.key === "nw" ? "5rem" : "3.5rem")).join(" ")}` };
  return (
    <details className="rounded-lg border">
      <summary className="cursor-pointer px-3 py-2 text-sm text-muted-foreground">Player stats (optional)</summary>
      <div className="grid gap-4 overflow-x-auto px-3 pb-3">
        {(["HOME", "AWAY"] as const).map((side) => {
          const players = sidePlayers(f, side);
          return (
            <div key={side} className="grid min-w-max gap-1.5">
              <div className="grid items-center gap-1.5 text-xs text-muted-foreground" style={grid}>
                <span className="font-medium text-foreground">{(side === "HOME" ? f.homeTeam : f.awayTeam)?.name}</span>
                {cols.map((c) => (
                  <span key={c.key} className="text-center">
                    {c.label}
                  </span>
                ))}
              </div>
              {players.length === 0 && <p className="text-xs text-muted-foreground">No players on the roster.</p>}
              {players.map((p) => {
                const line = map?.stats.find((s) => s.playerId === p.id);
                return (
                  <div key={p.id} className="grid items-center gap-1.5" style={grid}>
                    <span className="truncate text-sm">{p.nickname || p.name}</span>
                    {cols.map((c) => (
                      <Input
                        key={c.key}
                        name={`${c.key}_${p.id}`}
                        aria-label={`${p.nickname || p.name} ${c.label}`}
                        type={c.text ? "text" : "number"}
                        min={c.text ? undefined : 0}
                        step={c.decimal ? "0.1" : undefined}
                        inputMode={c.text ? undefined : c.decimal ? "decimal" : "numeric"}
                        defaultValue={line?.[c.field] ?? ""}
                        className="h-8 px-1.5 text-center tabular-nums"
                      />
                    ))}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </details>
  );
}
