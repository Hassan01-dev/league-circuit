"use client";

import { useRef, useState } from "react";
import { Plus } from "lucide-react";
import { EntityAvatar } from "@/components/entity-avatar";
import { Input } from "@/components/ui/input";

export interface PickerTeam {
  id: string;
  name: string;
  tag: string | null;
  country: string | null;
  logoUrl: string | null;
}

// Type a name -> existing teams are suggested (name, tag, country shown to
// disambiguate duplicates). Picking one submits teamId; submitting free text
// creates a new team with that name instead.
export function TeamPicker({
  teams,
  placeholder = "Type a team name…",
}: {
  teams: PickerTeam[];
  placeholder?: string;
}) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<PickerTeam | null>(null);
  const [open, setOpen] = useState(false);
  const blurTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const q = query.trim().toLowerCase();
  const matches = q ? teams.filter((tm) => `${tm.name} ${tm.tag ?? ""}`.toLowerCase().includes(q)).slice(0, 8) : [];

  return (
    <div className="relative">
      <input type="hidden" name="teamId" value={selected?.id ?? ""} />
      <input type="hidden" name="newTeamName" value={selected ? "" : query.trim()} />
      <Input
        value={selected ? (selected.tag ? `${selected.tag} (${selected.name})` : selected.name) : query}
        placeholder={placeholder}
        onChange={(e) => {
          setSelected(null);
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => (blurTimer.current = setTimeout(() => setOpen(false), 150))}
      />
      {open && q && !selected && (
        <div className="absolute z-10 mt-1 w-full overflow-hidden rounded-md border bg-popover shadow-md">
          {matches.map((tm) => (
            <button
              key={tm.id}
              type="button"
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-accent"
              onMouseDown={() => {
                clearTimeout(blurTimer.current);
                setSelected(tm);
                setOpen(false);
              }}
            >
              <EntityAvatar src={tm.logoUrl} name={tm.name} className="size-6" />
              <span className="font-medium">{tm.name}</span>
              <span className="truncate text-xs text-muted-foreground">
                {[tm.tag && `[${tm.tag}]`, tm.country].filter(Boolean).join(" · ")}
              </span>
            </button>
          ))}
          <div className="flex items-center gap-2 border-t px-3 py-2 text-xs text-muted-foreground">
            <Plus className="size-3.5" />
            {matches.length === 0
              ? `No matches - submitting creates “${query.trim()}”`
              : "…or submit to create a new team"}
          </div>
        </div>
      )}
    </div>
  );
}
