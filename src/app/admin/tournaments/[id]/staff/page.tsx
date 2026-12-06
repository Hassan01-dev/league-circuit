import { BadgeCheck, Crown, Mail, Trash2 } from "lucide-react";
import { atLeast, pageAccess } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { inviteStaff, removeStaff } from "@/app/actions/staff";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { ConfirmButton } from "@/components/confirm-button";
import { NativeSelect } from "@/components/native-select";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export const metadata = { title: "Staff" };

export default async function StaffPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { tournament: t, role, user } = await pageAccess(id, "ADMIN");
  const owner = atLeast(role, "OWNER");
  const [ownerUser, staff] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: t.ownerId } }),
    prisma.tournamentStaff.findMany({ where: { tournamentId: id }, include: { user: true }, orderBy: { invitedAt: "asc" } }),
  ]);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">People who can manage this tournament</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="divide-y rounded-lg border">
            <div className="flex items-center gap-3 px-3 py-2.5 text-sm">
              <Crown className="size-4 text-primary" />
              <span className="flex-1">{ownerUser.name} <span className="text-muted-foreground">{ownerUser.email}</span></span>
              <Badge>Owner</Badge>
            </div>
            {staff.map((s) => (
              <div key={s.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
                {s.userId ? <BadgeCheck className="size-4 text-chart-3" /> : <Mail className="size-4 text-muted-foreground" />}
                <span className="min-w-0 flex-1 truncate">
                  {s.user?.name ?? s.email} {s.user && <span className="text-muted-foreground">{s.email}</span>}
                  {!s.userId && <span className="ml-2 text-xs text-muted-foreground">waiting for sign-up</span>}
                </span>
                <Badge variant="outline">{s.role === "ADMIN" ? "Admin" : "Scorer"}</Badge>
                {owner && (
                  <ConfirmButton variant="ghost" size="icon-sm" aria-label="Remove" confirmText={`Remove ${s.email}?`} action={removeStaff.bind(null, s.id)}>
                    <Trash2 className="size-4" />
                  </ConfirmButton>
                )}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {owner ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Add by email</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <ActionForm action={inviteStaff.bind(null, id)} resetOnSuccess successMessage="Added" className="flex flex-wrap gap-2">
              <Input name="email" type="email" required placeholder="friend@example.com" aria-label="Email" className="min-w-56 flex-1" />
              <NativeSelect name="role" defaultValue="ADMIN" aria-label="Role" className="w-auto">
                <option value="ADMIN">Admin - edit everything</option>
                <option value="SCORER">Scorer - enter scores only</option>
              </NativeSelect>
              <SubmitButton>Add</SubmitButton>
            </ActionForm>
            <p className="text-xs text-muted-foreground">
              They get access as soon as they sign in with this email (and confirm it).
              {!user.emailVerifiedAt && " Confirm your own email to send them an invite email."}
            </p>
          </CardContent>
        </Card>
      ) : (
        <p className="text-sm text-muted-foreground">Only the owner can add or remove staff.</p>
      )}
    </div>
  );
}
