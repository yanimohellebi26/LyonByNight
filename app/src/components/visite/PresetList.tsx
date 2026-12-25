"use client";

import { useLocale, useTranslations } from "next-intl";
import { PlacePicture } from "@/components/guide/PlacePicture";
import { CityPlan } from "@/components/plan/CityPlan";
import { boxOfVenues } from "@/lib/geo/plan-view";
import { formatDistance } from "@/lib/geo/route";
import { encodeTrip } from "@/lib/visite/address";
import { dayContext, scheduleDay, totalsOf } from "@/lib/visite/schedule";
import type { PresetId } from "@/lib/visite/presets";
import type { Choices, Place, Stop } from "@/lib/visite/types";

export interface PresetTrip {
  readonly id: PresetId;
  readonly choices: Choices;
  readonly days: readonly (readonly Stop[])[];
}

interface PresetListProps {
  readonly presets: readonly PresetTrip[];
  readonly places: ReadonlyMap<string, Place>;
  readonly pathname: string;
  readonly onChoose: (preset: PresetTrip) => void;
}

/** Ready-made trips, each with the route the generator draws for it today. */
export function PresetList({ presets, places, pathname, onChoose }: PresetListProps) {
  const t = useTranslations("visiter");
  const locale = useLocale();
  // Several trips go through the same must-see: each shows a picture no other has.
  const taken = new Set<string>();

  return (
    <section id="parcours-prets" className="mx-auto max-w-[84rem] scroll-mt-20 px-4 pb-16 md:px-8">
      <h2 className="mb-5 text-4xl md:text-5xl">{t("presets")}</h2>
      <ul className="border-t border-border md:grid md:grid-cols-2 md:gap-x-10">
        {presets.map((preset) => {
          const lists = preset.days.map((d, i) =>
            scheduleDay(
              d.flatMap((s) => places.get(s.id) ?? []),
              dayContext(preset.choices, i),
            ),
          );
          const first = lists[0].map((s) => s.place);
          const photos = lists.flat().flatMap((s) => s.place.photo ?? []);
          const picture = photos.find((p) => !taken.has(p.fichier)) ?? photos[0];
          if (picture) taken.add(picture.fichier);
          const count = lists.reduce((n, l) => n + l.length, 0);
          const walk = lists.reduce((n, l) => n + totalsOf(l, false).walkMeters, 0);
          return (
            <li key={preset.id} className="border-b">
              <a
                href={`/${locale}${pathname}?${encodeTrip({ choices: preset.choices, days: preset.days, removed: [] })}`}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                  e.preventDefault();
                  onChoose(preset);
                }}
                className="group grid grid-cols-[6rem_minmax(0,1fr)] gap-4 py-3 hover:bg-card"
              >
                {picture ? (
                  <PlacePicture photo={picture} univers="patrimoine" sizes="6rem" className="size-24 rounded-lg" />
                ) : (
                  <span className="night block size-24 overflow-hidden rounded-lg" aria-hidden="true">
                    <CityPlan
                      stops={first}
                      route
                      small
                      box={first.length ? boxOfVenues(first, { margin: 60, min: 300 }) : undefined}
                      label=""
                      testId="preset-plan"
                      className="size-full"
                    />
                  </span>
                )}
                <span className="self-center">
                  <span className="block font-display text-[1.75rem] font-extrabold leading-none decoration-signal decoration-[3px] underline-offset-4 group-hover:underline sm:text-[2.1rem]">
                    {t(`preset_${preset.id}`)}
                  </span>
                  <span className="mt-1.5 block">{t(`preset_${preset.id}_detail`)}</span>
                  <span className="mt-0.5 block text-[0.95rem] text-muted-foreground">
                    {t("preset_sum", {
                      count,
                      days: lists.length,
                      distance: formatDistance(walk / 1000 / lists.length, locale),
                    })}
                  </span>
                </span>
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
