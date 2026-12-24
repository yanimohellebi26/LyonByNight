"use client";

import { useLocale, useTranslations } from "next-intl";
import { formatDay } from "@/lib/calendar/paris";
import { fermetures } from "@/lib/sorties/fermeture";
import type { SortieLieu } from "@/lib/sorties/types";
import { formatHour } from "@/lib/utils/event-time";

interface ClosedNoteProps {
  readonly lieux: readonly SortieLieu[];
  readonly dates: readonly string[];
  readonly heure: string | null;
  readonly className?: string;
}

/** Says which places are closed on the days proposed. It warns, it never blocks: our hours can be wrong. */
export function ClosedNote({ lieux, dates, heure, className = "" }: ClosedNoteProps) {
  const t = useTranslations("sortie");
  const locale = useLocale();
  const closed = fermetures(lieux, dates, heure);
  return (
    <div role="status" data-testid="closed-note" className={closed.length > 0 ? className : ""}>
      {closed.length > 0 && (
        <ul className="border-l-4 border-signal pl-4">
          {closed.map(({ nom, date, heure: hour }) => {
            const day = formatDay(date, locale, { weekday: "long", day: "numeric", month: "long" });
            return (
              <li key={`${nom}-${date}`}>
                {hour
                  ? t("closed_hour", { name: nom, day, hour: formatHour(hour, locale) })
                  : t("closed_day", { name: nom, day })}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
