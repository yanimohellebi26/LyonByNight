"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import type { VibeKey } from "@/lib/soiree/vibes";

const VIBES = ["chill", "party", "culture", "discover"] as const satisfies readonly VibeKey[];

interface StepDateVibeProps {
  readonly date: string;
  readonly onDateChange: (date: string) => void;
  readonly vibes: readonly VibeKey[];
  readonly onToggleVibe: (vibe: VibeKey) => void;
  readonly onNext: () => void;
}

export function StepDateVibe({ date, onDateChange, vibes, onToggleVibe, onNext }: StepDateVibeProps) {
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
                className={`flex w-full flex-wrap items-baseline gap-x-4 border-b px-3 py-3 text-left ${
                  active ? "bg-signal text-signal-foreground" : "hover:bg-secondary"
                }`}
              >
                <span className="w-full font-display text-3xl font-extrabold leading-none sm:w-40">{t(`vibe_${vibe}`)}</span>
                <span>{t(`vibe_${vibe}_desc`)}</span>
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
