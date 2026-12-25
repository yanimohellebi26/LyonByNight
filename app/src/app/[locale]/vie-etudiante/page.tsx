import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { GroupFilters } from "@/components/associations/GroupFilters";
import { GroupLine } from "@/components/associations/GroupLine";
import { NextMeetups } from "@/components/associations/NextMeetups";
import { PhotoBand } from "@/components/shared/PhotoBand";
import { Link } from "@/i18n/navigation";
import { maintenantALyon } from "@/lib/agenda/maintenant";
import { filtrerGroupes, lireFiltresGroupes, prochains } from "@/lib/agenda/rendez-vous";
import { getAssociations } from "@/lib/data/agenda";
import { ambiance } from "@/lib/data/photos";
import { REPO } from "@/lib/guide/links";
import { canonical } from "@/lib/seo";
import { THEMES } from "@/types/associations";

/** Associations listed at once per theme; choosing a theme lists them all. */
const MONTREES = 6;
const LIEN = "font-semibold underline underline-offset-4 hover:no-underline";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("student_life");
  return { title: t("meta_title"), description: t("meta_description"), ...canonical(await getLocale(), "/vie-etudiante") };
}

interface PageProps {
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function VieEtudiantePage({ searchParams }: PageProps) {
  const [t, locale, params] = await Promise.all([getTranslations("student_life"), getLocale(), searchParams]);
  const toutes = getAssociations();
  const filtres = lireFiltresGroupes((cle) => [params[cle]].flat()[0]);
  const maintenant = maintenantALyon();
  const trouvees = filtrerGroupes(toutes, filtres);
  const rendezVous = prochains(trouvees, filtres, maintenant);
  const filtre = Object.values(filtres).some(Boolean);

  const montrees = filtre ? Infinity : MONTREES;
  const lignes = (liste: typeof trouvees) => (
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
        <p className="mt-4 max-w-[60ch] text-lg md:text-xl">{t("intro", { count: toutes.length })}</p>
        <div className="mt-7">
          <GroupFilters />
        </div>
      </PhotoBand>

      <div className="mx-auto max-w-[84rem] px-4 pt-6 md:px-8">
        <div className="mb-6 flex min-h-11 flex-wrap items-center gap-x-5">
          <p className="text-xl font-semibold" aria-live="polite">
            {trouvees.length === 0 ? t("none") : t("count", { count: trouvees.length })}
          </p>
          {filtre && (
            <Link href="/vie-etudiante" scroll={false} className={`${LIEN} inline-flex min-h-11 items-center`}>
              {t("clear")}
            </Link>
          )}
        </div>

        {rendezVous.length > 0 && <NextMeetups rendezVous={rendezVous} aujourdhui={maintenant.date} />}

        {THEMES.map((theme) => {
          // Those that say when to come first, then those anyone can join.
          const liste = trouvees
            .filter((a) => a.theme === theme)
            .sort(
              (a, b) =>
                Number(b.rendez_vous.length > 0) - Number(a.rendez_vous.length > 0) ||
                Number(b.ouvert_a_tous ?? 0.5) - Number(a.ouvert_a_tous ?? 0.5) ||
                a.nom.localeCompare(b.nom, "fr"),
            );
          if (liste.length === 0) return null;
          return (
            <section
              key={theme}
              id={theme}
              className="mt-12 scroll-mt-20 border-t border-border pt-5 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-x-8"
            >
              <h2 className="mb-4 text-4xl lg:sticky lg:top-20 lg:self-start">{t(`themes.${theme}`)}</h2>
              <div>
                {lignes(liste.slice(0, montrees))}
                {liste.length > montrees && (
                  <details className="group">
                    <summary className="my-3 flex min-h-11 cursor-pointer items-center font-semibold underline underline-offset-4 group-open:sr-only">
                      {t("groups_more", { count: liste.length - montrees })}
                    </summary>
                    {lignes(liste.slice(montrees))}
                  </details>
                )}
              </div>
            </section>
          );
        })}

        <div className="mt-14 grid gap-x-12 gap-y-6 border-t border-border pt-6 md:grid-cols-2">
          <div>
            <h2 className="text-3xl">{t("agenda_title")}</h2>
            <p className="mt-2 max-w-[52ch]">{t("agenda_text")}</p>
            <Link
              href="/evenements?cat=langues,etudiant&quand=30-jours"
              className={`${LIEN} inline-flex min-h-11 items-center`}
            >
              {t("agenda_link")}
            </Link>
          </div>
          <p className="self-end">
            {t("wrong")}{" "}
            <a href={`${REPO}/issues/new`} target="_blank" rel="noopener noreferrer" className={LIEN}>
              {t("wrong_link")}
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}
