import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { formatDay } from "@/lib/calendar/paris";
import type { EtatAgenda } from "@/types/agenda";

const NOM = "font-semibold underline underline-offset-2";

/** Where the events come from, when each source was last read, and which one did not answer. */
export function Sources({ etat }: { readonly etat: EtatAgenda }) {
  const t = useTranslations("agenda");
  const locale = useLocale();
  const quand = new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "fr-FR", {
    timeZone: "Europe/Paris",
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(etat.genere_le));

  return (
    <section
      id="sources"
      className="mt-14 scroll-mt-20 border-t border-border pt-6 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:gap-x-12"
    >
      <div>
        <h2 className="text-3xl md:text-4xl">{t("sources_title")}</h2>
        <p className="mt-3 max-w-[45ch]">{t("sources_text")}</p>
        <p className="mt-2 text-muted-foreground">
          {t("updated")} <time dateTime={etat.genere_le}>{quand}</time>
        </p>
      </div>
      <ul className="mt-5 sm:columns-2 sm:gap-x-10 md:mt-0">
        {etat.sources
          .filter((s) => s.nombre > 0 || s.statut === "panne")
          .map((s) => (
            <li key={s.id} className="break-inside-avoid border-b py-2.5">
              {s.id === "associations" ? (
                <Link href="/vie-etudiante" className={NOM}>
                  {s.nom}
                </Link>
              ) : s.disparue ? (
                <span className="font-semibold">{s.nom}</span>
              ) : (
                <a href={s.page} target="_blank" rel="noopener noreferrer" className={NOM}>
                  {s.nom}
                </a>
              )}
              <span className="block text-[0.95rem] text-muted-foreground">
                {t("source_count", { count: s.nombre })}
                {s.lu_le && (
                  <>, {t("read_on", { date: formatDay(s.lu_le, locale, { day: "numeric", month: "long" }) })}</>
                )}
                {s.statut === "panne" && <>. {t(s.disparue ? "source_gone" : "source_down")}</>}
              </span>
            </li>
          ))}
      </ul>
    </section>
  );
}
