"use client";

import { useId, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { addDays, formatDay, isDay } from "@/lib/calendar/paris";
import { LIMITS } from "@/lib/sorties/types";
import { CHOSEN, FIELD, UNCHOSEN } from "./styles";

interface DayPickerProps {
  /** Today in Lyon */
  readonly today: string;
  readonly value: readonly string[];
  readonly onChange: (days: string[]) => void;
}

/** Two weeks to tap, and a field for what comes later. Several days make a vote. */
export function DayPicker({ today, value, onChange }: DayPickerProps) {
  const t = useTranslations("sortie");
  const locale = useLocale();
  const otherId = useId();
  const [other, setOther] = useState("");
  const near = Array.from({ length: 14 }, (_, i) => addDays(today, i));
  const days = [...new Set([...near, ...value])].sort();
  const full = value.length >= LIMITS.dates;

  const toggle = (day: string) =>
    onChange(value.includes(day) ? value.filter((d) => d !== day) : full ? [...value] : [...value, day].sort());

  function addOther(day: string) {
    setOther(day);
    // A date being typed goes through years like 0202: only a real, near day is added.
    if (!isDay(day) || day < today || day > addDays(today, LIMITS.horizon) || value.includes(day) || full) return;
    onChange([...value, day].sort());
    setOther("");
  }

  return (
    <div>
      <div className="scrollbar-hide -mx-4 overflow-x-auto px-4 py-1 md:mx-0 md:px-0">
        <ol className="flex w-max gap-1.5 md:grid md:w-auto md:grid-cols-7" aria-label={t("days")}>
          {days.map((day) => {
            const picked = value.includes(day);
            const name = (options: Intl.DateTimeFormatOptions) => formatDay(day, locale, options);
            return (
              <li key={day}>
                <button
                  type="button"
                  aria-pressed={picked}
                  aria-label={name({ weekday: "long", day: "numeric", month: "long" })}
                  onClick={() => toggle(day)}
                  className={`grid h-[5.5rem] w-[3.6rem] md:h-[5.25rem] md:w-full content-center justify-items-center border transition-colors ${picked ? CHOSEN : UNCHOSEN}`}
                >
                  <span className="text-sm">
                    {day === today ? t("today_short") : name({ weekday: "short" }).replace(".", "")}
                  </span>
                  <span className="font-display text-[2.4rem] font-extrabold leading-[0.95]">{Number(day.slice(8))}</span>
                  <span className="text-sm">{name({ month: "short" })}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
        <label htmlFor={otherId}>{t("other_day")}</label>
        <input
          id={otherId}
          type="date"
          min={today}
          max={addDays(today, LIMITS.horizon)}
          value={other}
          onChange={(e) => addOther(e.target.value)}
          className={`${FIELD} max-w-44 text-base`}
        />
        <p className="w-full text-muted-foreground sm:w-auto" aria-live="polite">
          {full ? t("days_full", { count: LIMITS.dates }) : value.length > 1 ? t("days_vote", { count: value.length }) : t("days_hint")}
        </p>
      </div>
    </div>
  );
}
