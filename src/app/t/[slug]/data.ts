import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { getAccess } from "@/lib/access";
import { getTournamentBySlug } from "@/lib/tournament/queries";

// public tournament: hidden while DRAFT, except to its own staff (preview)
export const publicTournament = cache(async (slug: string) => {
  const t = await getTournamentBySlug(slug);
  if (!t) notFound();
  if (t.status === "DRAFT" && !(await getAccess(t.id))) notFound();
  return t;
});
