import { requireUser } from "@/lib/auth";
import { NewTournamentForm } from "./form";

export const metadata = { title: "New tournament" };

export default async function NewTournamentPage() {
  await requireUser();
  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">New tournament</h1>
        <p className="text-sm text-muted-foreground">Pick a sport - you only see the rules that matter for it.</p>
      </div>
      <NewTournamentForm />
    </div>
  );
}
