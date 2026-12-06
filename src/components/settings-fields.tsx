"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { NativeSelect } from "@/components/native-select";
import { fieldVisible, type Field } from "@/lib/sports/meta";

// Renders a sport's rule knobs; fields with `when` appear only for the matching mode.
export function SettingsFields({
  fields,
  values,
  onChange,
}: {
  fields: Field[];
  values: Record<string, unknown>;
  onChange?: (values: Record<string, unknown>) => void;
}) {
  const [state, setState] = useState(values);
  const set = (k: string, v: unknown) => {
    const next = { ...state, [k]: v };
    setState(next);
    onChange?.(next);
  };

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {fields.map((f) => {
        const visible = fieldVisible(f, state);
        const v = state[f.key] ?? f.default;
        const id = `set-${f.key}`;
        // hidden fields still submit their value so a mode switch keeps sane defaults
        if (!visible) return <HiddenValue key={f.key} field={f} value={v} />;
        const wide = f.type === "ints" || f.type === "strings" || f.type === "selects";
        return (
          <div key={f.key} className={wide ? "grid gap-2 sm:col-span-2" : "grid gap-2"}>
            {f.type === "bool" ? (
              <label htmlFor={id} className="flex items-center justify-between gap-3 rounded-lg border p-3">
                <span className="text-sm">{f.label}</span>
                <Switch id={id} name={f.key} defaultChecked={!!v} onCheckedChange={(c) => set(f.key, c)} />
              </label>
            ) : (
              <>
                <Label htmlFor={id}>{f.label}</Label>
                {f.type === "select" ? (
                  <NativeSelect id={id} name={f.key} value={String(v)} onChange={(e) => set(f.key, e.target.value)}>
                    {f.options?.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </NativeSelect>
                ) : f.type === "selects" ? (
                  <ModeRotation field={f} value={(v as string[]) ?? []} />
                ) : (
                  <Input
                    id={id}
                    name={f.key}
                    type={f.type === "int" ? "number" : "text"}
                    inputMode={f.type === "int" || f.type === "ints" ? "numeric" : undefined}
                    min={f.min}
                    defaultValue={Array.isArray(v) ? v.join(", ") : v == null ? "" : String(v)}
                  />
                )}
              </>
            )}
            {f.help && <p className="text-xs text-muted-foreground">{f.help}</p>}
          </div>
        );
      })}
    </div>
  );
}

function HiddenValue({ field, value }: { field: Field; value: unknown }) {
  if (field.type === "bool") return value ? <input type="hidden" name={field.key} value="on" /> : null;
  if (field.type === "selects")
    return (
      <>
        {(value as string[]).map((x, i) => (
          <input key={i} type="hidden" name={field.key} value={x} />
        ))}
      </>
    );
  return <input type="hidden" name={field.key} value={Array.isArray(value) ? value.join(", ") : String(value ?? "")} />;
}

// one select per map slot (CODM: map 1 Hardpoint, map 2 S&D, ...)
function ModeRotation({ field, value }: { field: Field; value: string[] }) {
  const [slots, setSlots] = useState(value.length ? value : [field.options![0].value]);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {slots.map((m, i) => (
        <NativeSelect
          key={i}
          name={field.key}
          value={m}
          aria-label={`Map ${i + 1}`}
          className="w-auto"
          onChange={(e) => setSlots(slots.map((x, j) => (j === i ? e.target.value : x)))}
        >
          {field.options?.map((o) => (
            <option key={o.value} value={o.value}>
              {i + 1}. {o.label}
            </option>
          ))}
        </NativeSelect>
      ))}
      <button type="button" className="text-xs text-primary" onClick={() => setSlots([...slots, slots.at(-1)!])}>
        + map
      </button>
      {slots.length > 1 && (
        <button type="button" className="text-xs text-muted-foreground" onClick={() => setSlots(slots.slice(0, -1))}>
          − map
        </button>
      )}
    </div>
  );
}
