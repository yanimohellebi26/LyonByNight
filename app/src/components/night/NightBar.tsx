"use client";

import { useLocale, useTranslations } from "next-intl";
import { useLyonNow } from "@/hooks/useLyonNow";
import { NIGHT_START, clock, hoursOn, nightPart, nightPosition } from "@/lib/utils/night";
import type { Horaires } from "@/types";

const percent = (n: number) => `${(n * 100).toFixed(2)}%`;

/** 18:00 to 06:00 on one line, open hours filled in, the present in red. */
export function NightTrack({
  part,
  now,
  className = "h-2.5",
}: {
  readonly part: { readonly from: number; readonly to: number } | null;
  readonly now?: number | null;
  readonly className?: string;
}) {
  return (
    <span className={`relative block bg-secondary ${className}`} aria-hidden="true">
      {/* Midnight */}
      <span className="absolute inset-y-0 left-1/2 w-px bg-input" />
      {part && (
        <span
          className="absolute inset-y-0 bg-primary"
          style={{ left: percent(part.from), width: percent(part.to - part.from) }}
        />
      )}
      {now != null && (
        <span className="absolute -inset-y-1 w-[3px] -translate-x-1/2 bg-signal" style={{ left: percent(now) }} />
      )}
    </span>
  );
}

interface NightBarProps {
  readonly horaires: Horaires | null;
  /** Day of the week looked at (0 = Sunday); tonight when left out. */
  readonly day?: number;
  /** Shown when the venue is known to be closed that night. */
  readonly fallback?: React.ReactNode;
  readonly className?: string;
}

/** Opening hours of a venue for one night. Nothing at all when they are not known. */
export function NightBar({ horaires, day, fallback = null, className = "" }: NightBarProps) {
  const t = useTranslations("night");
  const locale = useLocale();
  const now = useLyonNow();
  if (!now) return null;

  const tonight = day === undefined || day === now.day;
  const hours = hoursOn(horaires, day ?? now.day);
  if (hours.state === "unknown") return null;
  if (hours.state === "closed") return fallback;
  const { open, close } = hours.range;
  const part = nightPart(hours.range);
  const position = tonight && now.minutes >= NIGHT_START ? nightPosition(now.minutes) : null;

  return (
    <span className={`block ${className}`} data-testid="night-bar">
      {part && <NightTrack part={part} now={position} />}
      <span className="mt-1 block whitespace-nowrap text-sm">
        {tonight && <span className="sr-only">{t("tonight")} </span>}
        {t("hours", { from: clock(open, locale), to: clock(close, locale) })}
      </span>
    </span>
  );
}

const WEEK = [
  [1, "day_mon"],
  [2, "day_tue"],
  [3, "day_wed"],
  [4, "day_thu"],
  [5, "day_fri"],
  [6, "day_sat"],
  [0, "day_sun"],
] as const;

/** The seven nights of a venue, one under the other. */
export function NightWeek({ horaires }: { readonly horaires: Horaires | null }) {
  const t = useTranslations("night");
  const tLieu = useTranslations("lieu");
  const locale = useLocale();
  const now = useLyonNow();

  return (
    <table className="w-full border-collapse" data-testid="night-week">
      <caption className="sr-only">{tLieu("hours")}</caption>
      <thead aria-hidden="true">
        <tr className="text-sm text-muted-foreground">
          <td className="w-12" />
          <td className="pb-1.5">
            <span className="flex justify-between">
              {[18, 21, 24, 27, 30].map((h) => (
                <span key={h} className="w-0 whitespace-nowrap first:w-auto last:w-auto">
                  <span className={h === 18 || h === 30 ? "" : "inline-block -translate-x-1/2"}>
                    {clock(h * 60, locale)}
                  </span>
                </span>
              ))}
            </span>
          </td>
          <td className="w-32" />
        </tr>
      </thead>
      <tbody>
        {WEEK.map(([day, key]) => {
          const hours = hoursOn(horaires, day);
          const today = now?.day === day;
          return (
            <tr
              key={day}
              aria-current={today ? "date" : undefined}
              className={today ? "font-bold" : "text-muted-foreground"}
            >
              <th scope="row" className="py-1 text-left font-[inherit]">
                {tLieu(key)}
              </th>
              <td className="py-1">
                <NightTrack
                  className="h-4"
                  part={hours.state === "open" ? nightPart(hours.range) : null}
                  now={today && now.minutes >= NIGHT_START ? nightPosition(now.minutes) : null}
                />
              </td>
              <td className="whitespace-nowrap py-1 pl-3 text-right text-[0.95rem] tabular-nums">
                {hours.state === "open"
                  ? t("hours", { from: clock(hours.range.open, locale), to: clock(hours.range.close, locale) })
                  : tLieu("status_closed")}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
