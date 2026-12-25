"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useWeekMinute } from "@/hooks/useWeekMinute";
import { DAY, openParts, holidayAt, openStatus, rangesOfDay } from "@/lib/guide/hours";
import { clock, isEvening, weekday } from "@/lib/guide/line";
import type { Lieu, Ouverture } from "@/types/guide";

type Place = Pick<Lieu, "univers" | "ouvertures">;

/** The stretch drawn: 18:00 to 06:00 for a night out, 06:00 to 06:00 for the rest. */
const stretch = (lieu: Place) => (isEvening(lieu) ? [18 * 60, 30 * 60] : [6 * 60, 30 * 60]);
/** Before six in the morning, it is still the day before. */
const dayOf = (minute: number) => (Math.floor((minute - 6 * 60) / DAY) + 7) % 7;

const percent = (n: number) => `${(n * 100).toFixed(2)}%`;

function Track({
  lieu,
  day,
  now,
  className,
}: {
  readonly lieu: Place;
  readonly day: number;
  /** Minute of the week, drawn in red when it falls on this day */
  readonly now?: number | null;
  readonly className: string;
}) {
  const [from, to] = stretch(lieu);
  const at = now == null ? -1 : (((now - day * DAY + 7 * DAY) % (7 * DAY)) - from) / (to - from);
  return (
    <span className={`relative block bg-secondary ${className}`} aria-hidden="true">
      {/* Midnight */}
      <span className="absolute inset-y-0 w-px bg-input" style={{ left: percent((DAY - from) / (to - from)) }} />
      {openParts(lieu.ouvertures ?? [], day, from, to).map((part) => (
        <span
          key={part.from}
          className="absolute inset-y-0 bg-primary"
          style={{ left: percent(part.from), width: percent(part.to - part.from) }}
        />
      ))}
      {at >= 0 && at <= 1 && (
        <span className="absolute -inset-y-1 w-[3px] -translate-x-1/2 bg-signal" style={{ left: percent(at) }} />
      )}
    </span>
  );
}

function useRanges() {
  const t = useTranslations("guide");
  const locale = useLocale();
  return (ranges: readonly Ouverture[]) =>
    ranges
      .map(([a, b]) => (b - a >= DAY ? t("all_day") : t("from_to", { from: clock(a, locale), to: clock(b, locale) })))
      .join(", ");
}

/** Today's hours as a line, the present in red. Nothing when they are not known. */
export function HoursBar({
  lieu,
  day,
  className = "",
}: {
  readonly lieu: Place;
  /** 0 = Monday; today when left out */
  readonly day?: number;
  readonly className?: string;
}) {
  const t = useTranslations("guide");
  const now = useWeekMinute();
  const text = useRanges();
  if (!now || !lieu.ouvertures) return null;
  const today = dayOf(now.minute);
  const shown = day ?? today;
  const ranges = rangesOfDay(lieu.ouvertures, shown);
  // Today, the line above already says when it opens next.
  if (ranges.length === 0 && day === undefined) return null;
  if (ranges.length === 0) return <span className={`block text-sm ${className}`}>{t("closed_that_day")}</span>;

  return (
    <span className={`block ${className}`} data-testid="hours-bar">
      <Track lieu={lieu} day={shown} now={shown === today ? now.minute : null} className="h-2.5" />
      <span className="mt-1 block text-sm">{text(ranges)}</span>
    </span>
  );
}

/** "Ouvert jusqu'à 2 h", "ferme à 19 h", "ouvre jeudi à 18 h". */
export function OpenState({
  lieu,
  className = "",
}: {
  readonly lieu: Place & Partial<Pick<Lieu, "horaires_a_verifier">>;
  readonly className?: string;
}) {
  const t = useTranslations("guide");
  const locale = useLocale();
  const now = useWeekMinute();
  // The server does not have the visitor's clock: the line is kept free, or the page would jump.
  if (!now) return <span className={`inline-block ${className}`} aria-hidden="true">&nbsp;</span>;
  const status = openStatus(lieu.ouvertures, now.minute);
  // The hours of an ordinary week do not hold on the eves of Christmas and New Year.
  const today = Math.floor(now.minute / DAY);
  const doubtful =
    now.eve && status.state !== "unknown" && (status.state !== "closed" || Math.floor(status.from / DAY) === today);

  let text: string;
  if (status.state === "unknown") text = t(lieu.horaires_a_verifier ? "state_check" : "state_unknown");
  else if (now.holiday) text = t("state_holiday");
  else if (status.state === "closed") {
    const sameDay = Math.floor(status.from / DAY) === Math.floor(now.minute / DAY) && status.from > now.minute;
    const day = weekday(Math.floor(status.from / DAY), locale);
    text = holidayAt(status.from, now.minute, now.date)
      ? t("state_opens_holiday", { day })
      : sameDay
      ? t("state_opens", { time: clock(status.from, locale) })
      : t("state_opens_day", {
          day,
          time: clock(status.from, locale),
        });
  } else if (status.until === null) text = t("state_always");
  else text = t(status.state === "open" ? "state_open" : "state_closing", { time: clock(status.until, locale) });

  const disputed = lieu.horaires_a_verifier && status.state !== "unknown";
  if (doubtful) text = t("state_eve", { state: text });
  else if (disputed && !now.holiday) text = t("state_disputed", { state: text });

  const lit = !now.holiday && !doubtful && !disputed && (status.state === "open" || status.state === "closing");
  return (
    <span
      data-testid="open-state"
      className={`inline-flex items-baseline gap-1.5 ${lit ? "font-semibold" : "text-muted-foreground"} ${className}`}
    >
      {lit && <span className="size-2 shrink-0 rounded-full bg-signal" aria-hidden="true" />}
      {text}
    </span>
  );
}

/** The seven days of a place, one under the other; on a phone today alone, the rest on demand. */
export function HoursWeek({ lieu }: { readonly lieu: Place }) {
  const [whole, setWhole] = useState(false);
  const t = useTranslations("guide");
  const locale = useLocale();
  const now = useWeekMinute();
  const text = useRanges();
  const [from, to] = stretch(lieu);
  const marks = Array.from({ length: 5 }, (_, i) => from + ((to - from) * i) / 4);

  return (
    <>
      <table className="w-full border-collapse" data-testid="hours-week">
        <caption className="sr-only">{t("hours")}</caption>
        <thead aria-hidden="true">
          <tr className="text-sm text-muted-foreground">
            <td className="w-12" />
            <td className="pb-1.5">
              <span className="flex justify-between">
                {marks.map((m, i) => (
                  <span
                    key={m}
                    className={`w-0 whitespace-nowrap first:w-auto last:w-auto ${i % 2 ? "invisible sm:visible" : ""}`}
                  >
                    <span className={m === from || m === to ? "" : "inline-block -translate-x-1/2"}>
                      {clock(m, locale)}
                    </span>
                  </span>
                ))}
              </span>
            </td>
            <td className="w-28 sm:w-36" />
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: 7 }, (_, day) => {
            const ranges = rangesOfDay(lieu.ouvertures ?? [], day);
            const today = now !== null && dayOf(now.minute) === day;
            return (
              <tr
                key={day}
                aria-current={today ? "date" : undefined}
                // Until the visitor's clock is read, one empty line holds the place of today's.
                className={`${today ? "font-bold" : "text-muted-foreground"} ${
                  whole || today ? "" : now === null && day === 0 ? "max-md:invisible" : "max-md:hidden"
                }`}
              >
                <th scope="row" className="py-1 text-left font-[inherit] first-letter:uppercase">
                  <abbr title={weekday(day, locale)} className="no-underline">
                    {weekday(day, locale, "short").replace(".", "")}
                  </abbr>
                </th>
                <td className="py-1">
                  <Track lieu={lieu} day={day} now={today ? now.minute : null} className="h-4" />
                </td>
                <td className="py-1 pl-3 text-right text-[0.95rem] tabular-nums">
                  {ranges.length > 0 ? text(ranges) : t("closed")}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!whole && (
        <button
          type="button"
          onClick={() => setWhole(true)}
          className="min-h-11 font-semibold underline decoration-signal decoration-[3px] underline-offset-4 md:hidden"
        >
          {t("whole_week")}
        </button>
      )}
    </>
  );
}
