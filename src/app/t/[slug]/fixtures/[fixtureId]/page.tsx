import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getFixtureForScoring, settingsOf } from "@/lib/tournament/queries";
import { moduleFor } from "@/sports/registry";
import { FixtureHeader } from "@/components/fixture-header";
import { Button } from "@/components/ui/button";
import { publicTournament } from "../../data";

export default async function PublicFixturePage({ params }: { params: Promise<{ slug: string; fixtureId: string }> }) {
  const { slug, fixtureId } = await params;
  const t = await publicTournament(slug);
  const f = await getFixtureForScoring(fixtureId);
  if (!f || f.tournamentId !== t.id) notFound();
  const mod = moduleFor(t.sport, settingsOf(t) as never);

  return (
    <div className="space-y-6">
      <Button variant="ghost" size="sm" nativeButton={false} render={<Link href={`/t/${slug}?tab=standings`} />}>
        <ArrowLeft className="size-4" /> Standings
      </Button>
      <FixtureHeader fixture={f} />
      {mod.Scorecard && f.status !== "SCHEDULED" && f.status !== "PENDING" && <mod.Scorecard fixtureId={f.id} />}
    </div>
  );
}
