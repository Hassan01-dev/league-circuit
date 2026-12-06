import { Gift, Plus, Trash2, Trophy } from "lucide-react";
import { pageAccess } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { formatMoney } from "@/lib/money";
import { addPrize, deletePrize, splitPool, updatePrize } from "@/app/actions/prizes";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { ConfirmButton } from "@/components/confirm-button";
import { NativeSelect } from "@/components/native-select";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const metadata = { title: "Prizes" };

export default async function PrizesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { tournament: t } = await pageAccess(id, "ADMIN");
  const [prizes, teams] = await Promise.all([
    prisma.prize.findMany({ where: { tournamentId: id }, orderBy: [{ place: { sort: "asc", nulls: "last" } }, { label: "asc" }] }),
    prisma.team.findMany({
      where: { tournamentId: id, status: "APPROVED" },
      include: { roster: { include: { player: true } } },
      orderBy: { name: "asc" },
    }),
  ]);
  const total = prizes.reduce((s, p) => s + Number(p.amount ?? 0), 0);
  const players = teams.flatMap((tm) => tm.roster.map((r) => ({ ...r.player, team: tm.name })));

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-base">
            <Trophy className="size-4 text-primary" /> Prize pool
          </CardTitle>
          <span className="font-heading text-2xl font-bold text-primary">{formatMoney(total, t.currency)}</span>
        </CardHeader>
        <CardContent className="space-y-4">
          {!t.currency && (
            <p className="text-xs text-muted-foreground">Set the currency (e.g. PKR) under Settings to show amounts properly.</p>
          )}
          <ActionForm action={splitPool.bind(null, id)} successMessage="Prizes created" className="flex flex-wrap items-end gap-3">
            <div className="grid w-40 gap-2">
              <Label htmlFor="pool">Total pool</Label>
              <Input id="pool" name="pool" type="number" min={1} step="any" placeholder="50000" />
            </div>
            <div className="grid min-w-48 flex-1 gap-2">
              <Label htmlFor="split">Split by place (%)</Label>
              <Input id="split" name="split" defaultValue="50, 30, 20" />
            </div>
            <SubmitButton variant="outline">Split</SubmitButton>
          </ActionForm>
          <p className="text-xs text-muted-foreground">Splitting replaces the placed prizes; awards like MVP stay.</p>
        </CardContent>
      </Card>

      {prizes.map((p) => (
        <Card key={p.id}>
          <CardContent>
            <ActionForm action={updatePrize.bind(null, p.id)} className="grid items-end gap-3 sm:grid-cols-6">
              <div className="grid gap-2">
                <Label>Place</Label>
                <Input name="place" type="number" min={1} defaultValue={p.place ?? ""} placeholder="award" />
              </div>
              <div className="grid gap-2 sm:col-span-2">
                <Label>Label</Label>
                <Input name="label" defaultValue={p.label} />
              </div>
              <div className="grid gap-2">
                <Label>Amount</Label>
                <Input name="amount" type="number" min={0} step="any" defaultValue={p.amount?.toString() ?? ""} />
              </div>
              <div className="grid gap-2 sm:col-span-2">
                <Label>Reward (non-cash)</Label>
                <Input name="reward" defaultValue={p.reward ?? ""} placeholder="Gaming headset" />
              </div>
              <div className="grid gap-2 sm:col-span-2">
                <Label>Winning team</Label>
                <NativeSelect name="teamId" defaultValue={p.teamId ?? ""}>
                  <option value="">-</option>
                  {teams.map((tm) => (
                    <option key={tm.id} value={tm.id}>{tm.name}</option>
                  ))}
                </NativeSelect>
              </div>
              <div className="grid gap-2 sm:col-span-2">
                <Label>Winning player</Label>
                <NativeSelect name="playerId" defaultValue={p.playerId ?? ""}>
                  <option value="">-</option>
                  {players.map((pl) => (
                    <option key={pl.id} value={pl.id}>{pl.name} ({pl.team})</option>
                  ))}
                </NativeSelect>
              </div>
              <label className="flex h-8 items-center gap-2 text-sm">
                <input type="checkbox" name="paid" defaultChecked={!!p.paidAt} /> Paid out
              </label>
              <div className="flex gap-2">
                <SubmitButton size="sm">Save</SubmitButton>
                <ConfirmButton type="button" size="icon-sm" variant="ghost" aria-label="Delete prize" action={deletePrize.bind(null, p.id)}>
                  <Trash2 className="size-4" />
                </ConfirmButton>
              </div>
            </ActionForm>
            {p.paidAt && <Badge variant="secondary" className="mt-3">Paid {p.paidAt.toLocaleDateString("en")}</Badge>}
          </CardContent>
        </Card>
      ))}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Gift className="size-4 text-primary" /> Add a prize or award
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ActionForm action={addPrize.bind(null, id)} resetOnSuccess successMessage="Prize added" className="grid items-end gap-3 sm:grid-cols-6">
            <Input name="place" type="number" min={1} placeholder="Place" aria-label="Place" />
            <Input name="label" placeholder="MVP / Most kills" aria-label="Label" className="sm:col-span-2" required />
            <Input name="amount" type="number" min={0} step="any" placeholder="Amount" aria-label="Amount" />
            <Input name="reward" placeholder="or item" aria-label="Reward" />
            <SubmitButton variant="secondary">
              <Plus className="size-4" /> Add
            </SubmitButton>
          </ActionForm>
        </CardContent>
      </Card>
    </div>
  );
}
