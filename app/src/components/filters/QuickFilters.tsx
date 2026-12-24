"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ChevronDown } from "lucide-react";
import { ARRONDISSEMENTS, MUSIC_GENRES, PRICE_OPTIONS, toggleGenre } from "@/lib/filter-options";
import { translateFilterLabel } from "@/lib/utils/translations";

export interface QuickFiltersValue {
  readonly type: string | null;
  readonly musique: string | null;
  readonly fourchette: string | null;
  readonly arrondissement: string | null;
}

interface QuickFiltersProps {
  readonly filters: QuickFiltersValue;
  readonly onFilterChange: (updates: Partial<QuickFiltersValue>) => void;
  /** In a narrow panel: chips wrap under their title instead of running on one line. */
  readonly stacked?: boolean;
  /** One more filter, shown with the music. */
  readonly extra?: React.ReactNode;
  /** Whether that filter is on: it must then stay in sight. */
  readonly extraActive?: boolean;
}

interface Choice {
  readonly key: string;
  readonly label: string;
  readonly active: boolean;
  readonly onToggle: () => void;
}

function FilterChip({ label, active, onToggle }: Omit<Choice, "key">) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onToggle}
      className={`min-h-9 shrink-0 rounded-sm border px-2.5 text-[0.95rem] transition-colors ${
        active
          ? "border-signal bg-signal font-semibold text-signal-foreground"
          : "border-input hover:border-primary hover:bg-secondary"
      }`}
    >
      {label}
    </button>
  );
}

/**
 * Optional type, price, district and music chips, tied to the list's filters.
 * On one line, music opens on demand, and the districts leave their place to
 * the plan on screens wide enough to show it.
 */
export function QuickFilters({
  filters,
  onFilterChange,
  stacked = false,
  extra,
  extraActive = false,
}: QuickFiltersProps) {
  const t = useTranslations("filters");
  const locale = useLocale();
  const genres = filters.musique?.split(",") ?? [];
  const [musicOpen, setMusicOpen] = useState(genres.length > 0 || extraActive);

  const single = (field: "type" | "fourchette" | "arrondissement", value: string, label = value): Choice => ({
    key: value,
    label,
    active: filters[field] === value,
    onToggle: () => onFilterChange({ [field]: filters[field] === value ? null : value }),
  });

  const types = (["bar", "club"] as const).map((v) => single("type", v, t(v)));
  const prices = PRICE_OPTIONS.map((v) => single("fourchette", v));
  const districts = ARRONDISSEMENTS.map((v) => single("arrondissement", v));
  const music = MUSIC_GENRES.map((genre) => ({
    key: genre,
    label: translateFilterLabel(genre, locale),
    active: genres.includes(genre.toLowerCase()),
    onToggle: () => onFilterChange({ musique: toggleGenre(filters.musique, genre) }),
  }));

  const chips = (choices: readonly Choice[]) =>
    choices.map(({ key, ...choice }) => <FilterChip key={key} {...choice} />);

  if (stacked) {
    return (
      <div data-testid="quick-filters" className="space-y-4">
        {(
          [
            [t("type"), types],
            [t("price"), prices],
            [t("district"), districts],
            [t("music"), music],
          ] as const
        ).map(([title, choices]) => (
          <div key={title} role="group" aria-label={title}>
            <span className="mb-1.5 block text-sm text-muted-foreground">{title}</span>
            <div className="flex flex-wrap gap-1.5">{chips(choices)}</div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div data-testid="quick-filters" className="space-y-2">
      <div className="flex flex-wrap gap-x-4 gap-y-2">
        <div role="group" aria-label={t("type")} className="flex gap-1.5">
          {chips(types)}
        </div>
        <div role="group" aria-label={t("price")} className="flex gap-1.5">
          {chips(prices)}
        </div>
        <button
          type="button"
          aria-expanded={musicOpen}
          aria-controls="music-filters"
          onClick={() => setMusicOpen((v) => !v)}
          className="flex min-h-9 items-center gap-1.5 rounded-sm px-1 text-[0.95rem] font-semibold underline decoration-signal decoration-[3px] underline-offset-4 hover:decoration-primary"
        >
          {extra ? t("more") : t("music")}
          <ChevronDown className={`size-4 transition-transform ${musicOpen ? "rotate-180" : ""}`} aria-hidden="true" />
        </button>
      </div>
      {musicOpen && (
        <div id="music-filters" className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div role="group" aria-label={t("music")} className="flex flex-wrap gap-1.5">
            {chips(music)}
          </div>
          {extra}
        </div>
      )}
      <div
        role="group"
        aria-label={t("district")}
        className="scrollbar-hide -mx-4 flex gap-1.5 overflow-x-auto px-4 py-1 lg:hidden"
      >
        {chips(districts)}
      </div>
    </div>
  );
}
