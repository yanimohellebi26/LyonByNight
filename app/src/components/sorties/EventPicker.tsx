"use client";

import { useEffect, useId, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Search } from "lucide-react";
import { useDebounce } from "@/hooks/useDebounce";
import { formatDay } from "@/lib/calendar/paris";
import { isCityName } from "@/lib/sorties/calendrier";
import { formatHour } from "@/lib/utils/event-time";
import { translateEvent } from "@/lib/utils/translations";
import type { Evenement } from "@/types";
import { FIELD } from "./styles";

interface EventPickerProps {
  readonly today: string;
  readonly onPick: (event: Evenement) => void;
}

const SHOWN = 6;

/** The next events of the agenda, or those matching a search. */
export function EventPicker({ today, onPick }: EventPickerProps) {
  const t = useTranslations("sortie");
  const locale = useLocale();
  const id = useId();
  const [query, setQuery] = useState("");
  const [events, setEvents] = useState<readonly Evenement[] | null>(null);
  const debounced = useDebounce(query.trim(), 200);

  useEffect(() => {
    const controller = new AbortController();
    const params = debounced.length >= 2 ? `q=${encodeURIComponent(debounced)}` : "period=month";
    fetch(`/api/events?${params}`, { signal: controller.signal })
      .then((r) => r.json())
      .then((json) => {
        const list = (json.success ? json.data : []) as Evenement[];
        setEvents(list.filter((e) => e.date >= today).map((e) => translateEvent(e, locale)));
      })
      .catch(() => {
        if (!controller.signal.aborted) setEvents([]);
      });
    return () => controller.abort();
  }, [debounced, locale, today]);

  return (
    <div>
      <label htmlFor={id} className="sr-only">
        {t("event_search")}
      </label>
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <input
          id={id}
          type="search"
          autoComplete="off"
          value={query}
          placeholder={t("event_placeholder")}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
          className={`${FIELD} pl-10`}
        />
      </div>
      {/* Six lines kept free while loading, so that the days below do not jump. */}
      <ul className={events === null ? "min-h-[24rem]" : ""} aria-busy={events === null} data-testid="event-choices">
        {events?.slice(0, SHOWN).map((event) => (
          <li key={event.id} className="border-b">
            <button
              type="button"
              onClick={() => onPick(event)}
              className="grid w-full grid-cols-[3.2rem_minmax(0,1fr)] items-center gap-3 py-2 text-left hover:bg-card"
            >
              <span className="text-center leading-none">
                <span className="block font-display text-[2rem] font-extrabold leading-[0.9]">{Number(event.date.slice(8))}</span>
                <span className="text-sm">{formatDay(event.date, locale, { month: "short" })}</span>
              </span>
              <span className="min-w-0">
                <span className="line-clamp-2 font-display text-2xl font-extrabold leading-none">{event.titre}</span>
                <span className="mt-0.5 block truncate text-muted-foreground">
                  {[
                    event.heure_debut && formatHour(event.heure_debut, locale),
                    event.lieu_nom && !isCityName(event.lieu_nom) && event.lieu_nom,
                  ]
                    .filter(Boolean)
                    .join(", ") || formatDay(event.date, locale, { weekday: "long" })}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {events?.length === 0 && <p className="py-3">{t("no_event")}</p>}
      {events && events.length > SHOWN && <p className="pt-2 text-muted-foreground">{t("event_more")}</p>}
    </div>
  );
}
