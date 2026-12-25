"use client";

import { useLocale, useTranslations } from "next-intl";
import { CityPlan } from "@/components/plan/CityPlan";
import { boxOfVenues } from "@/lib/geo/plan-view";
import { clock } from "@/lib/guide/line";
import type { TimedStop } from "@/lib/visite/types";
import { legText, priceText } from "./format";

export interface Sheet {
  readonly title: string;
  readonly subtitle: string;
  readonly summary: string;
  readonly stops: readonly TimedStop[];
}

/** One A4 sheet a day: the plan and the programme. */
export function PrintSheets({ sheets, printedOn }: { readonly sheets: readonly Sheet[]; readonly printedOn: string }) {
  const t = useTranslations("visiter");
  const locale = useLocale();

  return (
    <div className="print-sheets" data-testid="print-sheets" aria-hidden="true">
      {sheets.map((sheet) => (
        <article key={sheet.title + sheet.subtitle}>
          <header>
            <h1>{sheet.title}</h1>
            <p>{sheet.subtitle}</p>
          </header>
          <div className="print-plan">
            <CityPlan
              stops={sheet.stops.map((s) => s.place)}
              route
              box={{ ...boxOfVenues(sheet.stops.map((s) => s.place), { margin: 45, min: 170 }) }}
              label=""
              testId="print-plan"
              className="h-full w-full"
            />
          </div>
          <p className="print-summary">{sheet.summary}</p>
          <ol>
            {sheet.stops.map((s, i) => (
              <li key={s.place.id}>
                <span className="print-number">{i + 1}</span>
                <span className="print-time">{clock(s.start, locale)}</span>
                <div>
                  <strong>{s.place.nom}</strong>
                  <span>
                    {[
                      s.place.adresse?.replace(/, 69\d{3} Lyon.*$/, ""),
                      priceText(s.place, s, t, locale),
                      (s.issues.includes("unknown") || s.issues.includes("disputed")) && t("print_unknown"),
                      s.issues.includes("closed") && t("issue_closed"),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                  {s.place.tip && sheet.stops.length <= 9 && <span>{s.place.tip}</span>}
                  {i + 1 < sheet.stops.length && sheet.stops[i + 1].leg && (
                    <em>{legText(sheet.stops[i + 1], t, locale)}</em>
                  )}
                </div>
              </li>
            ))}
          </ol>
          <footer>
            {t("print_footer", { date: printedOn })} lyon-inky.vercel.app/{locale}/visiter
          </footer>
        </article>
      ))}
    </div>
  );
}
