"use client";

import { useLocale, useTranslations } from "next-intl";
import { EventDetails } from "@/components/agenda/EventDetails";
import { AddToCalendar } from "@/components/events/AddToCalendar";
import { ShareToGroupButton } from "@/components/groups/ShareToGroupButton";
import { PlacePicture } from "@/components/guide/PlacePicture";
import { Link } from "@/i18n/navigation";
import { eventPrice, formatHour, sentences, toAgenda } from "@/lib/utils/event-time";
import { EVENT_TYPE_LABELS } from "@/lib/utils/event-types";
import type { Evenement } from "@/types";

interface EventLineProps {
  readonly event: Evenement;
  readonly className?: string;
}

export function EventLine({ event, className = "border-b last:border-b-0" }: EventLineProps) {
  const t = useTranslations("events");
  const locale = useLocale();
  // Several sources only give the city: that says nothing in a guide to Lyon.
  const venue = event.lieu_nom && !/^lyon$/i.test(event.lieu_nom) ? event.lieu_nom : null;

  return (
    <li
      className={`grid gap-x-4 py-3 ${event.photo ? "grid-cols-[4.5rem_minmax(0,1fr)_auto] sm:grid-cols-[7rem_minmax(0,1fr)_auto]" : "grid-cols-[minmax(0,1fr)_auto]"} ${className}`}
    >
      {event.photo && (
        <PlacePicture
          photo={event.photo}
          univers="culture"
          sizes="7rem"
          className="aspect-square rounded-lg sm:aspect-[4/3]"
        />
      )}
      <div className="min-w-0">
        <h3 className="font-display text-[1.6rem] font-extrabold leading-[1.05]">
          <Link
            href={`/evenement/${encodeURIComponent(event.id)}`}
            className="decoration-signal decoration-[3px] underline-offset-4 hover:underline"
          >
            {event.titre}
          </Link>
        </h3>
        <p className="mt-0.5 text-[0.95rem] text-muted-foreground">
          {t(EVENT_TYPE_LABELS[event.type] ?? "type_other_single")}
          {venue && (
            <>
              {", "}
              {event.lieu_id ? (
                <Link href={`/lieu/${event.lieu_id}`} className="underline underline-offset-2 hover:text-foreground">
                  {venue}
                </Link>
              ) : (
                venue
              )}
            </>
          )}
          {event.artiste && <>, {event.artiste}</>}
        </p>
        <EventDetails event={event} />
        {event.description && (
          <p className="mt-1 line-clamp-2 max-w-[65ch] text-[0.95rem]">{sentences(event.description)}</p>
        )}
      </div>
      <div className="-my-1.5 flex items-start gap-1 text-right">
        {event.prix_entree && <span className="mr-1 py-2 font-semibold">{eventPrice(event.prix_entree, locale)}</span>}
        <AddToCalendar event={event} compact />
        <ShareToGroupButton
          evenementId={event.source !== "user" ? event._supabase_id : undefined}
          userEventId={event.source === "user" ? event._supabase_id : undefined}
        />
      </div>
    </li>
  );
}

interface AgendaProps {
  readonly events: readonly Evenement[];
  /** Today, as YYYY-MM-DD, to name today and tomorrow */
  readonly today: string;
  readonly showDates?: boolean;
}

/** Events by day, then by hour. Those whose source gives no hour close the day, and say so. */
export function Agenda({ events, today, showDates = true }: AgendaProps) {
  const t = useTranslations("events");
  const locale = useLocale();
  const tomorrow = new Date(Date.parse(today) + 86_400_000).toISOString().slice(0, 10);

  function dayName(date: string): string {
    if (date === today) return t("today");
    if (date === tomorrow) return t("tomorrow");
    return new Date(`${date}T12:00:00Z`).toLocaleDateString(locale === "en" ? "en-GB" : "fr-FR", {
      weekday: "long",
      timeZone: "UTC",
    });
  }
  const dayNumber = (date: string) =>
    new Date(`${date}T12:00:00Z`).toLocaleDateString(locale === "en" ? "en-GB" : "fr-FR", {
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    });

  return (
    <div>
      {toAgenda(events).map(({ date, slots }) => (
        <section
          key={date}
          className={`border-t border-border ${showDates ? "mb-10 md:grid md:grid-cols-[13rem_minmax(0,1fr)] md:gap-x-8" : ""}`}
        >
          {showDates && (
            <h2 className="bg-background py-3 text-3xl md:sticky md:top-16 md:self-start">
              <span className="block first-letter:uppercase">{dayName(date)}</span>
              <span className="block font-sans text-base font-normal text-muted-foreground">{dayNumber(date)}</span>
            </h2>
          )}
          <div>
            {slots.map(({ hour, events: list }) => (
              <div key={hour ?? "unknown"} className="border-b sm:grid sm:grid-cols-[6.5rem_minmax(0,1fr)] sm:gap-x-4">
                <p
                  className={`pt-3.5 ${hour ? "text-xl font-bold tabular-nums" : "text-sm leading-tight text-muted-foreground"}`}
                >
                  {hour ? formatHour(hour, locale) : t("time_unknown")}
                </p>
                <ul>
                  {list.map((event) => (
                    <EventLine key={event.id} event={event} />
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
