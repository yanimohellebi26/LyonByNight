"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { LocateFixed, Navigation } from "lucide-react";
import { Button } from "@/components/ui/button";
import { clock } from "@/lib/utils/night";
import { mapsLeg } from "@/lib/visite/export";
import type { Progress } from "@/lib/visite/now";
import type { TimedStop } from "@/lib/visite/types";
import type { Coordonnees } from "@/types";
import { legText } from "./format";

interface NowBarProps {
  readonly stops: readonly TimedStop[];
  readonly progress: Progress;
  readonly located: boolean;
  /** The day began later than planned: its first hour moved to this one. */
  readonly shiftedTo: number | null;
  readonly onPosition: (position: Coordonnees | null) => void;
  readonly onNext: () => void;
  readonly onStop: () => void;
}

/** What to do now and after, for the phone in the street. */
export function NowBar({ stops, progress, located, shiftedTo, onPosition, onNext, onStop }: NowBarProps) {
  const t = useTranslations("visiter");
  const locale = useLocale();
  const [locating, setLocating] = useState(false);
  const [refused, setRefused] = useState(false);
  const current = progress.current !== null ? stops[progress.current] : null;
  const next = progress.next !== null ? stops[progress.next] : null;

  function locate() {
    if (!navigator.geolocation) return setRefused(true);
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false);
        setRefused(false);
        onPosition({ lat: coords.latitude, lng: coords.longitude });
      },
      () => {
        setLocating(false);
        setRefused(true);
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 }
    );
  }

  return (
    <section aria-label={t("now_label")} data-testid="now-bar" className="night z-30 md:sticky md:top-16 -mx-4 px-4 py-3 md:-mx-8 md:px-8 lg:mx-0 lg:px-5">
      <div aria-live="polite">
        {current && (
          <p className="text-[0.95rem]">
            {t("now_until", { time: clock(current.end, locale) })}
            <span className="block font-display text-3xl font-extrabold leading-none">{current.place.nom}</span>
          </p>
        )}
        {next ? (
          <p className={current ? "mt-2 text-[0.95rem] text-muted-foreground" : "text-[0.95rem]"}>
            {t("then_at", { time: clock(next.start, locale) })}{" "}
            <span className={current ? "font-semibold text-foreground" : "block font-display text-3xl font-extrabold leading-none"}>
              {next.place.nom}
            </span>
            {next.leg && <>{current ? ", " : " "}{legText(next, t, locale)}</>}
          </p>
        ) : (
          !current && <p>{t("day_over")}</p>
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {(next ?? current) && (
          <a
            href={mapsLeg((next ?? current)!.place.coordonnees, next?.leg?.mode ?? "walk")}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 items-center gap-2 rounded-sm bg-primary px-4 font-semibold text-primary-foreground"
          >
            <Navigation className="size-4" aria-hidden="true" />
            {t("directions")}
          </a>
        )}
        {next && (
          <Button variant="secondary" onClick={onNext}>
            {t("next_stop")}
          </Button>
        )}
        <Button variant="ghost" onClick={located ? () => onPosition(null) : locate} disabled={locating} className="px-2">
          <LocateFixed aria-hidden="true" />
          {locating ? t("locating") : located ? t("forget_position") : t("use_position")}
        </Button>
        <Button variant="ghost" onClick={onStop} className="px-2">
          {t("stop_now")}
        </Button>
      </div>
      {(refused || shiftedTo !== null) && (
        <p className="mt-2 text-[0.95rem] text-muted-foreground" role="status">
          {refused ? t("position_refused") : t("shifted", { time: clock(shiftedTo!, locale) })}
        </p>
      )}
    </section>
  );
}
