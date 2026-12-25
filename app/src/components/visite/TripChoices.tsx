"use client";

import { useLocale, useTranslations } from "next-intl";
import { Check, ChevronDown } from "lucide-react";
import { formatDay } from "@/lib/calendar/paris";
import { DEFAULTS } from "@/lib/visite/address";
import { DURATIONS, PACES, THEMES, type Choices, type Duration, type Wish } from "@/lib/visite/types";
import { STARTS } from "@/lib/visite/zones";

interface TripChoicesProps {
  readonly choices: Choices;
  readonly today: string;
  readonly onChange: (next: Partial<Choices>) => void;
  /** Pace, date, start and student rate, folded on a phone */
  readonly settings: boolean;
  readonly onSettings: (open: boolean) => void;
}

/** Joined options, one chosen: arrow keys move between them. */
function Segments<T extends string>({
  name,
  legend,
  options,
  value,
  onChange,
}: {
  readonly name: string;
  readonly legend: string;
  readonly options: readonly { readonly value: T; readonly label: string; readonly detail?: string }[];
  readonly value: T;
  readonly onChange: (value: T) => void;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-lg font-semibold">{legend}</legend>
      <div className="flex rounded-sm border border-input">
        {options.map((o) => (
          <label
            key={o.value}
            className={`relative flex min-h-12 flex-auto cursor-pointer flex-col items-center justify-center border-r border-input px-1.5 py-1.5 text-center leading-tight transition-colors last:border-r-0 has-focus-visible:z-10 has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring ${
              value === o.value ? "bg-signal font-semibold text-signal-foreground" : "hover:bg-secondary"
            }`}
          >
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
              className="sr-only"
            />
            {o.label}
            {o.detail && <span className="text-sm font-normal">{o.detail}</span>}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const FIELD = "h-11 w-full rounded-sm border border-input bg-card px-3 text-base";

/** Three questions on one screen; the trip follows each answer. */
export function TripChoices({ choices, today, onChange, settings, onSettings }: TripChoicesProps) {
  const t = useTranslations("visiter");
  const locale = useLocale();
  // What is folded is still said.
  const set = [
    choices.pace !== DEFAULTS.pace && t(`pace_${choices.pace}`),
    choices.date && formatDay(choices.date, locale, { day: "numeric", month: "long" }),
    choices.start && t(`start_${choices.start}`),
    choices.student && t("student"),
  ].filter(Boolean);

  const toggle = (wish: Wish) =>
    onChange({
      wishes: choices.wishes.includes(wish) ? choices.wishes.filter((w) => w !== wish) : [...choices.wishes, wish],
    });

  const chip = (wish: Wish) => {
    const on = choices.wishes.includes(wish);
    return (
      <button
        key={wish}
        type="button"
        aria-pressed={on}
        onClick={() => toggle(wish)}
        className={`min-h-11 rounded-sm border px-3 transition-colors ${
          on ? "border-signal bg-signal font-semibold text-signal-foreground" : "border-input hover:border-primary hover:bg-secondary"
        }`}
      >
        {t(`wish_${wish}`)}
      </button>
    );
  };

  return (
    <div className="space-y-5 md:space-y-6" data-testid="trip-choices">
      <Segments<Duration>
        name="duree"
        legend={t("q_duration")}
        options={(Object.keys(DURATIONS) as Duration[]).map((d) => ({ value: d, label: t(`duration_${d}`) }))}
        value={choices.duration}
        onChange={(duration) => onChange({ duration })}
      />

      <fieldset>
        <legend className="mb-2 text-lg font-semibold">{t("q_wishes")}</legend>
        <div className="flex flex-wrap gap-2">{THEMES.map(chip)}</div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-muted-foreground">{t("only")}</span>
          {(["gratuit", "pluie"] as const).map(chip)}
        </div>
      </fieldset>

      <button
        type="button"
        aria-expanded={settings}
        aria-controls="visite-reglages"
        onClick={() => onSettings(!settings)}
        className="flex min-h-11 w-full items-center gap-2 border-t border-border pt-3 text-left font-semibold md:hidden"
      >
        <span className="min-w-0 flex-1">
          {t("more_settings")}
          {set.length > 0 && <span className="block text-[0.95rem] font-normal text-muted-foreground">{set.join(", ")}</span>}
        </span>
        <ChevronDown className={`size-5 shrink-0 transition-transform ${settings ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      <div id="visite-reglages" className={`space-y-6 ${settings ? "" : "max-md:hidden"}`}>
        <Segments
          name="rythme"
          legend={t("q_pace")}
          options={PACES.map((p) => ({ value: p, label: t(`pace_${p}`), detail: t(`pace_${p}_detail`) }))}
          value={choices.pace}
          onChange={(pace) => onChange({ pace })}
        />

        <div className="grid grid-cols-2 items-end gap-x-3 gap-y-3 sm:grid-cols-[1fr_1fr_auto]">
          <label className="block min-w-0">
            <span className="mb-1 block text-muted-foreground">{t("date")}</span>
            <input
              id="visite-date"
              type="date"
              min={today}
              value={choices.date ?? ""}
              onChange={(e) => onChange({ date: e.target.value || null })}
              className={FIELD}
            />
          </label>
          <label className="block min-w-0">
            <span className="mb-1 block text-muted-foreground">{t("start")}</span>
            <select value={choices.start ?? ""} onChange={(e) => onChange({ start: e.target.value || null })} className={FIELD}>
              <option value="">{t("start_any")}</option>
              {STARTS.map((s) => (
                <option key={s.id} value={s.id}>
                  {t(`start_${s.id}`)}
                </option>
              ))}
            </select>
          </label>
          <label className="col-span-2 flex min-h-11 cursor-pointer items-center gap-2.5 has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring sm:col-span-1">
            <input
              type="checkbox"
              checked={choices.student}
              onChange={(e) => onChange({ student: e.target.checked })}
              className="peer sr-only"
            />
            <span
              aria-hidden="true"
              className={`grid size-6 place-items-center rounded-sm border-2 ${choices.student ? "border-signal bg-signal text-signal-foreground" : "border-input"}`}
            >
              {choices.student && <Check className="size-4" strokeWidth={3} />}
            </span>
            {t("student")}
          </label>
        </div>
      </div>
    </div>
  );
}
