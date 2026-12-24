import { useLocale, useTranslations } from "next-intl";
import { formatDay } from "@/lib/calendar/paris";
import { euros, weekday } from "@/lib/guide/line";
import { formatHour } from "@/lib/utils/event-time";
import type { HappyHour, Tarif } from "@/types/guide";

/** The price of a pint and the happy hour, never without the month they were read. */
export function DrinkFacts({ tarif, sources = false }: { readonly tarif: Tarif; readonly sources?: boolean }) {
  const t = useTranslations("guide");
  const locale = useLocale();
  const read = t("read_on", { date: formatDay(tarif.releve_le, locale, { month: "long", year: "numeric" }) });

  /** "lun. à jeu.", "mar., jeu.", nothing when it is every day. */
  function days({ jours }: HappyHour): string | null {
    if (!jours) return t("days_unknown");
    if (jours.length === 7) return null;
    const name = (j: number) => weekday(j - 1, locale, "short");
    const inARow = jours.length > 2 && jours.at(-1)! - jours[0] === jours.length - 1;
    return inARow ? t("from_to", { from: name(jours[0]), to: name(jours.at(-1)!) }) : jours.map(name).join(", ");
  }

  return (
    <span className="block" data-testid="drinks">
      {tarif.pinte !== undefined && (
        <span className="block font-semibold first-letter:uppercase">
          {t("price_pint", { price: euros(tarif.pinte, locale) })}
        </span>
      )}
      {tarif.happy_hours?.map((h) => (
        <span key={`${h.jours}${h.de}`} className="block font-semibold">
          {t("happy_hours", { from: formatHour(h.de, locale), to: formatHour(h.a, locale) })}
          {[days(h), h.pinte !== undefined && t("price_pint", { price: euros(h.pinte, locale) })]
            .filter(Boolean)
            .map((part) => `, ${part}`)}
        </span>
      ))}
      <span className="block text-sm font-normal text-muted-foreground first-letter:uppercase">
        {read}
        {sources &&
          tarif.sources.map((s) => (
            <span key={s.url}>
              {", "}
              <a href={s.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                {s.nom === "OpenStreetMap" ? s.nom : t("bar_menu")}
              </a>
            </span>
          ))}
      </span>
    </span>
  );
}
