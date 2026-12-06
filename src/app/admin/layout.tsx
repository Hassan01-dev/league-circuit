import Link from "next/link";
import { GitPullRequest, LayoutDashboard, LogOut, User, UserCog, Plus } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { AdminMobileNav } from "./mobile-nav";
import { logout } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { getServerTranslation } from "@/lib/i18n";
import { LanguageSelector } from "@/components/language-selector";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireUser();
  const { t } = await getServerTranslation();

  const nav = [
    { href: "/admin", label: t("common.dashboard"), icon: LayoutDashboard },
    { href: "/admin/tournaments/new", label: "New tournament", icon: Plus },
    { href: "/admin/profile", label: t("common.profile"), icon: UserCog },
    { href: "/open-source", label: t("common.openSource"), icon: GitPullRequest },
  ];

  return (
    <div className="flex flex-1 flex-col md:flex-row">
      {/* mobile top bar */}
      <header className="sticky top-0 z-20 flex items-center justify-between border-b bg-background/90 px-4 py-2 backdrop-blur md:hidden">
        <div className="flex items-center gap-2">
          <AdminMobileNav />
          <Link href="/admin">
            <Logo markClassName="size-6" className="text-sm" />
          </Link>
        </div>
        <div className="flex items-center gap-1">
          <LanguageSelector />
          <ThemeToggle />
          <form action={logout}>
            <Button type="submit" variant="ghost" size="sm">
              <LogOut className="size-4" />
            </Button>
          </form>
        </div>
      </header>

      <aside className="hidden w-56 shrink-0 flex-col border-r bg-sidebar p-4 md:flex">
        <Link href="/admin" className="mb-6 px-2">
          <Logo markClassName="size-7" />
        </Link>
        <nav className="grid gap-1">
          {nav.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground"
            >
              <Icon className="size-4" />
              {label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto grid gap-4 border-t pt-4">
          <Link
            href="/admin/profile"
            className="flex items-center gap-2.5 rounded-lg p-2 transition-colors hover:bg-sidebar-accent"
          >
            <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              <User className="size-4" />
            </div>
            <div className="flex flex-col min-w-0 leading-tight">
              <span className="truncate text-xs font-semibold text-foreground">{admin.name}</span>
              <span className="truncate text-[10px] text-muted-foreground">{admin.email}</span>
            </div>
          </Link>
          <div className="grid grid-cols-2 gap-2">
            <LanguageSelector
              variant="outline"
              size="sm"
              showLabel
              className="w-full justify-start text-xs font-normal"
            />
            <ThemeToggle variant="outline" size="sm" showLabel className="w-full justify-start text-xs font-normal" />
          </div>
          <form action={logout}>
            <Button type="submit" variant="ghost" size="sm" className="w-full justify-start gap-2 text-xs">
              <LogOut className="size-4" />
              {t("common.signOut")}
            </Button>
          </form>
        </div>
      </aside>
      <main className="flex-1 overflow-x-auto p-4 sm:p-6">{children}</main>
    </div>
  );
}
