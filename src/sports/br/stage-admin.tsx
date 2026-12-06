import { notFound } from "next/navigation";
import { CalendarClock, Map as MapIcon, Plus, Swords, Trash2 } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { ConfirmButton } from "@/components/confirm-button";
import { NativeSelect } from "@/components/native-select";
import { StatusBadge } from "@/components/status-badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { addBrMatch, deleteBrMatch, setBrLobby, updateBrMatch } from "./actions";
import { brStageData, fmtWhen } from "./engine";
import { ResultEntry } from "./result-entry";

// <input type="datetime-local"> value; server parses it back in the same (server) timezone.
// ponytail: server-local time, convert in the browser if organizers span timezones
function localInput(d: Date | null) {
  if (!d) return "";
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export async function BrStageAdmin({ stageId }: { stageId: string }) {
  const data = await brStageData(stageId);
  if (!data) notFound();
  const { stage, cfg } = data;
  const teams = new Map(stage.entries.map((e) => [e.teamId, e]));
  const groups = [...new Set(stage.entries.map((e) => e.group).filter((g): g is string => !!g))];
  const tooMany = stage.entries.length > cfg.teamsPerLobby;
  const firstOpen = stage.brMatches.find((m) => m.status !== "COMPLETED")?.id;

  const addForm = (
    <ActionForm action={addBrMatch.bind(null, stageId)} className="flex flex-wrap items-end gap-2" successMessage="Match added">
      {groups.length > 0 && (
        <div className="grid gap-1.5">
          <Label htmlFor={`group-${stageId}`} className="text-xs text-muted-foreground">Lobby</Label>
          <NativeSelect id={`group-${stageId}`} name="group" defaultValue="" className="w-40">
            <option value="">All teams</option>
            {groups.map((g) => (
              <option key={g} value={g}>Group {g}</option>
            ))}
          </NativeSelect>
        </div>
      )}
      <SubmitButton size="sm">
        <Plus className="size-4" /> Add match
      </SubmitButton>
    </ActionForm>
  );

  if (!stage.entries.length) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-2 py-10 text-center">
          <Swords className="size-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Add teams to this stage to start creating lobbies.</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Matches</CardTitle>
          <CardDescription>
            {stage.brMatches.length} played or scheduled · {stage.entries.length} teams · lobby size {cfg.teamsPerLobby}
            {tooMany && " - more teams than a lobby holds, pick a group or edit each lobby's teams."}
          </CardDescription>
        </CardHeader>
        <CardContent>{addForm}</CardContent>
      </Card>

      {!stage.brMatches.length && (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-10 text-center">
            <Swords className="size-8 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">No matches yet. Add the first lobby to start entering results.</p>
          </CardContent>
        </Card>
      )}

      {stage.brMatches.map((m) => {
        const inLobby = new Set(m.results.map((r) => r.teamId));
        const entryTeams = m.results
          .map((r) => {
            const team = teams.get(r.teamId)?.team;
            if (!team) return null;
            const stat = new Map(r.players.map((p) => [p.playerId, p]));
            return {
              teamId: r.teamId,
              name: team.name,
              logoUrl: team.logoUrl,
              placement: r.placement,
              kills: r.kills,
              penalty: r.penalty,
              players: team.roster.map(({ player }) => {
                const s = stat.get(player.id);
                return {
                  id: player.id,
                  name: player.nickname || player.name,
                  stat: { kills: s ? String(s.kills) : "", assists: s?.assists?.toString() ?? "", damage: s?.damage?.toString() ?? "" },
                };
              }),
            };
          })
          .filter((t) => t != null)
          .sort((a, b) => (a.placement ?? 999) - (b.placement ?? 999) || a.name.localeCompare(b.name));

        return (
          <Card key={m.id}>
            <CardHeader>
              <CardTitle className="flex flex-wrap items-center gap-2">
                Match {m.number}
                <StatusBadge status={m.status} />
              </CardTitle>
              <CardDescription className="flex flex-wrap gap-x-4 gap-y-1">
                {m.map && (
                  <span className="inline-flex items-center gap-1">
                    <MapIcon className="size-3.5" /> {m.map}
                  </span>
                )}
                {m.scheduledAt && (
                  <span className="inline-flex items-center gap-1">
                    <CalendarClock className="size-3.5" /> {fmtWhen(m.scheduledAt)}
                  </span>
                )}
                <span>{m.results.length} teams</span>
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3">
              <details open={m.id === firstOpen} className="group">
                <summary className="cursor-pointer text-sm font-medium">Results</summary>
                <div className="mt-3">
                  {entryTeams.length ? (
                    <ResultEntry matchId={m.id} cfg={cfg} teams={entryTeams} />
                  ) : (
                    <p className="text-sm text-muted-foreground">No teams in this lobby. Pick them under Lobby teams.</p>
                  )}
                </div>
              </details>

              <details>
                <summary className="cursor-pointer text-sm font-medium">Match settings</summary>
                <ActionForm action={updateBrMatch.bind(null, m.id)} className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div className="grid gap-1.5">
                    <Label htmlFor={`map-${m.id}`}>Map</Label>
                    <Input id={`map-${m.id}`} name="map" defaultValue={m.map ?? ""} list={`maps-${m.id}`} />
                    <datalist id={`maps-${m.id}`}>
                      {cfg.maps.map((x) => (
                        <option key={x} value={x} />
                      ))}
                    </datalist>
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor={`when-${m.id}`}>Scheduled</Label>
                    <Input id={`when-${m.id}`} name="scheduledAt" type="datetime-local" defaultValue={localInput(m.scheduledAt)} />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor={`room-${m.id}`}>Room ID</Label>
                    <Input id={`room-${m.id}`} name="roomId" defaultValue={m.roomId ?? ""} autoComplete="off" />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor={`pass-${m.id}`}>Room password</Label>
                    <Input id={`pass-${m.id}`} name="roomPassword" defaultValue={m.roomPassword ?? ""} autoComplete="off" />
                  </div>
                  <p className="text-xs text-muted-foreground sm:col-span-2">
                    Room details are shown only to staff and signed-in players on this tournament&apos;s rosters.
                  </p>
                  <div className="sm:col-span-2">
                    <SubmitButton size="sm">Save</SubmitButton>
                  </div>
                </ActionForm>
              </details>

              <details>
                <summary className="cursor-pointer text-sm font-medium">Lobby teams</summary>
                <ActionForm action={setBrLobby.bind(null, m.id)} className="mt-3 grid gap-3" successMessage="Lobby updated">
                  <div className="grid gap-x-4 gap-y-1.5 sm:grid-cols-2 lg:grid-cols-3">
                    {stage.entries.map((e) => (
                      <label key={e.teamId} className="flex items-center gap-2 text-sm">
                        <input type="checkbox" name="team" value={e.teamId} defaultChecked={inLobby.has(e.teamId)} className="size-4 accent-primary" />
                        <span className="truncate">{e.team.name}</span>
                        {e.group && <span className="text-xs text-muted-foreground">({e.group})</span>}
                      </label>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground">Unchecking a team deletes its result for this match.</p>
                  <div>
                    <SubmitButton size="sm" variant="outline">Update lobby</SubmitButton>
                  </div>
                </ActionForm>
              </details>

              <div>
                <ConfirmButton
                  variant="ghost"
                  size="sm"
                  className="text-destructive"
                  action={deleteBrMatch.bind(null, m.id)}
                  confirmText={`Delete match ${m.number} and its results?`}
                >
                  <Trash2 className="size-4" /> Delete match
                </ConfirmButton>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
