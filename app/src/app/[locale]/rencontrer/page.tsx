import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { GroupLine } from "@/components/associations/GroupLine";
import { NextMeetups } from "@/components/associations/NextMeetups";
import { Agenda } from "@/components/events/Agenda";
import { TalkPlaces } from "@/components/rencontrer/TalkPlaces";
import { PhotoBand } from "@/components/shared/PhotoBand";
import { Link } from "@/i18n/navigation";
import { lireFiltres, selectionner } from "@/lib/agenda/filtres";
import { maintenantALyon } from "@/lib/agenda/maintenant";
import { lireFiltresGroupes, prochains } from "@/lib/agenda/rendez-vous";
import { getAssociations } from "@/lib/data/agenda";
import { getEvents } from "@/lib/data/events";
import { getGuide } from "@/lib/data/guide";
import { ambiance } from "@/lib/data/photos";
import { lieuxPourParler } from "@/lib/rencontrer/lieux";
import { canonical } from "@/lib/seo";
import type { Association } from "@/types/associations";

/** The next meetings are counted from today. */
export const dynamic = "force-dynamic";

const SECTIONS = ["international", "langues", "sport", "jeux"] as const;
/** Cards shown at once in a section */
const GROUPS_SHOWN = 4;
const PLACES_SHOWN = 10;
const EVENTS_SHOWN = 5;
const LINK =
  "inline-flex min-h-11 items-center font-semibold underline decoration-signal decoration-[3px] underline-offset-4 hover:decoration-primary";
const BUTTON = "inline-flex min-h-12 items-center rounded-full px-5 font-semibold";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meet");
  return { title: t("meta_title"), description: t("meta_description"), ...canonical(await getLocale(), "/rencontrer") };
}

/** Those that say one can come without French, then those with a set day, then those open to all. */
const accueil = (a: Association) =>
  (a.sans_francais ? 4 : 0) + (a.rendez_vous.length > 0 ? 2 : 0) + (a.ouvert_a_tous ? 1 : 0);

export default async function MeetPage() {
  const [t, locale] = await Promise.all([getTranslations("meet"), getLocale()]);
  const maintenant = maintenantALyon();
  // Closed to newcomers from elsewhere: not for this page. For sport and games, only those that say when to come.
  const groupes = getAssociations().filter(
    (a) =>
      a.ouvert_a_tous !== false &&
      (SECTIONS as readonly string[]).includes(a.theme) &&
      (a.theme === "international" || a.theme === "langues" || a.rendez_vous.length > 0),
  );
  const rendezVous = prochains(groupes, lireFiltresGroupes(() => null), maintenant);
  const evenements = selectionner(
    await getEvents().catch((err) => {
      console.error("[rencontrer] events failed:", err);
      return [];
    }),
    lireFiltres((cle) => ({ quand: "30-jours", cat: "langues,etudiant" })[cle]),
    maintenant,
  ).dates;
  const places = lieuxPourParler(getGuide()).slice(0, PLACES_SHOWN);

  const cards = (liste: readonly Association[]) => (
    <ul className="grid gap-4 md:grid-cols-2">
      {liste.map((a) => (
        <GroupLine key={a.id} association={a} locale={locale} />
      ))}
    </ul>
  );

  return (
    <div className="pb-24">
      <PhotoBand photo={ambiance("etudiante", "guillotiere")}>
        <h1 className="text-5xl md:text-7xl">{t("title")}</h1>
        <p className="mt-3 max-w-[56ch] text-lg md:text-xl">{t("intro")}</p>
        <nav aria-label={t("on_page")} className="mt-5 flex flex-wrap gap-2">
          {[...SECTIONS, "lieux" as const].map((id) => (
            <a
              key={id}
              href={`#${id}`}
              className="inline-flex min-h-11 items-center rounded-full border border-input bg-background/60 px-4 font-semibold hover:bg-secondary"
            >
              {t(`section.${id}`)}
            </a>
          ))}
        </nav>
      </PhotoBand>

      <div className="mx-auto max-w-[84rem] px-4 pt-8 md:px-8">
        {rendezVous.length > 0 && <NextMeetups rendezVous={rendezVous} aujourdhui={maintenant.date} />}

        {SECTIONS.map((theme) => {
          const liste = groupes
            .filter((a) => a.theme === theme)
            .sort((a, b) => accueil(b) - accueil(a) || a.nom.localeCompare(b.nom, "fr"));
          return (
            <section key={theme} id={theme} className="mt-12 scroll-mt-20 border-t border-border pt-5">
              <div className="mb-4 flex flex-wrap items-end justify-between gap-x-8">
                <h2 className="text-4xl md:text-5xl">{t(`section.${theme}`)}</h2>
                <Link href={`/vie-etudiante?theme=${theme}`} className={LINK}>
                  {t(`all.${theme}`)}
                </Link>
              </div>
              {cards(liste.slice(0, GROUPS_SHOWN))}
              {liste.length > GROUPS_SHOWN && (
                <details className="group">
                  <summary className={`${LINK} my-2 cursor-pointer group-open:sr-only`}>
                    {t("more_groups", { count: liste.length - GROUPS_SHOWN })}
                  </summary>
                  <div className="pt-4">{cards(liste.slice(GROUPS_SHOWN))}</div>
                </details>
              )}
            </section>
          );
        })}

        <section id="lieux" className="mt-14 scroll-mt-20">
          <h2 className="text-4xl md:text-5xl">{t("section.lieux")}</h2>
          <p className="mb-4 mt-2 max-w-[60ch]">{t("places_text")}</p>
          <TalkPlaces places={places} />
        </section>

        {evenements.length > 0 && (
          <section className="mt-14">
            <h2 className="mb-4 text-4xl md:text-5xl">{t("events")}</h2>
            <Agenda events={evenements.slice(0, EVENTS_SHOWN)} today={maintenant.date} />
            <Link href="/evenements?cat=langues,etudiant&quand=30-jours" className={LINK}>
              {t("all_events")}
            </Link>
          </section>
        )}

        <section className="mt-14 rounded-xl bg-secondary p-6 md:p-8">
          <h2 className="text-4xl">{t("outing_title")}</h2>
          <p className="mb-5 mt-2 max-w-[56ch] text-lg">{t("outing_text")}</p>
          <Link href="/sortie" className={`${BUTTON} bg-primary text-primary-foreground`}>
            {t("outing_link")}
          </Link>
        </section>
      </div>
    </div>
  );
}
