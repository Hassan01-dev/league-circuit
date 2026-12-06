import Image from "next/image";
import Link from "next/link";
import { CalendarDays, MapPin, Settings2, Trophy } from "lucide-react";
import { getAccess } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { formatMoney } from "@/lib/money";
import { SPORTS } from "@/lib/sports/meta";
import { tournamentSocketKey } from "@/lib/socket-crypto";
import { LiveRefresh } from "@/components/live-refresh";
import { Logo } from "@/components/logo";
import { ShareButton } from "@/components/share-button";
import { StatusBadge } from "@/components/status-badge";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FollowButton } from "./follow-button";
import { publicTournament } from "./data";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const t = await publicTournament(slug);
  const title = `${t.name} - ${SPORTS[t.sport].label}`;
  const description = t.description?.slice(0, 160) ?? `Live scores, standings and stats for ${t.name}.`;
  return {
    title,
    description,
    robots: { index: false }, // share-only
    openGraph: { title, description, images: t.bannerUrl ? [t.bannerUrl] : ["/og-image.jpg"] },
  };
}

export default async function PublicLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const t = await publicTournament(slug);
  const [pool, staff] = await Promise.all([
    prisma.prize.aggregate({ where: { tournamentId: t.id }, _sum: { amount: true } }),
    getAccess(t.id),
  ]);
  const total = Number(pool._sum.amount ?? 0);

  return (
    <div className="flex-1">
      <LiveRefresh slug={slug} cipherKey={tournamentSocketKey(slug)} />
      <header className="border-b bg-card">
        {t.bannerUrl && (
          <div className="relative h-36 w-full sm:h-52">
            <Image src={t.bannerUrl} alt="" fill className="object-cover" priority />
            <div className="absolute inset-0 bg-gradient-to-t from-card to-transparent" />
          </div>
        )}
        <div className="mx-auto flex max-w-5xl flex-wrap items-end justify-between gap-3 px-4 py-5 sm:px-6">
          <div className="min-w-0">
            <h1 className="flex flex-wrap items-center gap-2 text-2xl font-semibold">
              {t.name} <StatusBadge status={t.status} />
            </h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
              <Badge variant="outline">{SPORTS[t.sport].label}</Badge>
              {t.startAt && (
                <span className="flex items-center gap-1">
                  <CalendarDays className="size-3.5" /> {t.startAt.toLocaleDateString("en", { dateStyle: "medium" })}
                </span>
              )}
              {t.location && (
                <span className="flex items-center gap-1">
                  <MapPin className="size-3.5" /> {t.location}
                </span>
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {total > 0 && (
              <Badge variant="outline" className="gap-1.5 text-sm">
                <Trophy className="size-3.5 text-primary" /> {formatMoney(total, t.currency)}
              </Badge>
            )}
            {t.registrationOpen && t.status !== "COMPLETED" && (
              <Button size="sm" nativeButton={false} render={<Link href={`/t/${slug}/register`} />}>
                Register a team
              </Button>
            )}
            <FollowButton tournamentId={t.id} />
            <ShareButton path={`/t/${slug}`} />
            {staff && (
              <Button variant="ghost" size="sm" nativeButton={false} render={<Link href={`/admin/tournaments/${t.id}`} />}>
                <Settings2 className="size-3.5" /> Manage
              </Button>
            )}
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl space-y-8 px-4 py-6 sm:px-6">{children}</main>
      <footer className="border-t py-6 text-center text-xs text-muted-foreground">
        <Link href="/" className="inline-flex items-center gap-1.5 hover:text-foreground">
          Powered by <Logo className="gap-1 text-xs" markClassName="size-4" />
        </Link>
      </footer>
    </div>
  );
}
