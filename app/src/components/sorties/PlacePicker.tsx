"use client";

import { useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import { Search, X } from "lucide-react";
import { useDebounce } from "@/hooks/useDebounce";
import type { LieuInput } from "@/lib/sorties/schema";
import { LIMITS, type SortieLieu } from "@/lib/sorties/types";
import { FIELD } from "./styles";

/** A place typed by hand has no id until the outing is saved. */
export const TYPED = "typed:";

export const toInput = (lieu: SortieLieu): LieuInput =>
  lieu.id.startsWith(TYPED) ? { nom: lieu.nom, ...(lieu.adresse && { adresse: lieu.adresse }) } : { ref: lieu.id };

interface PlacePickerProps {
  readonly label: string;
  readonly value: readonly SortieLieu[];
  readonly onChange: (lieux: SortieLieu[]) => void;
}

type Found = SortieLieu & { readonly genre: string };

/** Search over the bars, clubs and other addresses of the guide; what it does not know can be typed. */
export function PlacePicker({ label, value, onChange }: PlacePickerProps) {
  const t = useTranslations("sortie");
  const tGenres = useTranslations("genres");
  const id = useId();
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ query: string; places: readonly Found[] } | null>(null);
  const [active, setActive] = useState(-1);
  const debounced = useDebounce(query.trim(), 180);
  const searching = query.trim().length >= 2;
  const full = value.length >= LIMITS.lieux;

  useEffect(() => {
    if (debounced.length < 2) return;
    const controller = new AbortController();
    fetch(`/api/places?q=${encodeURIComponent(debounced)}`, { signal: controller.signal })
      .then((r) => r.json())
      .then((json) => setFound({ query: debounced, places: json.success ? json.data : [] }))
      .catch(() => {
        if (!controller.signal.aborted) setFound({ query: debounced, places: [] });
      });
    return () => controller.abort();
  }, [debounced]);

  const places = searching && found ? found.places.filter((p) => !value.some((v) => v.id === p.id)) : [];
  /* The last line always offers the text as typed. */
  const options = searching ? places.length + 1 : 0;

  function add(lieu: SortieLieu) {
    onChange([...value, lieu]);
    setQuery("");
    setActive(-1);
  }
  const addTyped = () =>
    add({
      id: `${TYPED}${Date.now()}`,
      nom: query.trim().slice(0, LIMITS.lieu),
      adresse: null,
      coordonnees: null,
      slug: null,
    });
  const pick = (i: number) => (i < places.length ? add(places[i]) : addTyped());

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (options === 0) return;
      e.preventDefault();
      setActive((a) => (a + (e.key === "ArrowDown" ? 1 : -1) + options) % options);
    }
    if (e.key === "Enter") {
      e.preventDefault(); // never sends the form from here
      if (options > 0 && (active >= 0 || found?.query === query.trim())) pick(Math.max(active, 0));
    }
    if (e.key === "Escape") setQuery("");
  }

  const optionClass = (i: number) =>
    `block w-full cursor-pointer border-l-4 px-3 py-2 text-left ${i === active ? "border-signal bg-secondary" : "border-transparent hover:bg-secondary"}`;

  return (
    <div>
      {value.length > 0 && (
        <ul className="mb-3 border-t border-border" data-testid="chosen-places">
          {value.map((lieu) => (
            <li key={lieu.id} className="flex items-center gap-3 border-b py-2">
              <div className="min-w-0 flex-1">
                <p className="font-display text-[1.75rem] font-extrabold leading-none">{lieu.nom}</p>
                {lieu.adresse && <p className="mt-0.5 text-muted-foreground">{lieu.adresse}</p>}
              </div>
              <button
                type="button"
                onClick={() => onChange(value.filter((v) => v.id !== lieu.id))}
                aria-label={t("remove_place", { name: lieu.nom })}
                className="grid size-11 shrink-0 place-items-center rounded-sm hover:bg-secondary"
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {full ? (
        <p className="text-muted-foreground">{t("places_full", { count: LIMITS.lieux })}</p>
      ) : (
        <>
          <label htmlFor={id} className={value.length > 0 ? "mb-1 block" : "sr-only"}>
            {value.length > 0 ? t("add_place") : label}
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-6 size-5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              id={id}
              type="text"
              role="combobox"
              aria-expanded={searching}
              aria-controls={`${id}-list`}
              aria-activedescendant={active >= 0 ? `${id}-${active}` : undefined}
              aria-autocomplete="list"
              autoComplete="off"
              enterKeyHint="search"
              maxLength={LIMITS.lieu}
              value={query}
              placeholder={t("place_placeholder")}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(-1);
              }}
              onKeyDown={handleKeyDown}
              className={`${FIELD} pl-10`}
            />
            {searching && (
              <ul
                id={`${id}-list`}
                role="listbox"
                aria-label={label}
                className="border-2 border-t-0 border-primary bg-background"
              >
                {places.map((lieu, i) => (
                  <li
                    key={lieu.id}
                    id={`${id}-${i}`}
                    role="option"
                    aria-selected={i === active}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => pick(i)}
                    className={optionClass(i)}
                  >
                    <span className="block font-display text-2xl font-extrabold leading-none">{lieu.nom}</span>
                    <span className="block text-muted-foreground">
                      {[tGenres(lieu.genre), lieu.adresse].filter(Boolean).join(", ")}
                    </span>
                  </li>
                ))}
                <li
                  id={`${id}-${places.length}`}
                  role="option"
                  aria-selected={active === places.length}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={addTyped}
                  className={`${optionClass(places.length)} min-h-11 ${places.length > 0 ? "border-t border-t-border" : ""}`}
                >
                  {t.rich("place_as_typed", { name: query.trim(), b: (text) => <strong>{text}</strong> })}
                </li>
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}
