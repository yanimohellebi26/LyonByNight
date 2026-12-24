"use client";

import { useLocale, useTranslations } from "next-intl";
import type { Place } from "@/lib/visite/types";
import { priceText, span } from "./format";

/** Places too far for a day in the city: how long, how much, how to get there. */
export function Outings({ places }: { readonly places: readonly Place[] }) {
  const t = useTranslations("visiter");
  const locale = useLocale();
  const outings = places.filter((p) => !p.auto).sort((a, b) => a.priority - b.priority || a.minutes - b.minutes);
  if (outings.length === 0) return null;

  return (
    <section className="mx-auto max-w-[84rem] px-4 pb-16 md:px-8" data-testid="outings">
      <h2 className="text-4xl md:text-5xl">{t("outings")}</h2>
      <p className="mb-5 mt-2 max-w-[60ch]">{t("outings_intro")}</p>
      <ul className="border-t-2 border-primary">
        {outings.map((p) => (
          <li key={p.id} className="grid gap-x-8 gap-y-1 border-b py-4 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <h3 className="font-display text-3xl font-extrabold leading-none">{p.nom}</h3>
            <div className="max-w-[64ch]">
              {p.why && <p>{p.why}</p>}
              <p className="mt-1 text-[0.95rem] text-muted-foreground">
                {[t("outing_time", { time: span(p.minutes) }), priceText(p, { meal: null }, t, locale)].join(" · ")}
                {p.transport && (
                  <>
                    {" · "}
                    <span lang="fr">{p.transport}</span>
                  </>
                )}
              </p>
              {p.sources[0] && (
                <a
                  href={p.sources[0].url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center text-[0.95rem] underline underline-offset-4 md:min-h-8"
                >
                  {p.sources[0].nom}
                </a>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
