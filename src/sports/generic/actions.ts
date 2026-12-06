"use server";

import { fixtureAccess } from "@/lib/access";
import { revalidateTournament } from "@/lib/revalidate";
import { completeFixture, reopenFixture, saveLiveScore } from "@/lib/tournament/results";
import { num, s, type ActionState } from "@/lib/form";

// plain score entry: two numbers, then "final" decides the result from them
export async function saveGenericScore(fixtureId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const a = await fixtureAccess(fixtureId, "SCORER");
  if (!a) return { error: "You can't score this fixture." };
  const scoreHome = Math.max(0, num(fd, "scoreHome") ?? 0);
  const scoreAway = Math.max(0, num(fd, "scoreAway") ?? 0);
  const mode = s(fd, "mode"); // live | final | walkover-home | walkover-away | no-result

  let res: { error: string } | { ok: true } = { ok: true };
  if (mode === "live") {
    await saveLiveScore(fixtureId, { scoreHome, scoreAway });
  } else if (mode === "no-result") {
    res = await completeFixture(fixtureId, { scoreHome, scoreAway, outcome: "NO_RESULT", winner: null });
  } else if (mode.startsWith("walkover")) {
    res = await completeFixture(fixtureId, {
      scoreHome: 0,
      scoreAway: 0,
      outcome: "WALKOVER",
      winner: mode.endsWith("home") ? "HOME" : "AWAY",
      resultNote: "Walkover",
    });
  } else {
    // a tie in a knockout needs a decider: the scorer picks who went through
    const tieWinner = s(fd, "tieWinner");
    const winner = scoreHome > scoreAway ? "HOME" : scoreAway > scoreHome ? "AWAY" : tieWinner === "HOME" || tieWinner === "AWAY" ? tieWinner : null;
    res = await completeFixture(fixtureId, {
      scoreHome,
      scoreAway,
      outcome: winner ? "DECIDED" : "DRAW",
      winner,
      resultNote: winner && scoreHome === scoreAway ? "Won on decider" : null,
    });
  }
  if ("error" in res) return res;
  revalidateTournament(a.tournament.id, a.tournament.slug);
  return { ok: true };
}

export async function reopen(fixtureId: string): Promise<ActionState> {
  const a = await fixtureAccess(fixtureId, "SCORER");
  if (!a) return { error: "You can't score this fixture." };
  const res = await reopenFixture(fixtureId);
  if ("error" in res) return res;
  revalidateTournament(a.tournament.id, a.tournament.slug);
  return { ok: true };
}
