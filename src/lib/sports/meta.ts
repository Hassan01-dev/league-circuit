// Sport catalogue: labels, the rule knobs each sport exposes, and defaults.
// Pure data so client forms and server parsing share one definition.
import type { Sport, StageType } from "@/generated/prisma/enums";

export type FieldType = "int" | "bool" | "ints" | "strings" | "select" | "selects";

export interface Field {
  key: string;
  label: string;
  type: FieldType;
  help?: string;
  options?: { value: string; label: string }[];
  min?: number;
  when?: { key: string; equals: string }; // only shown/parsed when another field has this value
  default: number | boolean | string | number[] | string[];
}

export interface SportMeta {
  label: string;
  short: string;
  physical: boolean;
  settingsModel: "pubg" | "codm" | "cs" | "dota" | "cricket" | "football" | null;
  fields: Field[];
  points: { win: number; draw: number; loss: number; noResult: number };
  scoreLabel: string; // what Fixture.scoreHome means
}

const BR_FIELDS = (lobby: number, maps: string[]): Field[] => [
  {
    key: "placementPoints",
    label: "Placement points",
    type: "ints",
    help: "Points for 1st, 2nd, 3rd... The number of values = how many top places score.",
    when: { key: "mode", equals: "BATTLE_ROYALE" },
    default: [10, 6, 5, 4, 3, 2, 1, 1],
  },
  { key: "killPoints", label: "Points per kill", type: "int", min: 0, when: { key: "mode", equals: "BATTLE_ROYALE" }, default: 1 },
  { key: "teamsPerLobby", label: "Teams per lobby", type: "int", min: 2, when: { key: "mode", equals: "BATTLE_ROYALE" }, default: lobby },
  { key: "maps", label: "Maps", type: "strings", when: { key: "mode", equals: "BATTLE_ROYALE" }, default: maps },
];

const MP_MODES = [
  { value: "HARDPOINT", label: "Hardpoint" },
  { value: "SEARCH_AND_DESTROY", label: "Search & Destroy" },
  { value: "CONTROL", label: "Control" },
  { value: "DOMINATION", label: "Domination" },
  { value: "TEAM_DEATHMATCH", label: "Team Deathmatch" },
];

const LEAGUE_3 = { win: 3, draw: 1, loss: 0, noResult: 1 };

export const SPORTS: Record<Sport, SportMeta> = {
  PUBG: {
    label: "PUBG",
    short: "PUBG",
    physical: false,
    settingsModel: "pubg",
    points: LEAGUE_3,
    scoreLabel: "Rounds",
    fields: [
      {
        key: "mode",
        label: "Mode",
        type: "select",
        options: [
          { value: "BATTLE_ROYALE", label: "Battle Royale (official style, points table)" },
          { value: "TDM", label: "Team Deathmatch (head-to-head)" },
        ],
        default: "BATTLE_ROYALE",
      },
      {
        key: "teamSize",
        label: "Team size",
        type: "select",
        options: [
          { value: "1", label: "Solo" },
          { value: "2", label: "Duo" },
          { value: "4", label: "Squad" },
        ],
        default: "4",
      },
      ...BR_FIELDS(16, ["Erangel", "Miramar", "Sanhok"]),
      { key: "killLimit", label: "Kill limit", type: "int", min: 1, when: { key: "mode", equals: "TDM" }, default: 40 },
      { key: "timeLimitMin", label: "Time limit (minutes)", type: "int", min: 1, when: { key: "mode", equals: "TDM" }, default: 10 },
    ],
  },
  CODM: {
    label: "Call of Duty: Mobile",
    short: "CODM",
    physical: false,
    settingsModel: "codm",
    points: LEAGUE_3,
    scoreLabel: "Maps",
    fields: [
      {
        key: "mode",
        label: "Mode",
        type: "select",
        options: [
          { value: "MULTIPLAYER", label: "Multiplayer 5v5 (series)" },
          { value: "BATTLE_ROYALE", label: "Battle Royale (points table)" },
        ],
        default: "MULTIPLAYER",
      },
      { key: "teamSize", label: "Team size", type: "int", min: 1, default: 5 },
      {
        key: "modeRotation",
        label: "Mode per map",
        type: "selects",
        options: MP_MODES,
        help: "Map 1, 2, 3... of every series.",
        when: { key: "mode", equals: "MULTIPLAYER" },
        default: ["HARDPOINT", "SEARCH_AND_DESTROY", "CONTROL", "HARDPOINT", "SEARCH_AND_DESTROY"],
      },
      { key: "mapPool", label: "Map pool", type: "strings", when: { key: "mode", equals: "MULTIPLAYER" }, default: [] },
      ...BR_FIELDS(25, ["Isolated", "Blackout"]),
    ],
  },
  CS2: {
    label: "Counter-Strike 2 / CS:GO",
    short: "CS2",
    physical: false,
    settingsModel: "cs",
    points: LEAGUE_3,
    scoreLabel: "Maps",
    fields: [
      {
        key: "roundsToWin",
        label: "Rounds to win",
        type: "select",
        options: [
          { value: "13", label: "13 (MR12 - CS2)" },
          { value: "16", label: "16 (MR15 - CS:GO)" },
        ],
        default: "13",
      },
      { key: "overtime", label: "Overtime on a tie", type: "bool", default: true },
      { key: "mapPool", label: "Map pool", type: "strings", default: ["Ancient", "Anubis", "Dust2", "Inferno", "Mirage", "Nuke", "Train"] },
      { key: "mapVeto", label: "Track who picked each map", type: "bool", default: true },
    ],
  },
  DOTA2: {
    label: "Dota 2",
    short: "Dota 2",
    physical: false,
    settingsModel: "dota",
    points: LEAGUE_3,
    scoreLabel: "Games",
    fields: [{ key: "trackHeroes", label: "Track heroes and player stats", type: "bool", default: true }],
  },
  CRICKET: {
    label: "Cricket",
    short: "Cricket",
    physical: true,
    settingsModel: "cricket",
    points: { win: 2, draw: 1, loss: 0, noResult: 1 },
    scoreLabel: "Runs",
    fields: [
      { key: "oversPerInnings", label: "Overs per innings", type: "int", min: 1, default: 20 },
      { key: "playersPerSide", label: "Players per side", type: "int", min: 2, default: 11 },
      { key: "ballsPerOver", label: "Balls per over", type: "int", min: 1, default: 6 },
      { key: "maxOversPerBowler", label: "Max overs per bowler", type: "int", min: 1, help: "Leave empty for no limit.", default: 4 },
      { key: "wideRuns", label: "Runs for a wide", type: "int", min: 0, default: 1 },
      { key: "noBallRuns", label: "Runs for a no-ball", type: "int", min: 0, default: 1 },
      { key: "freeHit", label: "Free hit after a no-ball", type: "bool", default: true },
      { key: "lastManStands", label: "Last man stands (tape-ball rule)", type: "bool", default: false },
      { key: "superOver", label: "Super over on a tie (knockouts)", type: "bool", default: true },
    ],
  },
  FOOTBALL: {
    label: "Football",
    short: "Football",
    physical: true,
    settingsModel: "football",
    points: LEAGUE_3,
    scoreLabel: "Goals",
    fields: [
      {
        key: "playersPerSide",
        label: "Format",
        type: "select",
        options: [
          { value: "5", label: "5-a-side" },
          { value: "7", label: "7-a-side" },
          { value: "11", label: "11-a-side" },
        ],
        default: "11",
      },
      { key: "halfMinutes", label: "Half length (minutes)", type: "int", min: 1, default: 45 },
      { key: "extraTime", label: "Extra time in knockouts", type: "bool", default: false },
      { key: "penalties", label: "Penalty shootout in knockouts", type: "bool", default: true },
      { key: "maxSubs", label: "Max substitutions", type: "int", min: 0, default: 5 },
    ],
  },
  GENERIC: {
    label: "Any sport (simple)",
    short: "Generic",
    physical: false,
    settingsModel: null,
    points: LEAGUE_3,
    scoreLabel: "Score",
    fields: [],
  },
};

export const SPORT_ORDER: Sport[] = ["PUBG", "CODM", "CS2", "DOTA2", "CRICKET", "FOOTBALL", "GENERIC"];

export const STAGE_TYPES: Record<StageType, { label: string; help: string }> = {
  SINGLE_MATCH: { label: "Single match", help: "A friendly - one fixture, no bracket." },
  ROUND_ROBIN: { label: "Round robin", help: "Everyone plays everyone." },
  GROUPS: { label: "Groups", help: "Round robin inside groups; top teams advance." },
  SINGLE_ELIM: { label: "Knockout", help: "Lose once and you're out." },
  DOUBLE_ELIM: { label: "Double elimination", help: "Out after two losses." },
  LADDER: { label: "Ladder (stairs)", help: "Lowest seeds play first; the winner climbs to face the next seed." },
  SWISS: { label: "Swiss", help: "Teams with the same record meet each round. No one is knocked out early." },
  LEADERBOARD: { label: "Points table", help: "Battle royale lobbies ranked by total points." },
};

// battle royale tournaments only run points tables; everything else is two-sided
export function isBattleRoyale(sport: Sport, settings: Record<string, unknown> | null | undefined) {
  return (sport === "PUBG" || sport === "CODM") && settings?.mode === "BATTLE_ROYALE";
}

export function stageTypesFor(sport: Sport, settings: Record<string, unknown> | null | undefined): StageType[] {
  if (isBattleRoyale(sport, settings)) return ["LEADERBOARD"];
  return ["SINGLE_MATCH", "ROUND_ROBIN", "GROUPS", "SINGLE_ELIM", "DOUBLE_ELIM", "LADDER", "SWISS"];
}

export function fieldVisible(f: Field, values: Record<string, unknown>) {
  return !f.when || String(values[f.when.key]) === f.when.equals;
}

// FormData -> typed settings object for the sport's settings table.
// Hidden fields keep their defaults so switching mode later doesn't lose sane values.
export function parseSettings(sport: Sport, fd: FormData): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of SPORTS[sport].fields) {
    const raw = fd.get(f.key);
    const str = typeof raw === "string" ? raw.trim() : "";
    switch (f.type) {
      case "bool":
        out[f.key] = raw === "on" || raw === "true";
        break;
      case "int": {
        const n = parseInt(str, 10);
        out[f.key] = Number.isFinite(n) ? Math.max(f.min ?? 0, n) : f.key === "maxOversPerBowler" ? null : f.default;
        break;
      }
      case "select":
        // numeric selects (team size, rounds to win) are stored as Int
        out[f.key] = f.options?.some((o) => o.value === str) ? (/^\d+$/.test(str) ? Number(str) : str) : coerce(f.default);
        break;
      case "ints": {
        const nums = str.split(/[\s,]+/).filter(Boolean).map(Number).filter(Number.isFinite);
        out[f.key] = nums.length ? nums.map((n) => Math.max(0, Math.round(n))) : f.default;
        break;
      }
      case "strings":
        out[f.key] = str ? str.split(",").map((x) => x.trim()).filter(Boolean) : fd.has(f.key) ? [] : f.default;
        break;
      case "selects": {
        const vals = fd.getAll(f.key).map(String).filter((v) => f.options?.some((o) => o.value === v));
        out[f.key] = vals.length ? vals : f.default;
        break;
      }
    }
  }
  return out;
}

function coerce(v: Field["default"]) {
  return typeof v === "string" && /^\d+$/.test(v) ? Number(v) : v;
}

export function defaultSettings(sport: Sport): Record<string, unknown> {
  return Object.fromEntries(SPORTS[sport].fields.map((f) => [f.key, coerce(f.default)]));
}
