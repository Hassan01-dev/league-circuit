import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { register } from "@/app/actions/auth";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { AuthCard } from "@/components/auth-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getServerTranslation } from "@/lib/i18n";

export async function generateMetadata() {
  const { t } = await getServerTranslation();
  return {
    title: t("auth.registerTitle"),
    description:
      "Create a LeagueCircuit organizer account to start hosting esports tournaments with live brackets and real-time scoreboards.",
  };
}

export default async function RegisterPage() {
  if (await getUser()) redirect("/admin");
  const { t } = await getServerTranslation();

  return (
    <AuthCard title={t("auth.registerTitle")} description={t("auth.registerDesc")}>
      <div className="grid gap-4">
        <Button variant="outline" nativeButton={false} render={<a href="/api/auth/google" />}>
          {t("auth.continueWithGoogle")}
        </Button>

        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span className="h-px flex-1 bg-border" />
          {t("auth.orWithEmail")}
          <span className="h-px flex-1 bg-border" />
        </div>

        <ActionForm action={register} className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="name">{t("common.name")}</Label>
            <Input id="name" name="name" required autoComplete="name" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="email">{t("common.email")}</Label>
            <Input id="email" name="email" type="email" required autoComplete="email" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="password">{t("common.password")}</Label>
            <Input id="password" name="password" type="password" required minLength={8} autoComplete="new-password" />
          </div>
          <SubmitButton>{t("auth.registerButton")}</SubmitButton>
        </ActionForm>

        <p className="text-center text-sm text-muted-foreground">
          {t("auth.alreadyHaveAccount")}{" "}
          <Link href="/login" className="font-medium text-primary hover:underline">
            {t("common.signIn")}
          </Link>
        </p>
      </div>
    </AuthCard>
  );
}
