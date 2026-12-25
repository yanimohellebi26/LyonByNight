"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Check } from "lucide-react";
import { HoursBar } from "@/components/guide/Hours";
import { PlaceRowSkeletons } from "@/components/guide/PlaceRow";
import { useLabels } from "@/components/guide/useLabels";
import { Button } from "@/components/ui/button";
import { isEve, isHoliday } from "@/lib/guide/hours";
import { hourText, isEveningEvent, orderEvening, startOf, timesOf } from "@/lib/soiree/plan";
import type { VibeKey } from "@/lib/soiree/vibes";
import { formatHour } from "@/lib/utils/event-time";
import { placeLine } from "@/lib/guide/line";
import type { Evenement } from "@/types";
import type { LieuListe } from "@/types/guide";

interface StepSuggestionsProps {
  readonly date: string;
  readonly vibes: readonly VibeKey[];
  readonly selectedVenues: readonly LieuListe[];
  readonly onSelectedVenuesChange: (venues: LieuListe[]) => void;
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
    .then((json) => (json.success ? json.data : []));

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
  const labels = useLabels();
  const [found, setFound] = useState<{ venues: LieuListe[]; events: Evenement[] } | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      load<LieuListe>(`/api/soiree?vibes=${vibes.join(",")}&date=${date}`),
      load<Evenement>(`/api/events?date=${date}`),
    ])
      .catch((err): [LieuListe[], Evenement[]] => {
        console.error("Failed to fetch suggestions:", err);
        return [[], []];
      })
      .then(([rawVenues, rawEvents]) => {
        if (cancelled) return;
        const venues = orderEvening(rawVenues, date, startOf(date));
        setFound({ venues, events: rawEvents.filter(isEveningEvent).slice(0, 5) });
        // Start from the whole list: the visitor removes what they do not want.
        if (selectedVenues.length === 0) onSelectedVenuesChange(venues);
      });
    return () => {
      cancelled = true;
    };
    // Only fetch on mount / when vibes or date change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, vibes]);

  /** 0 = Monday */
  const day = (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7;

  const times = new Map(timesOf(selectedVenues, date, startOf(date)).map((at, i) => [selectedVenues[i].id, at]));
  /** "vers 21 h", or why the time is in doubt */
  const when = (l: LieuListe) => {
    const at = times.get(l.id);
    if (at === undefined) return null;
    return at === null ? t("closed_then") : t("around", { time: formatHour(hourText(at), locale) });
  };

  if (!found) {
    return (
      <div role="status">
        <p className="mb-4">{t("searching")}</p>
        <PlaceRowSkeletons count={5} />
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
          {(isEve(date) || isHoliday(date)) && <p className="mb-3 border-l-4 border-signal pl-3">{t("date_doubt")}</p>}
          <div className="border-t border-border">
            {found.venues.map((l) => (
              <Pick
                stop={selectedVenues.findIndex((v) => v.id === l.id) + 1}
                onActive={(active) => onActive(active ? l.id : null)}
                key={l.id}
                testId="venue-suggestion"
                name={l.nom}
                detail={[when(l), labels.kind(l), placeLine(l), labels.price(l), !l.ouvertures ? t("hours_unknown") : l.horaires_a_verifier && t("hours_disputed")]
                  .filter(Boolean)
                  .join(", ")}
                picked={selectedVenues.some((v) => v.id === l.id)}
                onToggle={() => onSelectedVenuesChange(toggled(selectedVenues, l))}
              >
                <HoursBar lieu={l} day={day} className="hidden w-36 shrink-0 sm:block" />
              </Pick>
            ))}
          </div>
        </section>
      )}

      {found.events.length > 0 && (
        <section>
          <h2 className="mb-3 text-3xl">{t("events")}</h2>
          <div className="border-t border-border">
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
