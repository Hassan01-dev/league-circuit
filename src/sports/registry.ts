import type { Sport } from "@/generated/prisma/enums";
import { isBattleRoyale } from "@/lib/sports/meta";
import type { SportModule } from "./types";
import { genericModule } from "./generic";
import { brModule } from "./br";
import { seriesModule } from "./series";
import { cricketModule } from "./cricket";
import { footballModule } from "./football";

// PUBG/CODM pick their module by mode; the series module serves PUBG TDM,
// CODM multiplayer, CS2 and Dota 2 (it reads the sport off the fixture).
export function moduleFor(sport: Sport, settings: Record<string, unknown> | null | undefined): SportModule {
  if (isBattleRoyale(sport, settings)) return brModule;
  switch (sport) {
    case "PUBG":
    case "CODM":
    case "CS2":
    case "DOTA2":
      return seriesModule;
    case "CRICKET":
      return cricketModule;
    case "FOOTBALL":
      return footballModule;
    default:
      return genericModule;
  }
}

export { genericModule };
