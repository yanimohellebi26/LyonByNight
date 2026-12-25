"use client";

import { useLocale, useTranslations } from "next-intl";

interface NightStripProps {
  /** First and last day shown, as YYYY-MM-DD */
  readonly from: string;
  readonly days: number;
  readonly counts: ReadonlyMap<string, number>;
  /** The day in red, when it is one of those shown */
  readonly today: string;
}

/** Id of a day's section on the agenda page. */
export const dayAnchor = (date: string) => `jour-${date}`;

const DAY_MS = 86_400_000;

/** The days ahead, each with its number of events: a click goes to that day. */
export function NightStrip({ from, days, counts, today }: NightStripProps) {
  const t = useTranslations("events");
  const lang = useLocale() === "en" ? "en-GB" : "fr-FR";
  const max = Math.max(1, ...counts.values());

  return (
    <nav aria-label={t("by_day")} className="scrollbar-hide -mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
      <ol className="flex min-w-full items-end gap-1">
        {Array.from({ length: days }, (_, i) => {
          const date = new Date(Date.parse(`${from}T12:00:00Z`) + i * DAY_MS);
          const key = date.toISOString().slice(0, 10);
          const count = counts.get(key) ?? 0;
          const name = (options: Intl.DateTimeFormatOptions) =>
            date.toLocaleDateString(lang, { ...options, timeZone: "UTC" });
          const weekend = [0, 5, 6].includes(date.getUTCDay());
          const cell = (
            <>
              <span className="flex h-2 w-full items-end md:h-16" aria-hidden="true">
                <span
                  className={`w-full transition-colors ${key === today ? "bg-signal" : "bg-input group-hover:bg-primary"}`}
                  style={{ height: `${(count / max) * 100}%` }}
                />
              </span>
              <span
                className={`block border-t pt-1 font-display text-2xl font-extrabold md:text-3xl leading-none ${key === today ? "border-signal" : "border-input"}`}
                aria-hidden="true"
              >
                {date.getUTCDate()}
              </span>
              <span className={`block text-sm ${weekend ? "font-bold" : ""}`} aria-hidden="true">
                {name({ weekday: "short" }).replace(".", "")}
              </span>
            </>
          );
          return (
            <li key={key} className="min-w-9 flex-1 text-center">
              {count > 0 ? (
                <a
                  href={`#${dayAnchor(key)}`}
                  aria-label={t("day_events", { day: name({ weekday: "long", day: "numeric", month: "long" }), count })}
                  className="group block"
                >
                  {cell}
                </a>
              ) : (
                <span className="block text-muted-foreground">{cell}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
