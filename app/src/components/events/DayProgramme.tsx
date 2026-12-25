"use client";

import { useLocale, useTranslations } from "next-intl";
import { EventLine } from "@/components/events/Agenda";
import { dayAnchor } from "@/components/events/NightStrip";
import { formatHour, type AgendaDay } from "@/lib/utils/event-time";
import type { Evenement } from "@/types";

interface DayProgrammeProps {
  readonly day: AgendaDay<Evenement>;
  /** "Aujourd'hui", "Demain", or null for the other days */
  readonly near: string | null;
}

type Slot = AgendaDay<Evenement>["slots"][number];

/** From six in the evening on, an event belongs to the night. */
const isEvening = (hour: string) => Number(hour.split(":")[0]) >= 18;

/** One day of the agenda: its number in large type, the evening on a night sheet, the rest below. */
export function DayProgramme({ day, near }: DayProgrammeProps) {
  const t = useTranslations("events");
  const locale = useLocale();
  const date = new Date(`${day.date}T12:00:00Z`);
  const part = (options: Intl.DateTimeFormatOptions) =>
    date.toLocaleDateString(locale === "en" ? "en-GB" : "fr-FR", { ...options, timeZone: "UTC" });

  const evening = day.slots.filter((s) => s.hour !== null && isEvening(s.hour));
  const daytime = day.slots.filter((s) => s.hour !== null && !isEvening(s.hour));
  const untimed = day.slots.filter((s) => s.hour === null).flatMap((s) => s.events);

  const timed = (slots: readonly Slot[], title: string, className = "") =>
    slots.length > 0 && (
      <div className={className}>
        {/* On a phone the hours, and the night sheet, say enough. */}
        <h3 className="text-lg font-semibold max-md:sr-only">{title}</h3>
        {slots.map(({ hour, events }) => (
          <div key={hour} className="mt-2 items-baseline gap-x-4 first-of-type:mt-0 sm:mt-0 sm:grid sm:grid-cols-[8rem_minmax(0,1fr)]">
            <p className="font-display text-3xl font-extrabold leading-none sm:text-5xl">{formatHour(hour!, locale)}</p>
            <ul>
              {events.map((event) => (
                <EventLine key={event.id} event={event} />
              ))}
            </ul>
          </div>
        ))}
      </div>
    );

  return (
    <section
      id={dayAnchor(day.date)}
      className="scroll-mt-16 border-t border-border py-3.5 md:grid md:py-6 md:grid-cols-[11rem_minmax(0,1fr)] md:gap-x-8 lg:grid-cols-[15rem_minmax(0,1fr)]"
    >
      <h2 className="mb-2.5 flex items-end gap-3 md:mb-5 md:sticky md:top-20 md:block md:self-start">
        <span className="text-5xl leading-[0.85] md:leading-[0.8] md:text-[8.5rem] lg:text-[10rem]">{date.getUTCDate()}</span>
        <span className="block font-sans text-lg font-normal leading-tight md:mt-4 md:leading-snug">
          <span
            className={`block first-letter:uppercase ${near ? "w-fit bg-signal px-1.5 font-bold text-signal-foreground" : "font-bold"}`}
          >
            {near ?? part({ weekday: "long" })}
          </span>
          <span className="block text-muted-foreground first-letter:uppercase">
            {part(near ? { weekday: "long" } : { month: "long" })}
          </span>
        </span>
      </h2>

      <div className="min-w-0 space-y-6">
        {timed(evening, t("evening"), "night rounded-xl px-4 pb-2 pt-1.5 md:pt-4 sm:px-6")}
        {timed(daytime, t("daytime"))}
        {untimed.length > 0 && (
          <div>
            <h3 className="text-muted-foreground">{t("unknown_times")}</h3>
            <ul className="mt-2 border-t lg:grid lg:grid-cols-2 lg:gap-x-10">
              {untimed.map((event) => (
                <EventLine key={event.id} event={event} className="border-b" />
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
