import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { pageAccess, atLeast } from "@/lib/access";
import { SPORTS } from "@/lib/sports/meta";
import { ShareButton } from "@/components/share-button";
import { StatusBadge } from "@/components/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TabNav } from "./tab-nav";

export default async function TournamentAdminLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { tournament: t, role } = await pageAccess(id, "SCORER");
  const tabs = [
    { href: "", label: "Overview" },
    ...(atLeast(role, "ADMIN") ? [{ href: "/teams", label: "Teams" }] : []),
    { href: "/stages", label: "Fixtures" },
    ...(atLeast(role, "ADMIN") ? [{ href: "/prizes", label: "Prizes" }] : []),
    ...(atLeast(role, "ADMIN") ? [{ href: "/staff", label: "Staff" }] : []),
    ...(atLeast(role, "ADMIN") ? [{ href: "/settings", label: "Settings" }] : []),
  ];

  return (
    <div className="max-w-5xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-semibold">{t.name}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <Badge variant="outline">{SPORTS[t.sport].label}</Badge>
            <StatusBadge status={t.status} />
            {role !== "OWNER" && <span>You&apos;re {role.toLowerCase()}</span>}
          </div>
        </div>
        <div className="flex gap-2">
          <ShareButton path={`/t/${t.slug}`} label="Copy link" />
          <Button variant="outline" size="sm" nativeButton={false} render={<Link href={`/t/${t.slug}`} target="_blank" />}>
            <ExternalLink className="size-3.5" /> Public page
          </Button>
        </div>
      </div>
      <TabNav base={`/admin/tournaments/${id}`} tabs={tabs} />
      {children}
    </div>
  );
}
