import Link from "next/link";
import { CheckCircle2, Circle, Megaphone, Trash2 } from "lucide-react";
import { atLeast, pageAccess } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { deleteAnnouncement, postAnnouncement, setTournamentStatus } from "@/app/actions/tournaments";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { ConfirmButton } from "@/components/confirm-button";
import { StatusBadge } from "@/components/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";

export default async function TournamentOverview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { tournament: t, role } = await pageAccess(id, "SCORER");
  const base = `/admin/tournaments/${id}`;
  const [teams, stages, live, announcements, prizes] = await Promise.all([
    prisma.team.count({ where: { tournamentId: id, status: "APPROVED" } }),
    prisma.stage.findMany({ where: { tournamentId: id }, include: { _count: { select: { fixtures: true, brMatches: true } } } }),
    prisma.fixture.findMany({
      where: { tournamentId: id, status: { in: ["LIVE", "SCHEDULED"] } },
      include: { homeTeam: true, awayTeam: true },
      orderBy: [{ status: "asc" }, { scheduledAt: "asc" }, { round: "asc" }],
      take: 6,
    }),
    prisma.announcement.findMany({ where: { tournamentId: id }, orderBy: { createdAt: "desc" }, take: 10 }),
    prisma.prize.count({ where: { tournamentId: id } }),
  ]);
  const pending = await prisma.team.count({ where: { tournamentId: id, status: "PENDING" } });
  const generated = stages.some((s) => s._count.fixtures + s._count.brMatches > 0);
  const admin = atLeast(role, "ADMIN");

  const steps = [
    { done: teams >= 2, label: `Add teams (${teams} so far${pending ? `, ${pending} waiting for approval` : ""})`, href: `${base}/teams` },
    { done: generated, label: "Generate fixtures", href: `${base}/stages` },
    { done: prizes > 0, label: "Add a prize pool (optional)", href: `${base}/prizes` },
    { done: t.status !== "DRAFT", label: "Publish - the public link works once it's live", href: base },
  ];

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="space-y-6">
        {admin && t.status !== "COMPLETED" && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Getting set up</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2">
              {steps.map((s) => (
                <Link key={s.label} href={s.href} className="flex items-center gap-2 text-sm hover:text-primary">
                  {s.done ? <CheckCircle2 className="size-4 text-chart-3" /> : <Circle className="size-4 text-muted-foreground" />}
                  <span className={s.done ? "text-muted-foreground line-through" : ""}>{s.label}</span>
                </Link>
              ))}
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Live and up next</CardTitle>
          </CardHeader>
          <CardContent>
            {live.length ? (
              <div className="divide-y rounded-lg border">
                {live.map((f) => (
                  <Link key={f.id} href={`${base}/fixtures/${f.id}`} className="flex items-center gap-3 px-3 py-2.5 text-sm hover:bg-muted/40">
                    <span className="min-w-0 flex-1 truncate">
                      {f.homeTeam?.name ?? "TBD"} <span className="text-muted-foreground">vs</span> {f.awayTeam?.name ?? "TBD"}
                    </span>
                    {f.status === "LIVE" && (
                      <span className="tabular-nums">{f.summaryHome ?? f.scoreHome ?? 0} - {f.summaryAway ?? f.scoreAway ?? 0}</span>
                    )}
                    <StatusBadge status={f.status} />
                  </Link>
                ))}
              </div>
            ) : (
              <p className="py-4 text-center text-sm text-muted-foreground">Nothing scheduled right now.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="space-y-6">
        {admin && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Status</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {t.status === "DRAFT" && (
                <ConfirmButton action={setTournamentStatus.bind(null, id, "LIVE")}>Publish</ConfirmButton>
              )}
              {t.status === "LIVE" && (
                <ConfirmButton variant="outline" action={setTournamentStatus.bind(null, id, "COMPLETED")} confirmText="Mark the tournament as finished?">
                  Mark finished
                </ConfirmButton>
              )}
              {t.status !== "DRAFT" && (
                <ConfirmButton variant="ghost" action={setTournamentStatus.bind(null, id, t.status === "COMPLETED" ? "LIVE" : "DRAFT")}>
                  {t.status === "COMPLETED" ? "Reopen" : "Back to draft (hide)"}
                </ConfirmButton>
              )}
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Megaphone className="size-4 text-primary" /> Announcements
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {admin && (
              <ActionForm action={postAnnouncement.bind(null, id)} resetOnSuccess successMessage="Posted" className="grid gap-2">
                <Textarea name="body" rows={2} maxLength={1000} placeholder="Match 3 starts 10 minutes late..." />
                <SubmitButton size="sm" className="justify-self-end">Post</SubmitButton>
              </ActionForm>
            )}
            {announcements.map((a) => (
              <div key={a.id} className="group flex gap-2 text-sm">
                <p className="flex-1 whitespace-pre-wrap">{a.body}</p>
                {admin && (
                  <ConfirmButton variant="ghost" size="icon-sm" action={deleteAnnouncement.bind(null, a.id)} aria-label="Delete">
                    <Trash2 className="size-3.5" />
                  </ConfirmButton>
                )}
              </div>
            ))}
            {!announcements.length && <p className="text-sm text-muted-foreground">Shown at the top of the public page.</p>}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
