import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { MessageSquarePlus, UsersRound } from "lucide-react";
import { AgendaFilters, PeriodPicker } from "@/components/agenda/AgendaFilters";
import { Sources } from "@/components/agenda/Sources";
import { Subscribe } from "@/components/agenda/Subscribe";
import { EventLine } from "@/components/events/Agenda";
import { DayProgramme } from "@/components/events/DayProgramme";
import { NightStrip } from "@/components/events/NightStrip";
import { PhotoBand } from "@/components/shared/PhotoBand";
import { Link } from "@/i18n/navigation";
import { adresseFiltres, fenetre, lireFiltres, selectionner, type FiltresAgenda } from "@/lib/agenda/filtres";
import { maintenantALyon } from "@/lib/agenda/maintenant";
import { addDays } from "@/lib/calendar/paris";
import { getAssociations, getEtatAgenda } from "@/lib/data/agenda";
import { ambiance } from "@/lib/data/photos";
import { getEvents } from "@/lib/data/events";
import { zoneName } from "@/lib/guide/line";
import { toAgenda } from "@/lib/utils/event-time";
import { canonical } from "@/lib/seo";

/** Exhibitions listed at once; the others open on demand. */
const EN_COURS_MONTRES = 8;
const ACTION =
  "inline-flex min-h-11 items-center gap-2 rounded-full border border-input px-4 font-semibold hover:bg-secondary";
const LIEN = "font-semibold underline underline-offset-4 hover:no-underline";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("agenda");
  return { title: t("meta_title"), description: t("meta_description"), ...canonical(await getLocale(), "/evenements") };
}

interface PageProps {
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function EvenementsPage({ searchParams }: PageProps) {
  const [t, tEvents, locale, params, tous] = await Promise.all([
    getTranslations("agenda"),
    getTranslations("events"),
    getLocale(),
    searchParams,
    getEvents(),
  ]);
  const filtres = lireFiltres((cle) => [params[cle]].flat()[0]);
  const maintenant = maintenantALyon();
  const { date: today } = maintenant;
  const { dates, enCours, enfants } = selectionner(tous, filtres, maintenant);

  const etat = getEtatAgenda();
  const groupes = filtres.categories.includes("langues")
    ? getAssociations().filter((a) => a.theme === "international")
    : [];

  const { du, au } = fenetre(filtres.quand, today);
  const jours = Math.round((Date.parse(au) - Date.parse(du)) / 86_400_000) + 1;
  const parJour = new Map<string, number>();
  for (const { date } of dates) parJour.set(date, (parJour.get(date) ?? 0) + 1);

  const vers = (change: Partial<FiltresAgenda>) => `/evenements${adresseFiltres({ ...filtres, ...change })}`;
  const choix = [
    ...filtres.categories.map((c) => t(`cat.${c}`)),
    ...(filtres.gratuit ? [t("free")] : []),
    ...(filtres.zone ? [filtres.zone === "metropole" ? t("zone_metropole") : zoneName(filtres.zone)] : []),
    ...(filtres.q ? [`« ${filtres.q} »`] : []),
    ...(filtres.source ? [etat.sources.find((s) => s.id === filtres.source)?.nom ?? filtres.source] : []),
  ];
  const flux = new URLSearchParams(adresseFiltres({ ...filtres, quand: undefined }).slice(1));
  if (locale === "en") flux.set("lang", "en");
  const lignes = (liste: typeof enCours) => (
    <ul className="border-t lg:grid lg:grid-cols-2 lg:gap-x-12">
      {liste.map((e) => (
        <EventLine key={e.id} event={e} className="border-b" />
      ))}
    </ul>
  );

  const pourEnfants = enfants > 0 && (
    <>
      {t("children_hidden", { count: enfants })}{" "}
      <Link href={vers({ categories: [...filtres.categories, "famille"] })} scroll={false} className={LIEN}>
        {t("children_show")}
      </Link>
    </>
  );

  return (
    <div className="pb-24">
      <PhotoBand photo={ambiance("culture", "presquile")} low>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3 md:mb-6 md:gap-4">
          <h1 className="text-4xl md:text-6xl">{tEvents("page_title")}</h1>
          <PeriodPicker />
        </div>
        {/* On a phone, both are after the list. */}
        <p className="-mt-3 mb-5 hidden flex-wrap gap-x-5 md:flex">
          <Link href="/vie-etudiante" className={`${LIEN} inline-flex min-h-11 items-center`}>
            {t("find_group")}
          </Link>
          <a href="#suivre" className={`${LIEN} inline-flex min-h-11 items-center`}>
            {t("subscribe_short")}
          </a>
        </p>
        {jours > 1 && <NightStrip from={du} days={jours} counts={parJour} today={today} />}
      </PhotoBand>

      <div className="mx-auto max-w-[84rem] px-4 pt-3 md:px-8 md:pt-6">
        <AgendaFilters />

        <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1 md:mb-8 md:mt-5">
          <p className="py-1 font-semibold md:py-0 md:text-xl" aria-live="polite">
            {tEvents("event_count", { count: dates.length })}
          </p>
          {enCours.length > 0 && (
            <a
              href="#en-cours"
              // One line on a phone: with filters, the link that clears them comes first.
              className={`${LIEN} min-h-9 items-center md:inline-flex md:min-h-11 ${choix.length > 0 ? "hidden" : "inline-flex"}`}
            >
              {t("ongoing_link", { count: enCours.length })}
            </a>
          )}
          {pourEnfants && <p className="hidden text-muted-foreground md:block">{pourEnfants}</p>}
          {filtres.source && <p>{choix.at(-1)}</p>}
          {choix.length > 0 && (
            <Link
              href={vers({ categories: [], gratuit: false, zone: null, q: "", source: null })}
              scroll={false}
              className={`${LIEN} inline-flex min-h-9 items-center md:min-h-11`}
            >
              {t("clear")}
            </Link>
          )}
        </div>

        {dates.length === 0 && (
          <div className="border-t border-border py-8">
            <p className="mb-3">{tEvents("no_events")}</p>
            {filtres.quand !== "30-jours" && (
              <Link href={vers({ quand: "30-jours" })} className={ACTION}>
                {t("see_30_days")}
              </Link>
            )}
          </div>
        )}
        {dates.length === 0 && groupes.length > 0 && (
          <section className="mb-8 border-t border-border pt-5" data-testid="language-groups">
            <p className="mb-2">{t("languages_groups")}</p>
            <ul className="mb-2 lg:columns-2">
              {groupes.map((a) => (
                <li key={a.id} className="break-inside-avoid py-1.5">
                  <a
                    href={a.site ?? a.instagram ?? a.source}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={LIEN}
                  >
                    {a.nom}
                  </a>
                  <span className="block text-muted-foreground">{a.description[locale === "en" ? "en" : "fr"]}</span>
                </li>
              ))}
            </ul>
            <Link href="/vie-etudiante?theme=international" className={`${LIEN} inline-flex min-h-11 items-center`}>
              {t("languages_all")}
            </Link>
          </section>
        )}
        {toAgenda(dates).map((day) => (
          <DayProgramme
            key={day.date}
            day={day}
            near={day.date === today ? tEvents("today") : day.date === addDays(today, 1) ? tEvents("tomorrow") : null}
          />
        ))}
        {pourEnfants && <p className="border-t border-border py-4 text-muted-foreground md:hidden">{pourEnfants}</p>}

        {enCours.length > 0 && (
          <section id="en-cours" className="mt-6 scroll-mt-20 border-t border-border pt-6">
            <h2 className="mb-1 text-4xl md:text-5xl">{t("ongoing_title")}</h2>
            <p className="mb-4 text-muted-foreground">{t("ongoing_text")}</p>
            {lignes(enCours.slice(0, EN_COURS_MONTRES))}
            {enCours.length > EN_COURS_MONTRES && (
              <details className="group">
                <summary className="flex min-h-11 cursor-pointer items-center font-semibold underline underline-offset-4 group-open:hidden">
                  {t("ongoing_more", { count: enCours.length - EN_COURS_MONTRES })}
                </summary>
                {lignes(enCours.slice(EN_COURS_MONTRES))}
              </details>
            )}
          </section>
        )}

        <div id="suivre" className="mt-10 flex scroll-mt-20 flex-wrap items-start gap-3">
          <Subscribe
            chemin={`/api/events/agenda.ics${flux.size > 0 ? `?${flux}` : ""}`}
            resume={choix.join(", ") || t("everything")}
          />
          <Link href="/evenements/proposer" className={ACTION}>
            <MessageSquarePlus className="size-5" aria-hidden="true" />
            {t("propose")}
          </Link>
          <Link href="/vie-etudiante" className={ACTION}>
            <UsersRound className="size-5" aria-hidden="true" />
            {t("find_group")}
          </Link>
        </div>

        <Sources etat={etat} />
      </div>
    </div>
  );
}
