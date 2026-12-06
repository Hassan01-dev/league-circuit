import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getFootballFixture } from "./data";
import { Lineups, ScorersSummary, Timeline } from "./view";

export async function FootballScorecard({ fixtureId }: { fixtureId: string }) {
  const data = await getFootballFixture(fixtureId);
  if (!data) notFound();
  const { f, events, match } = data;
  const pens = match?.pensHome != null && match.pensAway != null;

  return (
    <div className="grid gap-4">
      {(events.length > 0 || pens || match?.extraTime) && (
        <Card>
          <CardContent className="grid gap-3">
            <ScorersSummary events={events} />
            {(pens || match?.extraTime) && (
              <div className="flex flex-wrap justify-center gap-2">
                {match?.extraTime && <Badge variant="outline">After extra time</Badge>}
                {pens && (
                  <Badge variant="secondary" className="tabular-nums">
                    Penalties {match.pensHome}-{match.pensAway}
                  </Badge>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}
      <Card>
        <CardHeader>
          <CardTitle>Match events</CardTitle>
        </CardHeader>
        <CardContent>
          <Timeline events={events} />
        </CardContent>
      </Card>
      <Lineups f={f} events={events} />
    </div>
  );
}
