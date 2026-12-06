"use client";

import { useState } from "react";
import { ArrowLeft, CircleDot, Crosshair, Gamepad2, Goal, Shield, Swords, Trophy } from "lucide-react";
import { createTournament } from "@/app/actions/tournaments";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { SettingsFields } from "@/components/settings-fields";
import { NativeSelect } from "@/components/native-select";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { defaultSettings, SPORT_ORDER, SPORTS, STAGE_TYPES, stageTypesFor } from "@/lib/sports/meta";
import type { Sport, StageType } from "@/generated/prisma/enums";
import { cn } from "@/lib/utils";

const ICONS: Record<Sport, typeof Trophy> = {
  PUBG: Crosshair,
  CODM: Gamepad2,
  CS2: Crosshair,
  DOTA2: Swords,
  CRICKET: CircleDot,
  FOOTBALL: Goal,
  GENERIC: Trophy,
};
const BLURB: Record<Sport, string> = {
  PUBG: "Battle royale points tables or TDM",
  CODM: "5v5 series or battle royale",
  CS2: "Map series, rounds, K/D",
  DOTA2: "Best-of series, heroes, KDA",
  CRICKET: "Ball-by-ball scoring",
  FOOTBALL: "Goals, cards, subs, penalties",
  GENERIC: "Any sport - one score per match",
};

export function NewTournamentForm() {
  const [sport, setSport] = useState<Sport | null>(null);
  const [settings, setSettings] = useState<Record<string, unknown>>({});
  const [format, setFormat] = useState<StageType>("ROUND_ROBIN");

  if (!sport) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {SPORT_ORDER.map((sp) => {
          const Icon = ICONS[sp];
          return (
            <button
              key={sp}
              type="button"
              onClick={() => {
                const d = defaultSettings(sp);
                setSport(sp);
                setSettings(d);
                setFormat(stageTypesFor(sp, d).includes("ROUND_ROBIN") ? "ROUND_ROBIN" : stageTypesFor(sp, d)[0]);
              }}
              className="card-lift flex items-start gap-3 rounded-xl border bg-card p-4 text-left transition-colors hover:border-primary"
            >
              <Icon className="mt-0.5 size-5 text-primary" />
              <span>
                <span className="block font-heading font-semibold">{SPORTS[sp].label}</span>
                <span className="text-xs text-muted-foreground">{BLURB[sp]}</span>
              </span>
            </button>
          );
        })}
      </div>
    );
  }

  const meta = SPORTS[sport];
  const formats = stageTypesFor(sport, settings);
  const activeFormat = formats.includes(format) ? format : formats[0];
  const seriesSport = !meta.physical && sport !== "GENERIC";

  return (
    <ActionForm action={createTournament} className="grid gap-6">
      <input type="hidden" name="sport" value={sport} />
      <Button type="button" variant="ghost" size="sm" className="justify-self-start" onClick={() => setSport(null)}>
        <ArrowLeft className="size-4" /> {meta.label}
      </Button>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Basics</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-2 sm:col-span-2">
            <Label htmlFor="name">Name</Label>
            <Input id="name" name="name" required placeholder={sport === "CRICKET" ? "Office Cricket Cup" : "Friday Night Showdown"} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="startAt">Starts</Label>
            <Input id="startAt" name="startAt" type="datetime-local" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="location">{meta.physical ? "Venue" : "Server / region"}</Label>
            <Input id="location" name="location" />
          </div>
        </CardContent>
      </Card>

      {meta.fields.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{meta.short} rules</CardTitle>
          </CardHeader>
          <CardContent>
            <SettingsFields key={sport} fields={meta.fields} values={settings} onChange={setSettings} />
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Format</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          {formats.length > 1 ? (
            <div className="grid gap-2 sm:grid-cols-2">
              {formats.map((f) => (
                <label
                  key={f}
                  className={cn(
                    "cursor-pointer rounded-lg border p-3 text-sm transition-colors",
                    activeFormat === f ? "border-primary bg-primary/5" : "hover:border-muted-foreground/40",
                  )}
                >
                  <input type="radio" name="format" value={f} checked={activeFormat === f} onChange={() => setFormat(f)} className="sr-only" />
                  <span className="block font-medium">{STAGE_TYPES[f].label}</span>
                  <span className="text-xs text-muted-foreground">{STAGE_TYPES[f].help}</span>
                </label>
              ))}
            </div>
          ) : (
            <>
              <input type="hidden" name="format" value={activeFormat} />
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Shield className="size-4" /> {STAGE_TYPES[activeFormat].help} Add lobbies once teams are in.
              </p>
            </>
          )}

          <div className="grid gap-4 sm:grid-cols-3">
            {seriesSport && activeFormat !== "LEADERBOARD" && (
              <div className="grid gap-2">
                <Label htmlFor="bestOf">Series length</Label>
                <NativeSelect id="bestOf" name="bestOf" defaultValue="1">
                  {[1, 2, 3, 5, 7].map((n) => (
                    <option key={n} value={n}>
                      Best of {n}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            )}
            {activeFormat === "GROUPS" && (
              <>
                <div className="grid gap-2">
                  <Label htmlFor="groupCount">Groups</Label>
                  <Input id="groupCount" name="groupCount" type="number" min={1} defaultValue={2} />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="advancePerGroup">Advance per group</Label>
                  <Input id="advancePerGroup" name="advancePerGroup" type="number" min={1} defaultValue={2} />
                </div>
              </>
            )}
            {activeFormat === "ROUND_ROBIN" && (
              <label className="flex items-center justify-between gap-3 rounded-lg border p-3 sm:col-span-2">
                <span className="text-sm">Home and away (play each team twice)</span>
                <Switch name="homeAway" />
              </label>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            You can add more stages later - e.g. groups first, then a knockout for the top teams.
          </p>
        </CardContent>
      </Card>

      <SubmitButton className="justify-self-start">Create and add teams</SubmitButton>
    </ActionForm>
  );
}
