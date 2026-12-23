"use client";

import { useLocale, useTranslations } from "next-intl";
import { ARRONDISSEMENTS, MUSIC_GENRES, PRICE_OPTIONS, toggleGenre } from "@/lib/filter-options";
import { translateFilterLabel } from "@/lib/utils/translations";

interface QuickFiltersValue {
  readonly type: string | null;
  readonly musique: string | null;
  readonly fourchette: string | null;
  readonly arrondissement: string | null;
}

interface QuickFiltersProps {
  readonly filters: QuickFiltersValue;
  readonly onFilterChange: (updates: Partial<Record<keyof QuickFiltersValue, string | null>>) => void;
}

interface Choice {
  readonly key: string;
  readonly label: string;
  readonly active: boolean;
  readonly onToggle: () => void;
}

export function FilterChip({ label, active, onToggle }: Omit<Choice, "key">) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onToggle}
      className={`min-h-9 shrink-0 rounded-sm border px-3 text-sm transition-colors ${
        active
          ? "border-primary bg-primary font-semibold text-primary-foreground"
          : "border-border hover:border-primary hover:text-primary"
      }`}
    >
      {label}
    </button>
  );
}

/** Optional music, budget and district chips, tied to the URL filters. */
export function QuickFilters({ filters, onFilterChange }: QuickFiltersProps) {
  const t = useTranslations("filters");
  const locale = useLocale();
  const genres = filters.musique?.split(",") ?? [];

  const single = (field: "type" | "fourchette" | "arrondissement", value: string, label = value): Choice => ({
    key: value,
    label,
    active: filters[field] === value,
    onToggle: () => onFilterChange({ [field]: filters[field] === value ? null : value }),
  });

  const rows: { title: string; choices: Choice[] }[] = [
    { title: t("type"), choices: (["bar", "club"] as const).map((v) => single("type", v, t(v))) },
    { title: t("price"), choices: PRICE_OPTIONS.map((v) => single("fourchette", v)) },
    { title: t("district"), choices: ARRONDISSEMENTS.map((v) => single("arrondissement", v)) },
    {
      title: t("music"),
      choices: MUSIC_GENRES.map((genre) => ({
        key: genre,
        label: translateFilterLabel(genre, locale),
        active: genres.includes(genre.toLowerCase()),
        onToggle: () => onFilterChange({ musique: toggleGenre(filters.musique, genre) }),
      })),
    },
  ];

  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:gap-x-10" data-testid="quick-filters">
      {rows.map(({ title, choices }) => (
        <div key={title} role="group" aria-label={title} className="min-w-0 lg:flex lg:items-center lg:gap-3">
          <span className="mb-1 block shrink-0 text-sm text-muted-foreground lg:mb-0">{title}</span>
          <div className="scrollbar-hide -mr-4 flex gap-1.5 overflow-x-auto py-0.5 pr-4 lg:mr-0 lg:flex-wrap lg:pr-0">
            {choices.map(({ key, ...choice }) => (
              <FilterChip key={key} {...choice} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
