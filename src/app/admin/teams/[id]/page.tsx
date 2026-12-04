import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, X } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { addMember, removeMember } from "@/app/actions/teams";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { ConfirmButton } from "@/components/confirm-button";
import { EntityAvatar } from "@/components/entity-avatar";
import { NativeSelect } from "@/components/native-select";
import { PlayerPicker } from "@/components/player-picker";
import { StatusBadge } from "@/components/status-badge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getServerTranslation } from "@/lib/i18n";
import { getTeamFull, getAvailablePlayersForTeam, getTeamName } from "@/lib/dal/teams";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const name = await getTeamName(id);
  if (!name) return {};
  return { title: name };
}

export default async function TeamDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin();
  const { id } = await params;
  const team = await getTeamFull(id, admin.id);
  if (!team) notFound();

  const availablePlayers = (await getAvailablePlayersForTeam(id, admin.id)) ?? [];
  const { t } = await getServerTranslation();

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link href="/admin/teams" className="text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-5" />
        </Link>
        <EntityAvatar src={team.logoUrl} name={team.name} className="size-10" />
        <div>
          <h1 className="text-2xl font-semibold">
            {team.name}
            {team.tag && <span className="ml-2 text-sm text-muted-foreground">[{team.tag}]</span>}
          </h1>
          {team.country && <p className="text-sm text-muted-foreground">{team.country}</p>}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="overflow-visible">
          <CardHeader>
            <CardTitle>{t("teams.roster")}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3">
            {team.members.map((m) => (
              <div key={m.id} className="flex items-center justify-between rounded-md border px-3 py-2 text-sm">
                <div className="flex items-center gap-2">
                  <EntityAvatar src={m.player.avatarUrl} name={m.player.name} className="size-6" />
                  <span className="font-medium">{m.player.nickname ?? m.player.name}</span>
                  {m.role !== "PLAYER" && (
                    <Badge variant="outline">
                      {m.role === "CAPTAIN"
                        ? t("teams.roleCaptain")
                        : m.role === "SUBSTITUTE"
                          ? t("teams.roleSub")
                          : m.role === "COACH"
                            ? t("teams.roleCoach")
                            : (m.role as string).toLowerCase()}
                    </Badge>
                  )}
                </div>
                <ConfirmButton variant="ghost" size="icon-xs" action={removeMember.bind(null, m.id, team.id)}>
                  <X className="size-3.5" />
                </ConfirmButton>
              </div>
            ))}
            {team.members.length === 0 && <p className="text-sm text-muted-foreground">{t("teams.emptyTeams")}</p>}
            <ActionForm
              action={addMember.bind(null, team.id)}
              className="flex items-end gap-2"
              successMessage={t("teams.addMemberSuccess")}
            >
              <div className="grid flex-1 gap-1">
                <PlayerPicker players={availablePlayers} />
              </div>
              <NativeSelect name="role" defaultValue="PLAYER" className="w-32">
                <option value="PLAYER">{t("teams.rolePlayer")}</option>
                <option value="CAPTAIN">{t("teams.roleCaptain")}</option>
                <option value="SUBSTITUTE">{t("teams.roleSub")}</option>
                <option value="COACH">{t("teams.roleCoach")}</option>
              </NativeSelect>
              <SubmitButton size="sm" variant="outline">
                {t("teams.addMemberButton")}
              </SubmitButton>
            </ActionForm>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("common.tournaments")}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2">
            {team.registrations.length === 0 && (
              <p className="text-sm text-muted-foreground">{t("teams.notRegistered")}</p>
            )}
            {team.registrations.map((r) => (
              <Link
                key={r.id}
                href={`/admin/tournaments/${r.tournamentId}`}
                className="flex items-center justify-between rounded-md border px-3 py-2 text-sm transition-colors hover:border-primary"
              >
                <div>
                  <p className="font-medium">{r.tournament.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {r.tournament.game.name}
                    {r.finalRank ? ` · ${t("teams.finishedRank", { rank: r.finalRank })}` : ""}
                  </p>
                </div>
                <StatusBadge status={r.tournament.status} />
              </Link>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
