import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { login } from "@/app/actions/auth";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { AuthCard } from "@/components/auth-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getServerTranslation } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getServerTranslation();
  return {
    title: t("auth.welcomeBack"),
    description: "Sign in to your LeagueCircuit account to manage tournaments, register teams, and update matches.",
  };
}

const OAUTH_ERRORS: Record<string, string> = {
  google_failed: "googleSignInFail",
  google_no_email: "googleNoEmail",
  google_not_configured: "googleNotConfigured",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await getUser()) redirect("/admin");
  const { error } = await searchParams;
  const { t } = await getServerTranslation();

  return (
    <AuthCard title={t("auth.welcomeBack")} description={t("auth.signInDesc")}>
      <div className="grid gap-4">
        {error && (
          <p className="text-sm text-destructive">{t(`common.${OAUTH_ERRORS[error] || "somethingWentWrong"}`)}</p>
        )}

        <Button variant="outline" nativeButton={false} render={<a href="/api/auth/google" />}>
          {t("auth.continueWithGoogle")}
        </Button>

        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span className="h-px flex-1 bg-border" />
          {t("auth.orWithEmail")}
          <span className="h-px flex-1 bg-border" />
        </div>

        <ActionForm action={login} className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="email">{t("common.email")}</Label>
            <Input id="email" name="email" type="email" required autoComplete="email" />
          </div>
          <div className="grid gap-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="password">{t("common.password")}</Label>
              <Link href="/forgot-password" className="text-xs text-muted-foreground hover:text-foreground">
                {t("auth.forgotPassword")}
              </Link>
            </div>
            <Input id="password" name="password" type="password" required autoComplete="current-password" />
          </div>
          <SubmitButton>{t("common.signIn")}</SubmitButton>
        </ActionForm>

        <p className="text-center text-sm text-muted-foreground">
          {t("auth.newHere")}{" "}
          <Link href="/register" className="font-medium text-primary hover:underline">
            {t("auth.createOrganizerAccount")}
          </Link>
        </p>
      </div>
    </AuthCard>
  );
}
