import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { formatDay } from "@/lib/calendar/paris";
import { euros, weekday } from "@/lib/guide/line";
import { formatHour } from "@/lib/utils/event-time";
import type { Association, RendezVous } from "@/types/associations";

const instagramUrl = (compte: string) => `https://www.instagram.com/${compte}/`;
const LIEN = "underline underline-offset-2 hover:text-foreground";

/** One association: who it is, when it meets, who may come, and where to check. */
export function GroupLine({ association: a, locale }: { readonly association: Association; readonly locale: string }) {
  const t = useTranslations("student_life");
  const lang = locale === "en" ? "en" : "fr";
  const liste = new Intl.ListFormat(locale, { type: "conjunction" });
  const page = a.site ?? (a.instagram ? instagramUrl(a.instagram) : a.source);

  function rythme(r: RendezVous): string {
    if (r.dates)
      return liste.format(r.dates.map((d) => formatDay(d, locale, { day: "numeric", month: "long", year: "numeric" })));
    const jours = r.jours ? liste.format(r.jours.map((j) => weekday(j - 1, locale))) : "";
    if (!jours) return "";
    if (r.frequence === "semaine") return t("every", { jours });
    const rang = r.semaines?.[0];
    return r.frequence === "mois" && rang
      ? t("monthly", { rang: t(`rank.${rang as 1 | 2 | 3 | 4 | 5}`), jours })
      : jours;
  }
  const heures = (r: RendezVous) => {
    if (!r.heure_debut) return "";
    const debut = formatHour(r.heure_debut, locale);
    return r.heure_fin ? `${debut} – ${formatHour(r.heure_fin, locale)}` : debut;
  };
  const acces = a.ouvert_a_tous ? t("for_all") : a.reserve ? t("for", { public: a.reserve[lang] }) : t("unknown");

  return (
    <li id={a.id} className="scroll-mt-24 rounded-xl bg-card p-5 ring-1 ring-border">
      <h3 className="font-display text-[1.7rem] font-extrabold leading-none">
        <a href={page} target="_blank" rel="noopener noreferrer" className="hover:text-primary">
          {a.nom}
        </a>
      </h3>
      <p className="mt-1.5 max-w-[60ch]">{a.description[lang]}</p>
      {a.rendez_vous.length > 0 && (
        <ul className="mt-2 border-l-4 border-signal pl-3">
          {a.rendez_vous.map((r) => (
            <li key={`${r.quoi.fr}${r.jours}${r.dates}`} className="mb-1 last:mb-0">
              <span className="font-semibold">{r.quoi[lang]}</span>
              {" : "}
              {[rythme(r), heures(r), r.lieu, r.gratuit ? t("free").toLowerCase() : r.prix?.[lang], r.note?.[lang]]
                .filter(Boolean)
                .join(", ")}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-[0.95rem] text-muted-foreground">
        {[
          acces,
          a.sans_francais?.[lang],
          a.gratuit && t("free"),
          a.adhesion_eur && t("membership", { prix: euros(a.adhesion_eur, locale) }),
        ]
          .filter(Boolean)
          .join(". ")}
        .
        <br />
        {t("checked", { date: formatDay(a.verifie_le, locale, { day: "numeric", month: "long", year: "numeric" }) })} (
        <a href={a.source} target="_blank" rel="noopener noreferrer" className={LIEN}>
          {t("source")}
        </a>
        )
        {a.site && a.instagram && (
          <>
            {", "}
            <a href={instagramUrl(a.instagram)} target="_blank" rel="noopener noreferrer" className={LIEN}>
              {t("instagram")}
            </a>
          </>
        )}
        {a.source_agenda && (
          <>
            {", "}
            <Link href={`/evenements?source=${a.source_agenda}&quand=30-jours`} className={LIEN}>
              {t("in_agenda")}
            </Link>
          </>
        )}
      </p>
    </li>
  );
}
