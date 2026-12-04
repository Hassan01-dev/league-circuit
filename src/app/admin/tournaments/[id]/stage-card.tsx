import { Hammer, ListPlus, Play, Trash2 } from "lucide-react";
import {
  addLobby,
  buildKnockoutFromGroups,
  clearStageMatches,
  generateStageMatches,
  nextSwissRound,
} from "@/app/actions/stages";
import { ConfirmButton } from "@/components/confirm-button";
import { StageView, type StageViewData, type TeamLookup } from "@/components/stage-view";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { getServerTranslation } from "@/lib/i18n";

export type StageData = StageViewData;

const formatMap: Record<string, string> = {
  SINGLE_ELIMINATION: "landing.fmt1Name",
  DOUBLE_ELIMINATION: "landing.fmt2Name",
  ROUND_ROBIN: "landing.fmt3Name",
  SWISS: "landing.fmt4Name",
  GROUPS_KNOCKOUT: "landing.fmt5Name",
  LEADERBOARD: "landing.fmt6Name",
};

export async function StageCard({
  stage,
  tournamentId,
  allStages,
  teamLookup,
  pointsConfig,
  registeredTeamCount,
  maxTeams,
}: {
  stage: StageData;
  tournamentId: string;
  allStages: { id: string; type: string; order: number }[];
  teamLookup: TeamLookup;
  pointsConfig: unknown;
  registeredTeamCount: number;
  maxTeams: number | null;
}) {
  const isElim = stage.type === "SINGLE_ELIMINATION" || stage.type === "DOUBLE_ELIMINATION";
  const hasMatches = stage.matches.length > 0;
  const groupStage = allStages.find((s) => s.type === "GROUP" && s.order < stage.order);
  const { t } = await getServerTranslation();
  const teamsMissing = maxTeams != null && registeredTeamCount < maxTeams;
  const teamsRequiredMsg = teamsMissing
    ? t("stages.teamsRequired", { registered: registeredTeamCount, required: maxTeams })
    : null;

  const formatKey = formatMap[stage.type];
  const localizedFormat = formatKey ? t(formatKey) : stage.type.replace(/_/g, " ").toLowerCase();

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2">
            {stage.name}
            <Badge variant="outline">{localizedFormat}</Badge>
          </CardTitle>
          <div className="flex flex-wrap gap-2">
            {!hasMatches && (
              <Tooltip>
                <TooltipTrigger delay={150} render={<span className="inline-flex" tabIndex={0} />}>
                  <ConfirmButton size="sm" disabled={teamsMissing} action={generateStageMatches.bind(null, stage.id)}>
                    <Play className="size-3.5" /> {t("stages.generateMatches")}
                  </ConfirmButton>
                </TooltipTrigger>
                {teamsRequiredMsg && <TooltipContent>{teamsRequiredMsg}</TooltipContent>}
              </Tooltip>
            )}
            {!hasMatches && isElim && groupStage && (
              <Tooltip>
                <TooltipTrigger delay={150} render={<span className="inline-flex" tabIndex={0} />}>
                  <ConfirmButton
                    size="sm"
                    variant="outline"
                    disabled={teamsMissing}
                    action={buildKnockoutFromGroups.bind(null, groupStage.id, stage.id)}
                  >
                    <Hammer className="size-3.5" /> {t("stages.buildFromGroups")}
                  </ConfirmButton>
                </TooltipTrigger>
                {teamsRequiredMsg && <TooltipContent>{teamsRequiredMsg}</TooltipContent>}
              </Tooltip>
            )}
            {hasMatches && stage.type === "SWISS" && (
              <ConfirmButton size="sm" variant="outline" action={nextSwissRound.bind(null, stage.id)}>
                <ListPlus className="size-3.5" /> {t("stages.nextRound")}
              </ConfirmButton>
            )}
            {hasMatches && stage.type === "LEADERBOARD" && (
              <ConfirmButton size="sm" variant="outline" action={addLobby.bind(null, stage.id)}>
                <ListPlus className="size-3.5" /> {t("stages.addLobby")}
              </ConfirmButton>
            )}
            {hasMatches && (
              <ConfirmButton
                size="sm"
                variant="ghost"
                confirmText={t("stages.clearConfirm")}
                action={clearStageMatches.bind(null, stage.id)}
              >
                <Trash2 className="size-3.5 text-destructive" />
              </ConfirmButton>
            )}
          </div>
        </div>
        {!hasMatches && teamsRequiredMsg && <p className="text-xs text-muted-foreground">{teamsRequiredMsg}</p>}
      </CardHeader>
      <CardContent>
        <StageView
          stage={stage}
          teamLookup={teamLookup}
          pointsConfig={pointsConfig}
          linkBase={`/admin/tournaments/${tournamentId}/matches`}
        />
      </CardContent>
    </Card>
  );
}
