import { notFound } from "next/navigation";
import { registerTeam } from "@/app/actions/teams";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { publicTournament } from "../data";

export const metadata = { title: "Register a team" };

export default async function RegisterPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const t = await publicTournament(slug);
  if (!t.registrationOpen || t.status === "COMPLETED") notFound();
  const size = Math.min(12, Math.max(1, Number((t.pubg ?? t.codm)?.teamSize ?? t.cricket?.playersPerSide ?? t.football?.playersPerSide ?? 5)));

  return (
    <Card className="max-w-2xl">
      <CardHeader>
        <CardTitle>Register for {t.name}</CardTitle>
        <p className="text-sm text-muted-foreground">
          The organizer approves each team. Add emails so players can follow their stats - they&apos;re never shown publicly.
        </p>
      </CardHeader>
      <CardContent>
        <ActionForm action={registerTeam.bind(null, slug)} resetOnSuccess successMessage="Registered! Waiting for approval." className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-[1fr_120px]">
            <div className="grid gap-2">
              <Label htmlFor="name">Team name</Label>
              <Input id="name" name="name" required maxLength={80} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="tag">Tag</Label>
              <Input id="tag" name="tag" maxLength={6} />
            </div>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="contact">Captain phone / Discord (organizer only)</Label>
            <Input id="contact" name="contact" maxLength={120} />
          </div>
          <div className="grid gap-2">
            <Label>Players (first one is captain)</Label>
            {Array.from({ length: Math.max(size, 1) + (size > 1 ? 1 : 0) }, (_, i) => (
              <div key={i} className="grid gap-2 sm:grid-cols-2">
                <Input name={`player${i}`} placeholder={`Player ${i + 1}${i >= size ? " (sub)" : ""}`} aria-label={`Player ${i + 1}`} required={i === 0} />
                <Input name={`email${i}`} type="email" placeholder="Email (optional)" aria-label={`Player ${i + 1} email`} />
              </div>
            ))}
          </div>
          <SubmitButton className="justify-self-start">Register</SubmitButton>
        </ActionForm>
      </CardContent>
    </Card>
  );
}
