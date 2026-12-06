import Link from "next/link";
import { LayoutDashboard } from "lucide-react";
import { getUser } from "@/lib/auth";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { getServerTranslation } from "@/lib/i18n";
import { LanguageSelector } from "@/components/language-selector";

export default async function MarketingLayout({ children }: { children: React.ReactNode }) {
  const admin = await getUser();
  const { t } = await getServerTranslation();

  const footerLinks = [
    { href: "/contact", label: t("marketing.contact") },
    { href: "/privacy", label: t("marketing.privacy") },
    { href: "/terms", label: t("marketing.terms") },
    { href: "https://github.com/Hassan01-dev/league-circuit", label: t("marketing.github") },
  ];

  return (
    <div className="flex flex-1 flex-col">
      <header className="sticky top-0 z-20 border-b bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-6">
          <Link href="/">
            <Logo />
          </Link>
          <nav className="flex items-center gap-1 text-sm">
            <Link
              href="/#features"
              className="hidden rounded-md px-3 py-1.5 text-muted-foreground hover:text-foreground sm:block"
            >
              {t("marketing.features")}
            </Link>
            <Link
              href="/#formats"
              className="hidden rounded-md px-3 py-1.5 text-muted-foreground hover:text-foreground sm:block"
            >
              {t("marketing.formats")}
            </Link>
            <Link
              href="/contact"
              className="hidden rounded-md px-3 py-1.5 text-muted-foreground hover:text-foreground sm:block"
            >
              {t("marketing.contact")}
            </Link>
            <Link
              href="/open-source"
              className="hidden rounded-md px-3 py-1.5 text-muted-foreground hover:text-foreground sm:block"
            >
              {t("common.openSource")}
            </Link>
            <ThemeToggle className="ml-1" />
            <LanguageSelector className="ml-1" />
            <Button
              variant="ghost"
              size="icon-sm"
              className="ml-1"
              nativeButton={false}
              render={
                <Link
                  href="https://github.com/Hassan01-dev/league-circuit"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="GitHub"
                />
              }
            >
              <svg role="img" viewBox="0 0 24 24" fill="currentColor" className="size-4">
                <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
              </svg>
            </Button>
            {admin ? (
              <Button size="sm" className="ml-1" nativeButton={false} render={<Link href="/admin" />}>
                <LayoutDashboard className="size-3.5" /> {t("common.dashboard")}
              </Button>
            ) : (
              <Button size="sm" className="ml-1" nativeButton={false} render={<Link href="/login" />}>
                {t("common.signIn")}
              </Button>
            )}
          </nav>
        </div>
      </header>

      <div className="flex flex-1 flex-col">{children}</div>

      <footer className="border-t">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-6 py-8">
          <div>
            <Logo className="text-sm" markClassName="size-6" />
            <p className="mt-1 text-xs text-muted-foreground">{t("marketing.footerText")}</p>
          </div>
          <nav className="flex gap-4 text-sm text-muted-foreground">
            {footerLinks.map((l) => (
              <Link key={l.href} href={l.href} className="hover:text-foreground">
                {l.label}
              </Link>
            ))}
          </nav>
        </div>
      </footer>
    </div>
  );
}
