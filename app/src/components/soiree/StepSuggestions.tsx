"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Check } from "lucide-react";
import { LieuRowSkeletons } from "@/components/cards/LieuRow";
import { NightBar } from "@/components/night/NightBar";
import { Button } from "@/components/ui/button";
import { orderStops } from "@/lib/geo/route";
import type { VibeKey } from "@/lib/soiree/vibes";
import { formatHour } from "@/lib/utils/event-time";
import { cityOf, drinkPrice, rating, streetOf } from "@/lib/utils/lieu-line";
import { translateEvent, translateLieu } from "@/lib/utils/translations";
import type { Evenement, Lieu } from "@/types";

interface StepSuggestionsProps {
  readonly date: string;
  readonly vibes: readonly VibeKey[];
  readonly selectedVenues: readonly Lieu[];
  readonly onSelectedVenuesChange: (venues: Lieu[]) => void;
  readonly selectedEvents: readonly Evenement[];
  readonly onSelectedEventsChange: (events: Evenement[]) => void;
  /** The venue under the pointer, named on the plan */
  readonly onActive: (id: string | null) => void;
  readonly onNext: () => void;
  readonly onBack: () => void;
}

interface PickProps {
  readonly name: string;
  readonly detail: string;
  readonly picked: boolean;
  /** Place on the route drawn on the plan */
  readonly stop?: number;
  readonly onToggle: () => void;
  readonly onActive?: (active: boolean) => void;
  readonly testId: string;
  readonly children?: React.ReactNode;
}

function Pick({ name, detail, picked, stop, onToggle, onActive, testId, children }: PickProps) {
  return (
    <button
      type="button"
      onMouseEnter={() => onActive?.(true)}
      onMouseLeave={() => onActive?.(false)}
      onFocus={() => onActive?.(true)}
      onBlur={() => onActive?.(false)}
      data-testid={testId}
      aria-pressed={picked}
      onClick={onToggle}
      className="flex w-full items-center gap-4 border-b py-3 text-left hover:bg-card"
    >
      <span
        aria-hidden="true"
        className={`ml-1 grid size-9 shrink-0 place-items-center border-2 font-bold ${stop ? "rounded-full" : "rounded-sm"} ${
          picked ? "border-signal bg-signal text-signal-foreground" : "border-input"
        }`}
      >
        {picked && (stop ?? <Check className="size-5" strokeWidth={3} />)}
      </span>
      <span className="min-w-0 flex-1">
        <span data-testid="name" className="block font-display text-[1.75rem] font-extrabold leading-none">
          {name}
        </span>
        <span className="mt-1 block text-[0.95rem] text-muted-foreground">{detail}</span>
      </span>
      {children}
    </button>
  );
}

const toggled = <T extends { id: string }>(list: readonly T[], item: T): T[] =>
  list.some((x) => x.id === item.id) ? list.filter((x) => x.id !== item.id) : [...list, item];

const load = <T,>(url: string): Promise<T[]> =>
  fetch(url)
    .then((r) => r.json())
    .then((json) => (json.success ? json.data.slice(0, 5) : []));

export function StepSuggestions({
  date,
  vibes,
  selectedVenues,
  onSelectedVenuesChange,
  selectedEvents,
  onSelectedEventsChange,
  onActive,
  onNext,
  onBack,
}: StepSuggestionsProps) {
  const t = useTranslations("soiree");
  const tEvents = useTranslations("events");
  const locale = useLocale();
  const [found, setFound] = useState<{ venues: Lieu[]; events: Evenement[] } | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([load<Lieu>(`/api/search?vibes=${vibes.join(",")}`), load<Evenement>(`/api/events?date=${date}`)])
      .catch((err): [Lieu[], Evenement[]] => {
        console.error("Failed to fetch suggestions:", err);
        return [[], []];
      })
      .then(([rawVenues, rawEvents]) => {
        if (cancelled) return;
        const venues = orderStops(rawVenues.map((l) => translateLieu(l, locale)));
        setFound({ venues, events: rawEvents.map((e) => translateEvent(e, locale)) });
        // Start from the whole list: the visitor removes what they do not want.
        if (selectedVenues.length === 0) onSelectedVenuesChange(venues);
      });
    return () => {
      cancelled = true;
    };
    // Only fetch on mount / when vibes or date change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, vibes]);

  const day = new Date(`${date}T12:00:00Z`).getUTCDay();
  const closed = <span className="text-[0.95rem] font-semibold">{t("closed_that_day")}</span>;

  if (!found) {
    return (
      <div role="status">
        <p className="mb-4">{t("searching")}</p>
        <LieuRowSkeletons count={5} />
      </div>
    );
  }

  if (found.venues.length === 0 && found.events.length === 0) {
    return (
      <div>
        <p className="mb-4">{t("no_results")}</p>
        <Button variant="outline" size="lg" onClick={onBack}>
          {t("back")}
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {found.venues.length > 0 && (
        <section>
          <h2 className="text-3xl">{t("venues")}</h2>
          <p className="mb-3 mt-1 text-muted-foreground">{t("venues_note")}</p>
          <div className="border-t-2 border-primary">
            {found.venues.map((l) => (
              <Pick
                stop={selectedVenues.findIndex((v) => v.id === l.id) + 1}
                onActive={(active) => onActive(active ? l.id : null)}
                key={l.id}
                testId="venue-suggestion"
                name={l.nom}
                detail={[
                  [streetOf(l.adresse), cityOf(l.arrondissement)].filter(Boolean).join(", "),
                  l.prix.fourchette,
                  drinkPrice(l.prix, locale),
                  l.note !== null && `${rating(l.note, locale)}/5`,
                ]
                  .filter(Boolean)
                  .join(", ")}
                picked={selectedVenues.some((v) => v.id === l.id)}
                onToggle={() => onSelectedVenuesChange(toggled(selectedVenues, l))}
              >
                <NightBar horaires={l.horaires} day={day} fallback={closed} className="hidden w-36 shrink-0 sm:block" />
              </Pick>
            ))}
          </div>
        </section>
      )}

      {found.events.length > 0 && (
        <section>
          <h2 className="mb-3 text-3xl">{t("events")}</h2>
          <div className="border-t-2 border-primary">
            {found.events.map((e) => (
              <Pick
                key={e.id}
                testId="event-suggestion"
                name={e.titre}
                detail={[e.heure_debut ? formatHour(e.heure_debut, locale) : tEvents("time_unknown"), e.lieu_nom]
                  .filter(Boolean)
                  .join(", ")}
                picked={selectedEvents.some((x) => x.id === e.id)}
                onToggle={() => onSelectedEventsChange(toggled(selectedEvents, e))}
              />
            ))}
          </div>
        </section>
      )}

      <div className="flex gap-3">
        <Button size="lg" disabled={selectedVenues.length === 0 && selectedEvents.length === 0} onClick={onNext}>
          {t("next")}
        </Button>
        <Button variant="outline" size="lg" onClick={onBack}>
          {t("back")}
        </Button>
      </div>
    </div>
  );
}
