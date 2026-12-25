"use client";

import { useLocale, useTranslations } from "next-intl";
import { formatDay } from "@/lib/calendar/paris";
import type { Evenement } from "@/types";

/** Beyond that, the count says enough. */
const DATES_MONTREES = 3;

/** Second line of an event: its other dates or its last day, then who announces it and when that was read. */
export function EventDetails({ event }: { readonly event: Evenement }) {
  const t = useTranslations("agenda");
  const locale = useLocale();
  const jour = (date: string) => formatDay(date, locale, { day: "numeric", month: "long" });
  const autres = [...new Set((event.seances ?? []).map((s) => s.date))].filter((d) => d > event.date);
  const liens = event.liens ?? [];
  if (liens.length === 0) return null;

  return (
    <p className="mt-0.5 text-[0.95rem] text-muted-foreground">
      {event.au && <span className="text-foreground">{t("until", { date: jour(event.au) })}. </span>}
      {autres.length > 0 && (
        <span className="text-foreground">
          {autres.length <= DATES_MONTREES
            ? t("also", { dates: autres.map(jour).join(", ") })
            : t("also_more", { dates: autres.slice(0, DATES_MONTREES - 1).map(jour).join(", "), count: autres.length - DATES_MONTREES + 1 })}
          .{" "}
        </span>
      )}
      {liens.map((lien, i) => (
        <span key={lien.source}>
          {i > 0 && ", "}
          {lien.disparu ? (
            (lien.nom ?? lien.source)
          ) : (
            <a
              href={lien.url}
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-2 hover:text-foreground"
            >
              {lien.nom ?? lien.source}
            </a>
          )}
          {lien.lu_le &&
            ` ${t(lien.disparu ? "read_gone" : "read_short", { date: formatDay(lien.lu_le, locale, { day: "2-digit", month: "2-digit" }) })}`}
        </span>
      ))}
    </p>
  );
}
