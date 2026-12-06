import { CheckCircle2, Link2 } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { changePassword, unlinkGoogle, updateProfile } from "@/app/actions/auth";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { ConfirmButton } from "@/components/confirm-button";
import { EntityAvatar } from "@/components/entity-avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getServerTranslation } from "@/lib/i18n";

export async function generateMetadata() {
  const { t } = await getServerTranslation();
  return { title: t("common.profile") };
}

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ linked?: string; error?: string }>;
}) {
  const admin = await requireUser();
  const { linked, error } = await searchParams;
  const { t } = await getServerTranslation();

  return (
    <div className="max-w-2xl space-y-6">
      <div className="flex items-center gap-3">
        <EntityAvatar src={admin.avatarUrl} name={admin.name} className="size-12" />
        <div>
          <h1 className="text-2xl font-semibold">{admin.name}</h1>
          <p className="text-sm text-muted-foreground">{admin.email}</p>
        </div>
      </div>

      {linked && <p className="text-sm text-chart-3">{t("profile.googleSuccess")}</p>}
      {error === "google_already_linked" && (
        <p className="text-sm text-destructive">{t("profile.googleAlreadyLinked")}</p>
      )}

      <Card>
        <CardHeader>
          <CardTitle>{t("common.profile")}</CardTitle>
        </CardHeader>
        <CardContent>
          <ActionForm action={updateProfile} className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="p-name">{t("common.name")}</Label>
              <Input id="p-name" name="name" defaultValue={admin.name} required />
            </div>
            <div className="grid gap-2">
              <Label>{t("common.email")}</Label>
              <Input value={admin.email} disabled />
              <p className="text-xs text-muted-foreground">{t("profile.emailIdentityDesc")}</p>
            </div>
            <SubmitButton className="justify-self-start">{t("profile.saveProfile")}</SubmitButton>
          </ActionForm>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("common.password")}</CardTitle>
          <CardDescription>
            {admin.passwordHash ? t("profile.passwordDescChange") : t("profile.passwordDescSet")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ActionForm action={changePassword} className="grid gap-4" successMessage={t("common.save")} resetOnSuccess>
            {admin.passwordHash && (
              <div className="grid gap-2">
                <Label htmlFor="pw-current">{t("profile.currentPassword")}</Label>
                <Input
                  id="pw-current"
                  name="currentPassword"
                  type="password"
                  required
                  autoComplete="current-password"
                />
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="pw-new">{t("profile.newPassword")}</Label>
                <Input
                  id="pw-new"
                  name="newPassword"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="pw-confirm">{t("profile.confirmNewPassword")}</Label>
                <Input
                  id="pw-confirm"
                  name="confirm"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                />
              </div>
            </div>
            <SubmitButton className="justify-self-start" variant="outline">
              {admin.passwordHash ? t("profile.changePasswordButton") : t("profile.setPasswordButton")}
            </SubmitButton>
          </ActionForm>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("common.googleAccount")}</CardTitle>
          <CardDescription>{t("profile.googleDesc")}</CardDescription>
        </CardHeader>
        <CardContent>
          {admin.googleId ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-sm">
                <CheckCircle2 className="size-4 text-chart-3" /> {t("common.connected")}
              </span>
              <ConfirmButton
                variant="outline"
                size="sm"
                confirmText={t("profile.googleUnlinkConfirm")}
                action={unlinkGoogle}
              >
                {t("common.unlink")}
              </ConfirmButton>
            </div>
          ) : (
            <Button variant="outline" size="sm" nativeButton={false} render={<a href="/api/auth/google?mode=link" />}>
              <Link2 className="size-3.5" /> {t("profile.googleLinkButton")}
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
