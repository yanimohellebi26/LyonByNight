"use client";

import { useLocale, useTranslations } from "next-intl";
import { formatHour } from "@/lib/utils/event-time";
import { CHOSEN, FIELD, UNCHOSEN } from "./styles";

const USUAL = ["18:00", "19:00", "20:00", "21:00", "22:00"] as const;

interface HourPickerProps {
  readonly value: string | null;
  readonly onChange: (hour: string | null) => void;
}

/** One tap for the usual hours, any other in the field, or none yet. */
export function HourPicker({ value, onChange }: HourPickerProps) {
  const t = useTranslations("sortie");
  const locale = useLocale();
  const option = (hour: string | null, label: string) => (
    <button
      key={label}
      type="button"
      aria-pressed={value === hour}
      onClick={() => onChange(hour)}
      className={`min-h-12 border px-2 text-lg transition-colors sm:px-4 ${value === hour ? `${CHOSEN} font-semibold` : UNCHOSEN}`}
    >
      {label}
    </button>
  );

  return (
    <div role="group" aria-label={t("hour")} className="grid grid-cols-10 gap-1.5 sm:flex sm:flex-wrap [&>button]:col-span-2">
      {USUAL.map((hour) => option(hour, formatHour(hour, locale)))}
      <input
        type="time"
        aria-label={t("other_hour")}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value || null)}
        className={`${FIELD} col-span-5 sm:w-32`}
      />
      <span className="col-span-5 grid sm:contents">{option(null, t("hour_unknown"))}</span>
    </div>
  );
}
