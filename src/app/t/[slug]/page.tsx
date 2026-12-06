import Link from "next/link";
import { Award, Megaphone, ScrollText, Trophy } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { formatMoney } from "@/lib/money";
import { STAGE_TYPES } from "@/lib/sports/meta";
import { settingsOf } from "@/lib/tournament/queries";
import { moduleFor } from "@/sports/registry";
import { EntityAvatar } from "@/components/entity-avatar";
import { FixtureRow, StageView } from "@/components/stage-view";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { publicTournament } from "./data";

const TABS = [
  { key: "", label: "Overview" },
  { key: "standings", label: "Standings" },
  { key: "stats", label: "Stats" },
  { key: "teams", label: "Teams" },
] as const;

export default async function PublicTournamentPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { slug } = await params;
  const { tab = "" } = await searchParams;
  const t = await publicTournament(slug);
  const mod = moduleFor(t.sport, settingsOf(t) as never);

  return (
    <>
      <nav className="-mx-1 flex gap-1 overflow-x-auto border-b px-1">
        {TABS.map((x) => (
          <Link
            key={x.key}
            href={x.key ? `/t/${slug}?tab=${x.key}` : `/t/${slug}`}
            scroll={false}
            className={cn(
              "shrink-0 border-b-2 px-3 py-2 text-sm",
              tab === x.key ? "border-primary font-medium" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {x.label}
          </Link>
        ))}
      </nav>
      {tab === "standings" ? (
        <Standings tournamentId={t.id} slug={slug} StagePublic={mod.StagePublic} />
      ) : tab === "stats" ? (
        mod.Stats ? <mod.Stats tournamentId={t.id} /> : <p className="text-sm text-muted-foreground">Stats appear once results are in.</p>
      ) : tab === "teams" ? (
        <Teams tournamentId={t.id} />
      ) : (
        <Overview tournamentId={t.id} slug={slug} currency={t.currency} rules={t.rules} description={t.description} />
      )}
    </>
  );
}

async function Standings({
  tournamentId,
  slug,
  StagePublic,
}: {
  tournamentId: string;
  slug: string;
  StagePublic?: (p: { stageId: string; slug: string }) => Promise<React.ReactNode>;
}) {
  const stages = await prisma.stage.findMany({ where: { tournamentId }, orderBy: { order: "asc" } });
  if (!stages.length) return <p className="text-sm text-muted-foreground">No fixtures yet.</p>;
  return (
    <div className="space-y-10">
      {stages.map((s) => (
        <section key={s.id} className="space-y-4">
          <h2 className="flex items-center gap-2 font-heading text-lg font-semibold">
            {s.name} <Badge variant="outline">{STAGE_TYPES[s.type].label}</Badge>
          </h2>
          {s.type === "LEADERBOARD" && StagePublic ? (
            <StagePublic stageId={s.id} slug={slug} />
          ) : (
            <StageView stageId={s.id} linkBase={`/t/${slug}/fixtures`} />
          )}
        </section>
      ))}
    </div>
  );
}

async function Overview({
  tournamentId,
  slug,
  currency,
  rules,
  description,
}: {
  tournamentId: string;
  slug: string;
  currency: string | null;
  rules: string | null;
  description: string | null;
}) {
  const include = { homeTeam: true, awayTeam: true };
  const [announcements, live, upcoming, recent, prizes] = await Promise.all([
    prisma.announcement.findMany({ where: { tournamentId }, orderBy: { createdAt: "desc" }, take: 5 }),
    prisma.fixture.findMany({ where: { tournamentId, status: "LIVE" }, include }),
    prisma.fixture.findMany({
      where: { tournamentId, status: "SCHEDULED", homeTeamId: { not: null }, awayTeamId: { not: null } },
      include,
      orderBy: [{ scheduledAt: { sort: "asc", nulls: "last" } }, { round: "asc" }, { position: "asc" }],
      take: 5,
    }),
    prisma.fixture.findMany({
      where: { tournamentId, status: "COMPLETED", NOT: { resultNote: "Bye" } },
      include,
      orderBy: { completedAt: "desc" },
      take: 5,
    }),
    prisma.prize.findMany({
      where: { tournamentId },
      include: { team: true, player: true },
      orderBy: [{ place: { sort: "asc", nulls: "last" } }, { label: "asc" }],
    }),
  ]);
  const link = `/t/${slug}/fixtures`;

  const list = (title: string, items: typeof live) =>
    items.length > 0 && (
      <section className="space-y-2">
        <h2 className="text-sm font-medium text-muted-foreground">{title}</h2>
        <div className="divide-y rounded-xl border bg-card">
          {items.map((f) => (
            <FixtureRow key={f.id} f={f} href={`${link}/${f.id}`} />
          ))}
        </div>
      </section>
    );

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
      <div className="space-y-6">
        {announcements.length > 0 && (
          <Card className="border-primary/30">
            <CardContent className="space-y-3">
              {announcements.map((a) => (
                <p key={a.id} className="flex gap-2 text-sm">
                  <Megaphone className="mt-0.5 size-4 shrink-0 text-primary" />
                  <span className="whitespace-pre-wrap">{a.body}</span>
                  <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                    {a.createdAt.toLocaleString("en", { dateStyle: "short", timeStyle: "short" })}
                  </span>
                </p>
              ))}
            </CardContent>
          </Card>
        )}
        {list("Live now", live)}
        {list("Up next", upcoming)}
        {list("Latest results", recent)}
        {!live.length && !upcoming.length && !recent.length && (
          <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
            Fixtures will show up here. Check the <Link href={`/t/${slug}?tab=standings`} className="text-primary">standings</Link>.
          </p>
        )}
        {description && <p className="whitespace-pre-wrap text-sm text-muted-foreground">{description}</p>}
      </div>

      <div className="space-y-6">
        {prizes.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Trophy className="size-4 text-primary" /> Prizes
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {prizes.map((p) => (
                <div key={p.id} className="flex items-center gap-2 text-sm">
                  {p.place ? (
                    <span className="w-6 font-heading font-bold text-primary">{p.place}</span>
                  ) : (
                    <Award className="size-4 text-primary" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{p.label}</span>
                    {(p.team || p.player) && (
                      <span className="block truncate text-xs text-chart-3">{p.player?.name ?? p.team?.name}</span>
                    )}
                  </span>
                  <span className="text-right tabular-nums">
                    {p.amount != null && formatMoney(Number(p.amount), currency)}
                    {p.reward && <span className="block text-xs text-muted-foreground">{p.reward}</span>}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>
        )}
        {rules && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ScrollText className="size-4 text-primary" /> Rules
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="whitespace-pre-wrap text-sm text-muted-foreground">{rules}</p>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

// rosters for spectators: names only - emails and contacts never leave the admin
async function Teams({ tournamentId }: { tournamentId: string }) {
  const teams = await prisma.team.findMany({
    where: { tournamentId, status: "APPROVED" },
    select: {
      id: true,
      name: true,
      tag: true,
      logoUrl: true,
      roster: { select: { role: true, number: true, player: { select: { id: true, name: true, nickname: true } } } },
    },
    orderBy: { name: "asc" },
  });
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {teams.map((tm) => (
        <Card key={tm.id}>
          <CardHeader className="flex flex-row items-center gap-3">
            <EntityAvatar src={tm.logoUrl} name={tm.name} />
            <CardTitle className="text-base">{tm.name}</CardTitle>
            {tm.tag && <span className="font-mono text-xs text-muted-foreground">{tm.tag}</span>}
          </CardHeader>
          <CardContent>
            <ul className="space-y-1 text-sm">
              {tm.roster.map((r) => (
                <li key={r.player.id} className="flex items-center gap-2">
                  {r.number != null && <span className="w-5 text-right font-mono text-xs text-muted-foreground">{r.number}</span>}
                  {r.player.name}
                  {r.player.nickname && <span className="text-muted-foreground">“{r.player.nickname}”</span>}
                  {r.role === "CAPTAIN" && <Badge variant="outline" className="text-[10px]">C</Badge>}
                </li>
              ))}
              {!tm.roster.length && <li className="text-muted-foreground">No roster yet</li>}
            </ul>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
