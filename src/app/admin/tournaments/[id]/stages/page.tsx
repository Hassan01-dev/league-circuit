import { ListOrdered, Plus, RotateCcw, Shuffle, Sparkles, Trash2, Trophy } from "lucide-react";
import { atLeast, pageAccess } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { STAGE_TYPES, stageTypesFor } from "@/lib/sports/meta";
import { moduleFor } from "@/sports/registry";
import { addStage, advance, deleteStage, generate, reset, saveEntries, swissNext, updateStage } from "@/app/actions/stages";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { ConfirmButton } from "@/components/confirm-button";
import { NativeSelect } from "@/components/native-select";
import { StageView } from "@/components/stage-view";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Stage } from "@/generated/prisma/client";

export const metadata = { title: "Fixtures" };

export default async function StagesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { role } = await pageAccess(id, "SCORER");
  const admin = atLeast(role, "ADMIN");
  const t = await prisma.tournament.findUniqueOrThrow({
    where: { id },
    include: {
      pubg: true,
      codm: true,
      stages: {
        orderBy: { order: "asc" },
        include: { entries: true, _count: { select: { fixtures: true, brMatches: true } } },
      },
      teams: { where: { status: "APPROVED" }, orderBy: { createdAt: "asc" } },
    },
  });
  const settings = (t.pubg ?? t.codm) as Record<string, unknown> | null;
  const mod = moduleFor(t.sport, settings);
  const types = stageTypesFor(t.sport, settings);
  const series = !["CRICKET", "FOOTBALL", "GENERIC"].includes(t.sport);

  return (
    <div className="space-y-8">
      {t.stages.map((stage) => {
        const generated = stage._count.fixtures + stage._count.brMatches > 0;
        const isBr = stage.type === "LEADERBOARD";
        return (
          <section key={stage.id} className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-heading text-lg font-semibold">{stage.name}</h2>
              <Badge variant="outline">{STAGE_TYPES[stage.type].label}</Badge>
              {series && !isBr && stage.bestOf > 1 && <Badge variant="secondary">Bo{stage.bestOf}</Badge>}
              <div className="ml-auto flex flex-wrap gap-2">
                {admin && !generated && stage.order > 1 && (
                  <ConfirmButton size="sm" variant="outline" action={advance.bind(null, stage.id)}>
                    <ListOrdered className="size-4" /> Bring in qualifiers
                  </ConfirmButton>
                )}
                {admin && !generated && (
                  <ConfirmButton size="sm" action={generate.bind(null, stage.id)}>
                    <Sparkles className="size-4" /> Generate {isBr ? "first match" : "fixtures"}
                  </ConfirmButton>
                )}
                {admin && generated && stage.type === "SWISS" && (
                  <ConfirmButton size="sm" variant="outline" action={swissNext.bind(null, stage.id)}>
                    <Shuffle className="size-4" /> Next round
                  </ConfirmButton>
                )}
                {admin && generated && (
                  <ConfirmButton
                    size="sm"
                    variant="ghost"
                    confirmText="Delete every fixture and result in this stage?"
                    action={reset.bind(null, stage.id)}
                  >
                    <RotateCcw className="size-4" /> Reset
                  </ConfirmButton>
                )}
              </div>
            </div>

            {admin && <EntriesEditor stage={stage} teams={t.teams} generated={generated} />}

            {generated ? (
              isBr && mod.StageAdmin ? (
                <mod.StageAdmin stageId={stage.id} />
              ) : (
                <StageView stageId={stage.id} linkBase={`/admin/tournaments/${id}/fixtures`} />
              )
            ) : (
              <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
                {stage.order === 1
                  ? `All approved teams (${t.teams.length}) are entered automatically. Generate when you're ready.`
                  : "Bring in the qualifiers from the previous stage, or tick teams above, then generate."}
              </p>
            )}

            {admin && (
              <details className="text-sm">
                <summary className="cursor-pointer text-muted-foreground">Stage settings</summary>
                <Card className="mt-3">
                  <CardContent>
                    <ActionForm action={updateStage.bind(null, stage.id)} className="grid gap-4 sm:grid-cols-3">
                      <StageFields stage={stage} series={series} />
                      <div className="flex gap-2 sm:col-span-3">
                        <SubmitButton size="sm">Save</SubmitButton>
                        <ConfirmButton
                          type="button"
                          size="sm"
                          variant="ghost"
                          confirmText={`Delete "${stage.name}" and all its fixtures?`}
                          action={deleteStage.bind(null, stage.id)}
                        >
                          <Trash2 className="size-4" /> Delete stage
                        </ConfirmButton>
                      </div>
                    </ActionForm>
                  </CardContent>
                </Card>
              </details>
            )}
          </section>
        );
      })}

      {admin && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Trophy className="size-4 text-primary" /> Add a stage
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ActionForm action={addStage.bind(null, id)} resetOnSuccess successMessage="Stage added" className="grid gap-4 sm:grid-cols-3">
              <div className="grid gap-2">
                <Label htmlFor="new-type">Format</Label>
                <NativeSelect id="new-type" name="type" defaultValue={types.includes("SINGLE_ELIM") ? "SINGLE_ELIM" : types[0]}>
                  {types.map((ty) => (
                    <option key={ty} value={ty}>
                      {STAGE_TYPES[ty].label}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <StageFields series={series} />
              <SubmitButton className="justify-self-start sm:col-span-3">
                <Plus className="size-4" /> Add stage
              </SubmitButton>
            </ActionForm>
            <p className="mt-3 text-xs text-muted-foreground">
              Typical: Groups → Knockout. The new stage takes the top teams from the one before it (&quot;Bring in qualifiers&quot;).
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function StageFields({ stage, series }: { stage?: Stage; series: boolean }) {
  return (
    <>
      <div className="grid gap-2">
        <Label>Name</Label>
        <Input name="name" defaultValue={stage?.name} placeholder="Playoffs" />
      </div>
      {series && stage?.type !== "LEADERBOARD" && (
        <>
          <div className="grid gap-2">
            <Label>Best of</Label>
            <Input name="bestOf" type="number" min={1} defaultValue={stage?.bestOf ?? 1} />
          </div>
          <div className="grid gap-2">
            <Label>Final best of</Label>
            <Input name="finalBestOf" type="number" min={1} defaultValue={stage?.finalBestOf ?? ""} placeholder="same" />
          </div>
        </>
      )}
      <div className="grid gap-2">
        <Label>Groups</Label>
        <Input name="groupCount" type="number" min={1} defaultValue={stage?.groupCount ?? ""} placeholder="groups only" />
      </div>
      <div className="grid gap-2">
        <Label>Teams that advance</Label>
        <Input name="advancePerGroup" type="number" min={1} defaultValue={stage?.advancePerGroup ?? ""} placeholder="per group / table" />
      </div>
      <div className="grid gap-2">
        <Label>Swiss rounds</Label>
        <Input name="swissRounds" type="number" min={1} defaultValue={stage?.swissRounds ?? ""} placeholder="auto" />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="homeAway" defaultChecked={(stage?.legs ?? 1) > 1} /> Home &amp; away
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="thirdPlace" defaultChecked={stage?.thirdPlace} /> Third-place match
      </label>
    </>
  );
}

function EntriesEditor({
  stage,
  teams,
  generated,
}: {
  stage: Stage & { entries: { teamId: string; seed: number | null; group: string | null; pointsAdjust: number }[] };
  teams: { id: string; name: string }[];
  generated: boolean;
}) {
  const byTeam = new Map(stage.entries.map((e) => [e.teamId, e]));
  const auto = stage.order === 1 && stage.entries.length === 0;
  if (!teams.length) return null;
  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-muted-foreground">
        Teams, seeds{stage.type === "GROUPS" ? ", groups" : ""} &amp; point adjustments ({stage.entries.length || (auto ? teams.length : 0)})
      </summary>
      <ActionForm action={saveEntries.bind(null, stage.id)} className="mt-3 space-y-3">
        <div className="divide-y rounded-lg border">
          {teams.map((tm, i) => {
            const e = byTeam.get(tm.id);
            return (
              <div key={tm.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
                <label className="flex min-w-40 flex-1 items-center gap-2">
                  <input type="checkbox" name={`in_${tm.id}`} defaultChecked={!!e || auto} disabled={generated} />
                  {generated && e && <input type="hidden" name={`in_${tm.id}`} value="on" />}
                  {tm.name}
                </label>
                <Input name={`seed_${tm.id}`} type="number" min={1} defaultValue={e?.seed ?? (auto ? i + 1 : "")} placeholder="seed" aria-label="Seed" className="w-20" disabled={generated} />
                {stage.type === "GROUPS" && (
                  <Input name={`group_${tm.id}`} defaultValue={e?.group ?? ""} placeholder="grp" aria-label="Group" className="w-16" disabled={generated} />
                )}
                <Input name={`adj_${tm.id}`} type="number" defaultValue={e?.pointsAdjust ?? 0} aria-label="Point adjustment" title="Bonus / deduction" className="w-20" />
              </div>
            );
          })}
        </div>
        <p className="text-xs text-muted-foreground">
          Seed 1 is the strongest. Leave groups empty to auto-split by seed. The last box adds or deducts points.
          {generated && " Teams and seeds are locked once fixtures exist."}
        </p>
        <SubmitButton size="sm">Save</SubmitButton>
      </ActionForm>
    </details>
  );
}
