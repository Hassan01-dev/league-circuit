import { BadgeCheck, Link2, Plus, Trash2, Users } from "lucide-react";
import { pageAccess } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { addPlayer, addTeam, deleteTeam, removePlayer, setTeamFlags, updateRosterEntry, updateTeam } from "@/app/actions/teams";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { ConfirmButton } from "@/components/confirm-button";
import { EntityAvatar } from "@/components/entity-avatar";
import { ImageUpload } from "@/components/image-upload";
import { NativeSelect } from "@/components/native-select";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const metadata = { title: "Teams" };

export default async function TeamsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { tournament: t } = await pageAccess(id, "ADMIN");
  const teams = await prisma.team.findMany({
    where: { tournamentId: id },
    include: { roster: { include: { player: true }, orderBy: [{ role: "asc" }, { player: { name: "asc" } }] } },
    orderBy: [{ status: "asc" }, { createdAt: "asc" }],
  });
  const taken = new Set(teams.flatMap((tm) => tm.roster.map((r) => r.playerId)));
  const library = (
    await prisma.player.findMany({ where: { ownerId: t.ownerId }, orderBy: { name: "asc" } })
  ).filter((p) => !taken.has(p.id));
  const fee = t.entryFee != null;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Add a team</CardTitle>
        </CardHeader>
        <CardContent>
          <ActionForm action={addTeam.bind(null, id)} resetOnSuccess successMessage="Team added" className="flex flex-wrap items-end gap-3">
            <div className="grid min-w-48 flex-1 gap-2">
              <Label htmlFor="team-name">Name</Label>
              <Input id="team-name" name="name" required />
            </div>
            <div className="grid w-24 gap-2">
              <Label htmlFor="team-tag">Tag</Label>
              <Input id="team-tag" name="tag" maxLength={6} placeholder="ABC" />
            </div>
            <SubmitButton>
              <Plus className="size-4" /> Add
            </SubmitButton>
          </ActionForm>
          {t.registrationOpen && (
            <p className="mt-3 text-xs text-muted-foreground">
              Self-registration is on: teams can sign up at <span className="font-mono">/t/…/register</span> and appear below for approval.
            </p>
          )}
        </CardContent>
      </Card>

      {!teams.length && (
        <div className="flex flex-col items-center gap-2 py-10 text-center text-sm text-muted-foreground">
          <Users className="size-8" /> No teams yet. Solo game? Add each player as a one-person team.
        </div>
      )}

      {teams.map((team) => (
        <Card key={team.id} className={team.status === "PENDING" ? "border-chart-4/50" : undefined}>
          <CardHeader className="flex flex-row flex-wrap items-center gap-3">
            <EntityAvatar src={team.logoUrl} name={team.name} />
            <CardTitle className="flex-1 text-base">
              {team.name} {team.tag && <span className="ml-1 font-mono text-xs text-muted-foreground">{team.tag}</span>}
            </CardTitle>
            {team.status === "PENDING" ? (
              <ConfirmButton size="sm" action={setTeamFlags.bind(null, team.id, { approved: true })}>
                Approve
              </ConfirmButton>
            ) : (
              <Badge variant="secondary">{team.roster.length} players</Badge>
            )}
            {fee && (
              <ConfirmButton size="sm" variant={team.feePaid ? "secondary" : "outline"} action={setTeamFlags.bind(null, team.id, { feePaid: !team.feePaid })}>
                {team.feePaid ? "Fee paid ✓" : "Mark fee paid"}
              </ConfirmButton>
            )}
            <ConfirmButton variant="ghost" size="icon-sm" aria-label="Delete team" confirmText={`Delete ${team.name}?`} action={deleteTeam.bind(null, team.id)}>
              <Trash2 className="size-4" />
            </ConfirmButton>
          </CardHeader>
          <CardContent className="space-y-4">
            {team.roster.length > 0 && (
              <div className="divide-y rounded-lg border">
                {team.roster.map((r) => (
                  <details key={r.playerId} className="group">
                    <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 text-sm hover:bg-muted/40">
                      {r.number != null && <span className="w-6 text-right font-mono text-xs text-muted-foreground">{r.number}</span>}
                      <span className="font-medium">{r.player.name}</span>
                      {r.player.nickname && <span className="text-muted-foreground">“{r.player.nickname}”</span>}
                      {r.role !== "PLAYER" && <Badge variant="outline" className="text-[10px]">{r.role.toLowerCase()}</Badge>}
                      <span className="ml-auto flex items-center gap-1 text-xs text-muted-foreground">
                        {r.player.userId ? (
                          <span className="flex items-center gap-1 text-chart-3" title="Linked to an account">
                            <BadgeCheck className="size-3.5" /> linked
                          </span>
                        ) : r.player.email ? (
                          <span className="flex items-center gap-1" title="Links when they sign up with this email">
                            <Link2 className="size-3.5" /> invited
                          </span>
                        ) : null}
                      </span>
                    </summary>
                    <div className="space-y-3 border-t bg-muted/20 p-3">
                      <ActionForm action={updateRosterEntry.bind(null, team.id, r.playerId)} className="grid gap-3 sm:grid-cols-6">
                        <Input name="name" defaultValue={r.player.name} aria-label="Name" className="sm:col-span-2" />
                        <Input name="nickname" defaultValue={r.player.nickname ?? ""} placeholder="IGN / nickname" aria-label="Nickname" />
                        <Input name="email" type="email" defaultValue={r.player.email ?? ""} placeholder="Email (optional)" aria-label="Email" className="sm:col-span-2" />
                        <Input name="number" type="number" min={0} defaultValue={r.number ?? ""} placeholder="#" aria-label="Number" />
                        <NativeSelect name="role" defaultValue={r.role} aria-label="Role" className="sm:col-span-2">
                          <option value="PLAYER">Player</option>
                          <option value="CAPTAIN">Captain</option>
                          <option value="SUBSTITUTE">Substitute</option>
                        </NativeSelect>
                        <div className="flex gap-2 sm:col-span-4 sm:justify-end">
                          <SubmitButton size="sm">Save</SubmitButton>
                          <ConfirmButton type="button" size="sm" variant="ghost" action={removePlayer.bind(null, team.id, r.playerId)}>
                            Remove
                          </ConfirmButton>
                        </div>
                      </ActionForm>
                    </div>
                  </details>
                ))}
              </div>
            )}

            <ActionForm action={addPlayer.bind(null, team.id)} resetOnSuccess successMessage="Player added" className="grid gap-2 sm:grid-cols-6">
              <Input name="name" placeholder="Player name" aria-label="Player name" className="sm:col-span-2" />
              <Input name="email" type="email" placeholder="Email (optional)" aria-label="Email" className="sm:col-span-2" />
              <Input name="nickname" placeholder="IGN" aria-label="Nickname" />
              <SubmitButton variant="secondary">
                <Plus className="size-4" /> Player
              </SubmitButton>
              {library.length > 0 && (
                <NativeSelect name="existingId" defaultValue="" aria-label="Or pick from your players" className="sm:col-span-2">
                  <option value="">…or pick one of your players</option>
                  {library.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                      {p.email ? ` (${p.email})` : ""}
                    </option>
                  ))}
                </NativeSelect>
              )}
            </ActionForm>

            <details className="text-sm">
              <summary className="cursor-pointer text-muted-foreground">Edit team</summary>
              <ActionForm action={updateTeam.bind(null, team.id)} className="mt-3 grid gap-3 sm:grid-cols-2">
                <Input name="name" defaultValue={team.name} aria-label="Team name" />
                <Input name="tag" defaultValue={team.tag ?? ""} maxLength={6} placeholder="Tag" aria-label="Tag" />
                <Input name="contact" defaultValue={team.contact ?? ""} placeholder="Captain contact (admins only)" aria-label="Contact" className="sm:col-span-2" />
                <ImageUpload name="logoUrl" label="Logo" defaultValue={team.logoUrl} />
                <SubmitButton size="sm" className="self-end justify-self-start">Save team</SubmitButton>
              </ActionForm>
            </details>
          </CardContent>
        </Card>
      ))}

      <p className="text-xs text-muted-foreground">
        Emails are optional. Players with an email see this tournament (and their stats) on their dashboard once they sign up and confirm it.
      </p>
    </div>
  );
}
