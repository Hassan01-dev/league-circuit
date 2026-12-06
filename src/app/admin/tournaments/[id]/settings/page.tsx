import { pageAccess, atLeast } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { defaultSettings, SPORTS } from "@/lib/sports/meta";
import { deleteTournament, updateSportSettings, updateTournament } from "@/app/actions/tournaments";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { ConfirmButton } from "@/components/confirm-button";
import { ImageUpload } from "@/components/image-upload";
import { SettingsFields } from "@/components/settings-fields";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

export const metadata = { title: "Settings" };

const local = (d: Date | null) => (d ? new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "");

export default async function SettingsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { role } = await pageAccess(id, "ADMIN");
  const t = await prisma.tournament.findUniqueOrThrow({
    where: { id },
    include: { pubg: true, codm: true, cs: true, dota: true, cricket: true, football: true },
  });
  const meta = SPORTS[t.sport];
  const current = (t.pubg ?? t.codm ?? t.cs ?? t.dota ?? t.cricket ?? t.football ?? defaultSettings(t.sport)) as Record<string, unknown>;
  const twoSided = !(meta.settingsModel && (current.mode === "BATTLE_ROYALE"));

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Details</CardTitle>
        </CardHeader>
        <CardContent>
          <ActionForm action={updateTournament.bind(null, id)} className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2 sm:col-span-2">
              <Label htmlFor="name">Name</Label>
              <Input id="name" name="name" defaultValue={t.name} required />
            </div>
            <div className="grid gap-2 sm:col-span-2">
              <Label htmlFor="description">Description</Label>
              <Textarea id="description" name="description" rows={2} defaultValue={t.description ?? ""} />
            </div>
            <div className="grid gap-2 sm:col-span-2">
              <Label htmlFor="rules">House rules</Label>
              <Textarea id="rules" name="rules" rows={4} defaultValue={t.rules ?? ""} placeholder="Shown on the public page" />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="startAt">Starts</Label>
              <Input id="startAt" name="startAt" type="datetime-local" defaultValue={local(t.startAt)} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="endAt">Ends</Label>
              <Input id="endAt" name="endAt" type="datetime-local" defaultValue={local(t.endAt)} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="location">{meta.physical ? "Venue" : "Server / region"}</Label>
              <Input id="location" name="location" defaultValue={t.location ?? ""} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="grid gap-2">
                <Label htmlFor="currency">Currency</Label>
                <Input id="currency" name="currency" maxLength={3} defaultValue={t.currency ?? ""} placeholder="PKR" />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="entryFee">Entry fee</Label>
                <Input id="entryFee" name="entryFee" type="number" min={0} step="any" defaultValue={t.entryFee?.toString() ?? ""} />
              </div>
            </div>
            {twoSided && (
              <div className="grid grid-cols-4 gap-2 sm:col-span-2">
                {(
                  [
                    ["pointsWin", "Win", t.pointsWin],
                    ["pointsDraw", "Draw", t.pointsDraw],
                    ["pointsLoss", "Loss", t.pointsLoss],
                    ["pointsNoResult", "No result", t.pointsNoResult],
                  ] as const
                ).map(([k, l, v]) => (
                  <div key={k} className="grid gap-2">
                    <Label htmlFor={k}>{l} pts</Label>
                    <Input id={k} name={k} type="number" defaultValue={v} />
                  </div>
                ))}
              </div>
            )}
            <label className="flex items-center justify-between gap-3 rounded-lg border p-3 sm:col-span-2">
              <span className="text-sm">
                Open registration
                <span className="block text-xs text-muted-foreground">Teams can sign up from the public page; you approve them.</span>
              </span>
              <Switch name="registrationOpen" defaultChecked={t.registrationOpen} />
            </label>
            <ImageUpload name="bannerUrl" label="Banner" defaultValue={t.bannerUrl} />
            <SubmitButton className="justify-self-start self-end">Save details</SubmitButton>
          </ActionForm>
        </CardContent>
      </Card>

      {meta.fields.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{meta.short} rules</CardTitle>
          </CardHeader>
          <CardContent>
            <ActionForm action={updateSportSettings.bind(null, id)} className="grid gap-4">
              <SettingsFields fields={meta.fields} values={current} />
              <SubmitButton className="justify-self-start">Save rules</SubmitButton>
            </ActionForm>
          </CardContent>
        </Card>
      )}

      {atLeast(role, "OWNER") && (
        <Card className="border-destructive/40">
          <CardHeader>
            <CardTitle className="text-base text-destructive">Delete tournament</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">Removes teams, fixtures, scores and prizes. This can&apos;t be undone.</p>
            <ConfirmButton variant="destructive" confirmText={`Delete "${t.name}" for good?`} action={deleteTournament.bind(null, id)}>
              Delete
            </ConfirmButton>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
