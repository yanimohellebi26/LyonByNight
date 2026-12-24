import { useLocale, useTranslations } from "next-intl";
import type { ProchainRendezVous } from "@/lib/agenda/rendez-vous";
import { addDays, formatDay } from "@/lib/calendar/paris";
import { formatHour } from "@/lib/utils/event-time";

/** Rows shown at once: about a week. */
const MONTRES = 12;

/** The next occurrence of each regular meeting, a row each, grouped by day. */
export function NextMeetups({
  rendezVous,
  aujourdhui,
}: {
  readonly rendezVous: readonly ProchainRendezVous[];
  readonly aujourdhui: string;
}) {
  const t = useTranslations("student_life");
  const tEvents = useTranslations("events");
  const locale = useLocale();
  const lang = locale === "en" ? "en" : "fr";

  function table(liste: readonly ProchainRendezVous[]) {
    const jours = [...new Set(liste.map((r) => r.date))];
    return jours.map((date) => {
      const proche =
        date === aujourdhui ? tEvents("today") : date === addDays(aujourdhui, 1) ? tEvents("tomorrow") : null;
      return (
        <div
          key={date}
          className="grid grid-cols-[6rem_minmax(0,1fr)] gap-x-4 border-t border-border pt-3 md:grid-cols-[13rem_minmax(0,1fr)]"
        >
          <h3 className="flex flex-col pb-3 md:flex-row md:items-baseline md:gap-x-3">
            <span className="font-display text-5xl font-extrabold leading-none">{Number(date.slice(8))}</span>
            <span className="leading-tight">
              <span
                className={`block w-fit first-letter:uppercase ${proche ? "bg-signal px-1 font-bold text-signal-foreground" : "font-semibold"}`}
              >
                {proche ?? formatDay(date, locale, { weekday: "long" })}
              </span>
              <span className="block text-muted-foreground">{formatDay(date, locale, { month: "long" })}</span>
            </span>
          </h3>
          <ul className="xl:grid xl:grid-cols-2 xl:gap-x-10">
            {liste
              .filter((r) => r.date === date)
              .map(({ rendezVous: r, association: a }) => (
                <li key={`${a.id}${r.quoi.fr}`} className="mb-3 sm:grid sm:grid-cols-[6rem_minmax(0,1fr)] sm:gap-x-4">
                  <p className="text-lg font-bold tabular-nums">
                    {r.heure_debut ? formatHour(r.heure_debut, locale) : ""}
                  </p>
                  <div>
                    <p className="text-lg leading-snug">
                      <span className="font-semibold">{r.quoi[lang]}</span>
                      {", "}
                      <a href={`#${a.id}`} className="underline underline-offset-2">
                        {a.nom}
                      </a>
                    </p>
                    <p className="text-[0.95rem] text-muted-foreground">
                      {[r.lieu, r.adresse, r.gratuit ? t("free").toLowerCase() : r.prix?.[lang], r.note?.[lang]]
                        .filter(Boolean)
                        .join(", ")}
                    </p>
                  </div>
                </li>
              ))}
          </ul>
        </div>
      );
    });
  }

  return (
    <section aria-labelledby="prochains" className="border-t border-border pt-5">
      <h2 id="prochains" className="text-4xl md:text-5xl">
        {t("next_title")}
      </h2>
      <p className="mb-4 mt-2 max-w-[70ch] text-muted-foreground">{t("next_text")}</p>
      {table(rendezVous.slice(0, MONTRES))}
      {rendezVous.length > MONTRES && (
        <details className="group">
          <summary className="flex min-h-11 cursor-pointer items-center border-t font-semibold underline underline-offset-4 group-open:sr-only">
            {t("next_more", { count: rendezVous.length - MONTRES })}
          </summary>
          {table(rendezVous.slice(MONTRES))}
        </details>
      )}
    </section>
  );
}
