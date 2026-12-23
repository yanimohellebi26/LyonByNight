"use client";

import { useLocale, useTranslations } from "next-intl";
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

/** Optional type, price, district and music chips, tied to the list's filters. */
export function QuickFilters({ filters, onFilterChange, stacked = false }: QuickFiltersProps) {
  const t = useTranslations("filters");
  const locale = useLocale();
  const genres = filters.musique?.split(",") ?? [];

  const single = (field: "type" | "fourchette" | "arrondissement", value: string, label = value): Choice => ({
    key: value,
    label,
    active: filters[field] === value,
    onToggle: () => onFilterChange({ [field]: filters[field] === value ? null : value }),
  });

  const groups: { title: string; wide?: boolean; choices: Choice[] }[] = [
    { title: t("type"), choices: (["bar", "club"] as const).map((v) => single("type", v, t(v))) },
    { title: t("price"), choices: PRICE_OPTIONS.map((v) => single("fourchette", v)) },
    { title: t("district"), wide: true, choices: ARRONDISSEMENTS.map((v) => single("arrondissement", v)) },
    {
      title: t("music"),
      wide: true,
      choices: MUSIC_GENRES.map((genre) => ({
        key: genre,
        label: translateFilterLabel(genre, locale),
        active: genres.includes(genre.toLowerCase()),
        onToggle: () => onFilterChange({ musique: toggleGenre(filters.musique, genre) }),
      })),
    },
  ];

  return (
    <div
      data-testid="quick-filters"
      className={stacked ? "space-y-4" : "flex flex-wrap gap-x-5 gap-y-2.5 lg:gap-x-9 lg:gap-y-3"}
    >
      {groups.map(({ title, wide, choices }) => (
        <div
          key={title}
          role="group"
          aria-label={title}
          className={stacked ? "" : `min-w-0 lg:flex lg:items-center lg:gap-3 ${wide ? "w-full lg:w-auto" : ""}`}
        >
          {/* On a phone the choices speak for themselves: the title stays for screen readers. */}
          <span className={stacked ? "mb-1.5 block text-sm text-muted-foreground" : "hidden text-[0.95rem] text-muted-foreground lg:inline"}>
            {title}
          </span>
          <div className={stacked ? "flex flex-wrap gap-1.5" : "scrollbar-hide -mr-4 flex gap-1.5 overflow-x-auto pr-4 lg:mr-0 lg:flex-wrap lg:pr-0"}>
            {choices.map(({ key, ...choice }) => (
              <FilterChip key={key} {...choice} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
