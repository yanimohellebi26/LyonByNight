"use client";

import { useTranslations, useLocale } from "next-intl";
import { SlidersHorizontal, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { ARRONDISSEMENTS, MUSIC_GENRES, PRICE_OPTIONS } from "@/lib/filter-options";
import { translateFilterLabel } from "@/lib/utils/translations";

interface Filters {
  type: string | null;
  arrondissement: string | null;
  musique: string | null;
  fourchette: string | null;
  note_min: number | null;
  q: string | null;
  sort: string;
  page: string;
}

interface FilterPanelProps {
  readonly filters: Filters;
  readonly onFilterChange: (
    updates: Partial<Record<string, string | number | null>>
  ) => void;
  readonly onClear: () => void;
  readonly activeCount: number;
  readonly resultCount?: number;
}

/* ─── Inner filter content (shared between desktop sidebar & mobile sheet) ─── */
function FilterContent({
  filters,
  onFilterChange,
  onClear,
  activeCount,
  resultCount,
}: FilterPanelProps) {
  const t = useTranslations("filters");
  const locale = useLocale();

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">{t("title")}</h2>
        {activeCount > 0 && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onClear}
            className="gap-1.5 text-xs text-muted-foreground hover:text-foreground"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {t("clear")}
          </Button>
        )}
      </div>

      {/* Type */}
      <section>
        <h3 className="mb-2 text-sm font-medium text-muted-foreground">
          {t("type")}
        </h3>
        <div className="flex gap-2">
          {(["bar", "club"] as const).map((type) => (
            <button
              key={type}
              onClick={() =>
                onFilterChange({
                  type: filters.type === type ? null : type,
                })
              }
              className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                filters.type === type
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary text-secondary-foreground hover:bg-secondary/80"
              }`}
            >
              {t(type)}
            </button>
          ))}
        </div>
      </section>

      {/* Music genre */}
      <section>
        <h3 className="mb-2 text-sm font-medium text-muted-foreground">
          {t("music")}
        </h3>
        <div className="flex flex-wrap gap-2">
          {MUSIC_GENRES.map((genre) => {
            const isActive = filters.musique
              ?.split(",")
              .includes(genre.toLowerCase());
            return (
              <button
                key={genre}
                onClick={() => {
                  const current = filters.musique
                    ? filters.musique.split(",")
                    : [];
                  const lower = genre.toLowerCase();
                  const next = isActive
                    ? current.filter((g) => g !== lower)
                    : [...current, lower];
                  onFilterChange({
                    musique: next.length > 0 ? next.join(",") : null,
                  });
                }}
                className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                  isActive
                    ? "bg-primary text-primary-foreground"
                    : "bg-secondary text-secondary-foreground hover:bg-secondary/80"
                }`}
              >
                {translateFilterLabel(genre, locale)}
              </button>
            );
          })}
        </div>
      </section>

      {/* Price range */}
      <section>
        <h3 className="mb-2 text-sm font-medium text-muted-foreground">
          {t("price")}
        </h3>
        <div className="flex gap-2">
          {PRICE_OPTIONS.map((price) => (
            <button
              key={price}
              onClick={() =>
                onFilterChange({
                  fourchette: filters.fourchette === price ? null : price,
                })
              }
              className={`rounded-full px-4 py-1.5 text-sm font-medium font-mono transition-colors ${
                filters.fourchette === price
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary text-secondary-foreground hover:bg-secondary/80"
              }`}
            >
              {price}
            </button>
          ))}
        </div>
      </section>

      {/* Arrondissement */}
      <section>
        <h3 className="mb-2 text-sm font-medium text-muted-foreground">
          {t("district")}
        </h3>
        <div className="grid grid-cols-4 gap-2">
          {ARRONDISSEMENTS.map((arr) => (
            <button
              key={arr}
              onClick={() =>
                onFilterChange({
                  arrondissement: filters.arrondissement === arr ? null : arr,
                })
              }
              className={`rounded-lg px-2 py-1.5 text-xs font-medium transition-colors ${
                filters.arrondissement === arr
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary text-secondary-foreground hover:bg-secondary/80"
              }`}
            >
              {arr}
            </button>
          ))}
        </div>
      </section>

      {/* Rating slider */}
      <section>
        <h3 className="mb-2 text-sm font-medium text-muted-foreground">
          {t("rating")}{" "}
          {filters.note_min != null && (
            <span className="text-primary">≥ {filters.note_min}</span>
          )}
        </h3>
        <Slider
          min={0}
          max={5}
          step={0.5}
          value={[filters.note_min ?? 0]}
          onValueChange={(value) =>
            onFilterChange({
              note_min:
                Array.isArray(value)
                  ? (value[0] ?? 0) > 0
                    ? value[0]
                    : null
                  : typeof value === "number" && value > 0
                    ? value
                    : null,
            })
          }
          className="py-2"
        />
        <div className="flex justify-between text-xs text-muted-foreground">
          <span>0</span>
          <span>5</span>
        </div>
      </section>

      {/* Result count (mobile) */}
      {resultCount != null && (
        <Button className="w-full" size="lg">
          {t("results", { count: resultCount })}
        </Button>
      )}
    </div>
  );
}

/* ─── Mobile: bottom sheet ─── */
export function FilterSheet(props: FilterPanelProps) {
  const t = useTranslations("filters");

  return (
    <Sheet>
      <SheetTrigger className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md border border-input bg-background px-3 text-sm font-medium transition-colors hover:border-primary hover:text-primary h-8">
          <SlidersHorizontal className="h-4 w-4" />
          {t("title")}
          {props.activeCount > 0 && (
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
              {props.activeCount}
            </span>
          )}
      </SheetTrigger>
      <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto rounded-t-2xl">
        <SheetHeader>
          <SheetTitle className="sr-only">{t("title")}</SheetTitle>
          <SheetDescription className="sr-only">{t("title")}</SheetDescription>
        </SheetHeader>
        <FilterContent {...props} />
      </SheetContent>
    </Sheet>
  );
}
