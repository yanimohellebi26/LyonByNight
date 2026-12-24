"use client";

import { ExternalLink } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { ShareToGroupButton } from "@/components/groups/ShareToGroupButton";
import { Link } from "@/i18n/navigation";
import { formatHour, toAgenda } from "@/lib/utils/event-time";
import type { Evenement } from "@/types";

const TYPE_LABELS: Record<string, string> = {
  concert: "type_concert_single",
  dj_set: "type_dj_set_single",
  soiree_theme: "type_soiree_single",
  quiz: "type_quiz_single",
  cultural: "type_cultural_single",
  student: "type_student_single",
  erasmus: "type_erasmus_single",
  scientific: "type_scientific_single",
  theater: "type_theater_single",
  festival: "type_festival_single",
  expo: "type_expo_single",
  workshop: "type_workshop_single",
  sport: "type_sport_single",
};

interface EventLineProps {
  readonly event: Evenement;
  readonly className?: string;
}

export function EventLine({ event, className = "border-b last:border-b-0" }: EventLineProps) {
  const t = useTranslations("events");
  // Several sources only give the city: that says nothing in a guide to Lyon.
  const venue = event.lieu_nom && !/^lyon$/i.test(event.lieu_nom) ? event.lieu_nom : null;

  return (
    <li className={`grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 py-3 ${className}`}>
      <div className="min-w-0">
        <h3 className="font-display text-[1.6rem] font-extrabold leading-[1.05]">
          {event.url ? (
            <a
              href={event.url}
              target="_blank"
              rel="noopener noreferrer"
              className="decoration-signal decoration-[3px] underline-offset-4 hover:underline"
            >
              {event.titre}
              <ExternalLink
                className="ml-1.5 inline size-4 align-baseline text-muted-foreground"
                aria-label={t("view_original")}
              />
            </a>
          ) : (
            event.titre
          )}
        </h3>
        <p className="mt-0.5 text-[0.95rem] text-muted-foreground">
          {t(TYPE_LABELS[event.type] ?? "type_other_single")}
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
        {event.description && (
          <p className="mt-1 line-clamp-2 max-w-[65ch] text-[0.95rem]">{sentences(event.description)}</p>
        )}
      </div>
      <div className="flex items-start gap-3 text-right">
        {event.prix_entree && <span className="font-semibold">{event.prix_entree}</span>}
        <ShareToGroupButton
          evenementId={event.source !== "user" ? event._supabase_id : undefined}
          userEventId={event.source === "user" ? event._supabase_id : undefined}
        />
      </div>
    </li>
  );
}

/** The descriptions of the agenda often start without a capital. */
const sentences = (text: string) =>
  text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .join(" ");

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
          className={`border-t-2 border-primary ${showDates ? "mb-10 md:grid md:grid-cols-[13rem_minmax(0,1fr)] md:gap-x-8" : ""}`}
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
