"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Check } from "lucide-react";
import { LieuRowSkeletons } from "@/components/cards/LieuRow";
import { Button } from "@/components/ui/button";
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
  readonly onNext: () => void;
  readonly onBack: () => void;
}

interface PickProps {
  readonly name: string;
  readonly detail: string;
  readonly picked: boolean;
  readonly onToggle: () => void;
  readonly testId: string;
}

function Pick({ name, detail, picked, onToggle, testId }: PickProps) {
  return (
    <button
      type="button"
      data-testid={testId}
      aria-pressed={picked}
      onClick={onToggle}
      className="flex w-full items-center gap-4 border-b py-3 text-left hover:bg-secondary"
    >
      <span
        aria-hidden="true"
        className={`ml-1 grid size-6 shrink-0 place-items-center rounded-sm border-2 ${
          picked ? "border-signal bg-signal text-signal-foreground" : "border-input"
        }`}
      >
        {picked && <Check className="size-4" strokeWidth={3} />}
      </span>
      <span className="min-w-0">
        <span data-testid="name" className="block font-display text-2xl font-extrabold leading-none">
          {name}
        </span>
        <span className="mt-1 block text-[0.95rem] text-muted-foreground">{detail}</span>
      </span>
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
        const venues = rawVenues.map((l) => translateLieu(l, locale));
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
          <h2 className="mb-3 text-3xl">{t("venues")}</h2>
          <div className="border-t-2 border-primary">
            {found.venues.map((l) => (
              <Pick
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
              />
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
