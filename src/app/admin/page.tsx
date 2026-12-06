import Link from "next/link";
import { Eye, MailWarning, Plus, Shield, Trophy, User } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { SPORTS } from "@/lib/sports/meta";
import { resendVerification } from "@/app/actions/auth";
import { ConfirmButton } from "@/components/confirm-button";
import { StatusBadge } from "@/components/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata = { title: "Dashboard" };

type Row = { id: string; slug: string; name: string; sport: keyof typeof SPORTS; status: string; startAt: Date | null };

export default async function Dashboard() {
  const user = await requireUser();

  const [owned, staffed, playing, following] = await Promise.all([
    prisma.tournament.findMany({ where: { ownerId: user.id }, orderBy: { createdAt: "desc" } }),
    prisma.tournamentStaff.findMany({ where: { userId: user.id }, include: { tournament: true } }),
    // every organizer's record of me -> rosters -> tournaments
    prisma.teamPlayer.findMany({
      where: { player: { userId: user.id }, team: { tournament: { status: { not: "DRAFT" } } } },
      include: { team: { include: { tournament: true } } },
      orderBy: { team: { tournament: { createdAt: "desc" } } },
    }),
    prisma.tournamentFollow.findMany({
      where: { userId: user.id, tournament: { status: { not: "DRAFT" } } },
      include: { tournament: true },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const organizing = [
    ...owned.map((t) => ({ t, role: "Owner" })),
    ...staffed.map((s) => ({ t: s.tournament, role: s.role === "ADMIN" ? "Admin" : "Scorer" })),
  ];

  return (
    <div className="max-w-4xl space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Hi, {user.name.split(" ")[0]}</h1>
          <p className="text-sm text-muted-foreground">Tournaments you run, play in and follow.</p>
        </div>
        <Button nativeButton={false} render={<Link href="/admin/tournaments/new" />}>
          <Plus className="size-4" /> New tournament
        </Button>
      </div>

      {!user.emailVerifiedAt && (
        <Card className="border-chart-4/40 bg-chart-4/5">
          <CardContent className="flex flex-wrap items-center gap-3">
            <MailWarning className="size-5 text-chart-4" />
            <p className="flex-1 text-sm">
              Confirm <span className="font-medium">{user.email}</span> to see tournaments you&apos;ve been added to and to
              send invites to players and staff.
            </p>
            <ConfirmButton variant="outline" size="sm" action={resendVerification}>
              Resend email
            </ConfirmButton>
          </CardContent>
        </Card>
      )}

      <Section title="Organizing" icon={Shield} empty="Create your first tournament - it takes a minute.">
        {organizing.map(({ t, role }) => (
          <TRow key={t.id} t={t} href={`/admin/tournaments/${t.id}`} meta={role} />
        ))}
      </Section>

      <Section title="Playing" icon={User} empty="When an organizer adds you to a team with this email, it shows up here.">
        {playing.map((tp) => (
          <TRow key={tp.teamId} t={tp.team.tournament} href={`/t/${tp.team.tournament.slug}`} meta={tp.team.name} />
        ))}
      </Section>

      {following.length > 0 && (
        <Section title="Following" icon={Eye} empty="">
          {following.map((f) => (
            <TRow key={f.tournamentId} t={f.tournament} href={`/t/${f.tournament.slug}`} />
          ))}
        </Section>
      )}
    </div>
  );
}

function Section({ title, icon: Icon, empty, children }: { title: string; icon: typeof Trophy; empty: string; children: React.ReactNode[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Icon className="size-4 text-primary" /> {title}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {children.length ? (
          <div className="divide-y rounded-lg border">{children}</div>
        ) : (
          <p className="py-6 text-center text-sm text-muted-foreground">{empty}</p>
        )}
      </CardContent>
    </Card>
  );
}

function TRow({ t, href, meta }: { t: Row; href: string; meta?: string }) {
  return (
    <Link href={href} className="flex items-center gap-3 px-3 py-2.5 text-sm transition-colors hover:bg-muted/40">
      <Trophy className="size-4 shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1 truncate font-medium">{t.name}</span>
      <Badge variant="outline" className="hidden sm:inline-flex">{SPORTS[t.sport].short}</Badge>
      {meta && <span className="hidden truncate text-xs text-muted-foreground sm:inline">{meta}</span>}
      <StatusBadge status={t.status} />
    </Link>
  );
}
