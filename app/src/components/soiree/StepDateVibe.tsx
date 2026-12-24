"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import type { VibeKey } from "@/lib/soiree/vibes";

const VIBES = ["chill", "party", "culture", "discover"] as const satisfies readonly VibeKey[];

interface StepDateVibeProps {
  readonly date: string;
  readonly onDateChange: (date: string) => void;
  readonly vibes: readonly VibeKey[];
  /** Number of venues each mood covers, once known */
  readonly counts?: ReadonlyMap<VibeKey, number>;
  readonly onToggleVibe: (vibe: VibeKey) => void;
  readonly onNext: () => void;
}

export function StepDateVibe({ date, onDateChange, vibes, counts, onToggleVibe, onNext }: StepDateVibeProps) {
  const t = useTranslations("soiree");

  return (
    <div className="space-y-8">
      <div>
        <label htmlFor="soiree-date" className="mb-2 block text-lg font-semibold">
          {t("date_label")}
        </label>
        <input
          id="soiree-date"
          type="date"
          value={date}
          onChange={(e) => onDateChange(e.target.value)}
          className="h-12 w-full max-w-60 rounded-sm border border-input bg-card px-3 text-base"
        />
      </div>

      <fieldset>
        <legend className="mb-2 text-lg font-semibold">{t("vibe_label")}</legend>
        <div className="border-t-2 border-primary">
          {VIBES.map((vibe) => {
            const active = vibes.includes(vibe);
            return (
              <button
                key={vibe}
                type="button"
                aria-pressed={active}
                onClick={() => onToggleVibe(vibe)}
                className={`grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 border-b px-3 py-4 text-left ${
                  active ? "bg-signal text-signal-foreground" : "hover:bg-card"
                }`}
              >
                <span>
                  <span className="block font-display text-4xl font-extrabold leading-none">{t(`vibe_${vibe}`)}</span>
                  <span className="mt-1 block">{t(`vibe_${vibe}_desc`)}</span>
                </span>
                {counts && (
                  <span className="text-[0.95rem] tabular-nums">
                    {t("vibe_count", { count: counts.get(vibe) ?? 0 })}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </fieldset>

      <Button size="lg" disabled={vibes.length === 0 || date === ""} onClick={onNext}>
        {t("next")}
      </Button>
    </div>
  );
}
