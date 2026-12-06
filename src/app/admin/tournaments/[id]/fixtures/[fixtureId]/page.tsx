import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { atLeast, pageAccess } from "@/lib/access";
import { getFixtureForScoring, settingsOf } from "@/lib/tournament/queries";
import { genericModule, moduleFor } from "@/sports/registry";
import { updateFixtureDetails } from "@/app/actions/stages";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { FixtureHeader } from "@/components/fixture-header";
import { NativeSelect } from "@/components/native-select";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const local = (d: Date | null) => (d ? new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "");

export default async function FixtureAdminPage({ params }: { params: Promise<{ id: string; fixtureId: string }> }) {
  const { id, fixtureId } = await params;
  const { role } = await pageAccess(id, "SCORER");
  const f = await getFixtureForScoring(fixtureId);
  if (!f || f.tournamentId !== id) notFound();

  const mod = moduleFor(f.tournament.sport, settingsOf(f.tournament) as never);
  const Score = mod.ScoreFixture ?? genericModule.ScoreFixture!;
  const players = [...(f.homeTeam?.roster ?? []), ...(f.awayTeam?.roster ?? [])].map((r) => r.player);
  const ready = f.homeTeam && f.awayTeam;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" size="sm" nativeButton={false} render={<Link href={`/admin/tournaments/${id}/stages`} />}>
          <ArrowLeft className="size-4" /> Fixtures
        </Button>
        <Button variant="ghost" size="sm" nativeButton={false} render={<Link href={`/t/${f.tournament.slug}/fixtures/${f.id}`} target="_blank" />}>
          <ExternalLink className="size-4" /> Public view
        </Button>
      </div>

      <FixtureHeader fixture={f} />

      {ready ? (
        <Score fixtureId={f.id} />
      ) : (
        <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
          Waiting for both teams - this fixture fills in as earlier results come in.
        </p>
      )}

      {atLeast(role, "ADMIN") && (
        <details className="text-sm">
          <summary className="cursor-pointer text-muted-foreground">Schedule, stream &amp; player of the match</summary>
          <Card className="mt-3">
            <CardContent>
              <ActionForm action={updateFixtureDetails.bind(null, f.id)} className="grid gap-4 sm:grid-cols-2">
                <div className="grid gap-2">
                  <Label htmlFor="scheduledAt">Starts</Label>
                  <Input id="scheduledAt" name="scheduledAt" type="datetime-local" defaultValue={local(f.scheduledAt)} />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="venue">Venue / server</Label>
                  <Input id="venue" name="venue" defaultValue={f.venue ?? ""} />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="streamUrl">Stream link</Label>
                  <Input id="streamUrl" name="streamUrl" type="url" defaultValue={f.streamUrl ?? ""} placeholder="https://youtube.com/..." />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="label">Label</Label>
                  <Input id="label" name="label" defaultValue={f.label ?? ""} placeholder="Final, Semi-final 1..." />
                </div>
                <div className="grid gap-2 sm:col-span-2">
                  <Label htmlFor="potm">Player of the match</Label>
                  <NativeSelect id="potm" name="playerOfMatchId" defaultValue={f.playerOfMatchId ?? ""}>
                    <option value="">-</option>
                    {players.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <SubmitButton size="sm" className="justify-self-start">Save</SubmitButton>
              </ActionForm>
            </CardContent>
          </Card>
        </details>
      )}
    </div>
  );
}
