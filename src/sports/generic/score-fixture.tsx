import { notFound } from "next/navigation";
import { getFixtureForScoring } from "@/lib/tournament/queries";
import { isKnockout } from "@/lib/tournament/results";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { ConfirmButton } from "@/components/confirm-button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/native-select";
import { reopen, saveGenericScore } from "./actions";

export async function GenericScoreFixture({ fixtureId }: { fixtureId: string }) {
  const f = await getFixtureForScoring(fixtureId);
  if (!f) notFound();
  const home = f.homeTeam?.name ?? "TBD";
  const away = f.awayTeam?.name ?? "TBD";
  const knockout = isKnockout(f);

  if (f.status === "COMPLETED") {
    return (
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">Result is final. Reopen to correct it.</p>
          <ConfirmButton variant="outline" action={reopen.bind(null, fixtureId)} confirmText="Reopen this result?">
            Reopen result
          </ConfirmButton>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent>
        <ActionForm action={saveGenericScore.bind(null, fixtureId)} className="grid gap-5">
          <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-3">
            <div className="grid gap-2">
              <Label htmlFor="scoreHome" className="truncate">{home}</Label>
              <Input id="scoreHome" name="scoreHome" type="number" min={0} inputMode="numeric" defaultValue={f.scoreHome ?? 0} className="h-14 text-center font-heading text-3xl" />
            </div>
            <span className="pb-4 text-muted-foreground">vs</span>
            <div className="grid gap-2">
              <Label htmlFor="scoreAway" className="justify-end truncate">{away}</Label>
              <Input id="scoreAway" name="scoreAway" type="number" min={0} inputMode="numeric" defaultValue={f.scoreAway ?? 0} className="h-14 text-center font-heading text-3xl" />
            </div>
          </div>
          {knockout && (
            <div className="grid gap-2 sm:max-w-xs">
              <Label htmlFor="tieWinner">If level, who goes through?</Label>
              <NativeSelect id="tieWinner" name="tieWinner" defaultValue="">
                <option value="">-</option>
                <option value="HOME">{home}</option>
                <option value="AWAY">{away}</option>
              </NativeSelect>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <SubmitButton name="mode" value="live" variant="outline">Save live score</SubmitButton>
            <SubmitButton name="mode" value="final">Final result</SubmitButton>
          </div>
          <details className="text-sm">
            <summary className="cursor-pointer text-muted-foreground">Walkover / no result</summary>
            <div className="mt-3 flex flex-wrap gap-2">
              <SubmitButton name="mode" value="walkover-home" variant="secondary" size="sm">{home} wins by walkover</SubmitButton>
              <SubmitButton name="mode" value="walkover-away" variant="secondary" size="sm">{away} wins by walkover</SubmitButton>
              {!knockout && <SubmitButton name="mode" value="no-result" variant="secondary" size="sm">No result</SubmitButton>}
            </div>
          </details>
        </ActionForm>
      </CardContent>
    </Card>
  );
}
