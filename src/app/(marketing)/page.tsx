import Link from "next/link";
import { BarChart3, GitBranch, Lock, Radio, ShieldCheck, Swords, Trophy, UserPlus, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getUser } from "@/lib/auth";
import { getServerTranslation } from "@/lib/i18n";

const features = [
  { icon: GitBranch, key: "feat1" },
  { icon: Radio, key: "feat2" },
  { icon: Trophy, key: "feat3" },
  { icon: BarChart3, key: "feat4" },
  { icon: Users, key: "feat5" },
  { icon: Lock, key: "feat6" },
];

const formats = [{ key: "fmt1" }, { key: "fmt2" }, { key: "fmt3" }, { key: "fmt4" }, { key: "fmt5" }, { key: "fmt6" }];

const steps = [
  { icon: UserPlus, key: "step1" },
  { icon: Swords, key: "step2" },
  { icon: ShieldCheck, key: "step3" },
];

export default async function LandingPage() {
  const admin = await getUser();
  const { t } = await getServerTranslation();

  return (
    <main>
      {/* hero */}
      <section className="relative overflow-hidden">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-[480px] bg-[radial-gradient(ellipse_at_top,--theme(--color-primary/15%),transparent_65%)]"
        />
        <div className="stagger relative mx-auto flex max-w-5xl flex-col items-center gap-6 px-4 py-16 text-center sm:px-6 sm:py-24">
          <Badge variant="outline" className="gap-1.5">
            <span className="size-1.5 animate-pulse rounded-full bg-destructive" />
            {t("landing.badge")}
          </Badge>
          <h1 className="animate-rise max-w-3xl text-4xl font-semibold tracking-tight sm:text-6xl">
            {t("landing.heroTitle")} <span className="text-gradient">{t("landing.heroTitleHighlight")}</span>
          </h1>
          <p className="max-w-xl text-lg text-muted-foreground">{t("landing.heroSubtitle")}</p>
          <div className="flex flex-wrap justify-center gap-3">
            <Button size="lg" nativeButton={false} render={<Link href={admin ? "/admin" : "/login"} />}>
              {t("landing.hostTournament")}
            </Button>
            {!admin && (
              <Button size="lg" variant="outline" nativeButton={false} render={<Link href="/register" />}>
                {t("landing.createAccount")}
              </Button>
            )}
          </div>
        </div>
      </section>

      {/* features */}
      <section id="features" className="border-t bg-card/40">
        <div className="mx-auto max-w-5xl scroll-mt-20 px-6 py-20">
          <h2 className="mb-8 text-center text-3xl font-semibold tracking-tight">{t("landing.featuresTitle")}</h2>
          <div className="stagger grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {features.map(({ icon: Icon, key }) => (
              <Card key={key}>
                <CardContent className="flex flex-col gap-2">
                  <Icon className="size-5 text-primary" />
                  <h3 className="font-medium">{t(`landing.${key}Title`)}</h3>
                  <p className="text-sm text-muted-foreground">{t(`landing.${key}Text`)}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* formats */}
      <section id="formats" className="mx-auto max-w-5xl scroll-mt-20 px-6 py-20">
        <h2 className="mb-8 text-center text-3xl font-semibold tracking-tight">{t("landing.formatsTitle")}</h2>
        <div className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
          {formats.map(({ key }) => (
            <div key={key} className="flex items-baseline justify-between gap-4 border-b pb-3">
              <span className="font-medium">{t(`landing.${key}Name`)}</span>
              <span className="text-right text-sm text-muted-foreground">{t(`landing.${key}Hint`)}</span>
            </div>
          ))}
        </div>
      </section>

      {/* how it works */}
      <section className="border-t bg-card/40">
        <div className="mx-auto max-w-5xl px-6 py-20">
          <h2 className="mb-10 text-center text-3xl font-semibold tracking-tight">{t("landing.stepsTitle")}</h2>
          <div className="stagger grid gap-8 sm:grid-cols-3">
            {steps.map(({ icon: Icon, key }, i) => (
              <div key={key} className="flex flex-col items-center gap-3 text-center">
                <div className="flex size-11 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <Icon className="size-5" />
                </div>
                <h3 className="font-medium">
                  {i + 1}. {t(`landing.${key}Title`)}
                </h3>
                <p className="text-sm text-muted-foreground">{t(`landing.${key}Text`)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-5xl px-6 py-20 text-center">
        <h2 className="text-3xl font-semibold tracking-tight">{t("landing.ctaTitle")}</h2>
        <p className="mx-auto mt-2 max-w-md text-muted-foreground">{t("landing.ctaSubtitle")}</p>
        <Button size="lg" className="mt-6" nativeButton={false} render={<Link href={admin ? "/admin" : "/login"} />}>
          {t("landing.ctaGetStarted")}
        </Button>
      </section>
    </main>
  );
}
