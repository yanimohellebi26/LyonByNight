import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Navigation } from "lucide-react";
import { AddToCalendar } from "@/components/events/AddToCalendar";
import { EventLine } from "@/components/events/Agenda";
import { StreetPlan } from "@/components/map/StreetPlan";
import { JsonLd } from "@/components/shared/JsonLd";
import { ShareButton } from "@/components/shared/ShareButton";
import { ACTION_SECOND, LEFT_EDGE, LINK } from "@/components/sorties/styles";
import { Link } from "@/i18n/navigation";
import { addressOfEvent, alsoThatDay, directionsToEvent } from "@/lib/agenda/lieu";
import { formatDay, longDay } from "@/lib/calendar/paris";
import { getEventById, getEvents } from "@/lib/data/events";
import { isOnPlan } from "@/lib/geo/lyon-plan";
import { boxOfVenues } from "@/lib/geo/plan-view";
import { placeOfEvent } from "@/lib/sorties/lieux";
import { eventJsonLd } from "@/lib/guide/json-ld";
import { canonical } from "@/lib/seo";
import { eventPrice, formatHour, sentences } from "@/lib/utils/event-time";
import { EVENT_TYPE_LABELS } from "@/lib/utils/event-types";

interface PageProps {
  params: Promise<{ id: string }>;
}

const load = (id: string) => getEventById(decodeURIComponent(id));

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const event = await load((await params).id);
  const t = await getTranslations("event_page");
  if (!event) return { title: t("gone_title"), robots: { index: false } };
  const locale = await getLocale();
  const place = await placeOfEvent(event);
  const when = [longDay(event.date, locale), event.heure_debut && formatHour(event.heure_debut, locale), place?.nom]
    .filter(Boolean)
    .join(", ");
  const description = [when, sentences(event.description)].filter(Boolean).join(". ").slice(0, 200);
  return {
    title: `${event.titre}, Lyon Night Guide`,
    description,
    openGraph: { title: event.titre, description, type: "website", siteName: "Lyon Night Guide" },
    twitter: { card: "summary_large_image" },
    ...canonical(locale, `/evenement/${encodeURIComponent(event.id)}`),
  };
}

export default async function EvenementPage({ params }: PageProps) {
  const event = await load((await params).id);
  if (!event) notFound();

  const t = await getTranslations("event_page");
  const tEvents = await getTranslations("events");
  const tLieu = await getTranslations("lieu");
  const locale = await getLocale();
  const place = await placeOfEvent(event);
  const located = place && isOnPlan(place.coordonnees) ? [place] : [];
  const part = (options: Intl.DateTimeFormatOptions) => formatDay(event.date, locale, options);
  const sameDay = alsoThatDay(event, await getEvents({ date: event.date }));
  const address = place?.adresse ?? addressOfEvent(event);
  const directions = directionsToEvent(event, place);
  const text = sentences(event.description);
  const size = event.titre.length;
  const removed = event.url ? undefined : event.liens?.find((l) => l.disparu);

  return (
    <div className="pb-20">
      <JsonLd data={eventJsonLd(event, place, locale)} />
      <header
        className={`night ${located.length > 0 ? "lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(24rem,44vw)]" : ""}`}
      >
        <div className={`pb-8 pt-5 lg:flex lg:min-h-[30rem] lg:flex-col lg:justify-between lg:pb-10 ${LEFT_EDGE}`}>
          <Link
            href="/evenements"
            className="inline-flex min-h-11 items-center self-start underline underline-offset-4 hover:no-underline"
          >
            {t("back")}
          </Link>
          <div className="mt-4">
            <h1
              className={`leading-[0.9] [overflow-wrap:anywhere] ${size > 60 ? "text-4xl md:text-6xl" : size > 26 ? "text-5xl md:text-7xl" : "text-6xl md:text-8xl"}`}
            >
              {event.titre}
            </h1>
            <p className="mt-7 flex items-end gap-3">
              <span className="font-display text-[6.5rem] font-extrabold leading-[0.78]">
                {Number(event.date.slice(8))}
              </span>
              <span className="text-xl leading-snug">
                <span className="block font-bold first-letter:uppercase">{part({ weekday: "long" })}</span>
                <span className="block">{part({ month: "long", year: "numeric" })}</span>
                <span className="block">
                  {event.heure_debut ? formatHour(event.heure_debut, locale) : tEvents("time_unknown")}
                </span>
              </span>
            </p>
            {(place || address) && (
              <p className="mt-5 text-xl">
                {!place ? null : place.slug ? (
                  <Link
                    href={`/lieu/${place.slug}`}
                    className="block font-bold underline decoration-signal decoration-[3px] underline-offset-4"
                  >
                    {place.nom}
                  </Link>
                ) : (
                  <span className="block font-bold">{place.nom}</span>
                )}
                {address}
              </p>
            )}
          </div>
        </div>
        {located.length > 0 && (
          <div className="relative">
            <StreetPlan
              venues={located}
              activeId={located[0].id}
              box={boxOfVenues(located, { min: 300 })}
              label={t("plan", { name: located[0].nom })}
              className="h-64 w-full md:h-96 lg:absolute lg:inset-0 lg:h-full"
            />
          </div>
        )}
      </header>

      <div className="mx-auto grid max-w-[84rem] grid-cols-1 gap-x-16 gap-y-10 px-4 pt-8 md:px-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:pt-12">
        <div className="space-y-2 lg:order-2">
          <AddToCalendar event={event} lieu={place} />
          {directions && (
            <a
              href={directions}
              target="_blank"
              rel="noopener noreferrer"
              className={`${ACTION_SECOND} w-full`}
              data-testid="directions"
            >
              <Navigation className="size-5" aria-hidden="true" />
              {tLieu("directions")}
            </a>
          )}
          <Link href={`/sortie?evenement=${encodeURIComponent(event.id)}`} className={`${ACTION_SECOND} w-full`}>
            {t("organise")}
          </Link>
          <ShareButton title={event.titre} className="min-h-12 w-full justify-center text-lg font-semibold" />
        </div>
        <div>
          <p className="text-lg text-muted-foreground">
            {[
              tEvents(EVENT_TYPE_LABELS[event.type] ?? "type_other_single"),
              event.artiste,
              eventPrice(event.prix_entree, locale),
            ]
              .filter(Boolean)
              .join(", ")}
          </p>
          {text && <p className="mt-3 max-w-[62ch] text-xl leading-relaxed">{text}</p>}
          {event.url && (
            <p className="mt-4">
              <a href={event.url} target="_blank" rel="noopener noreferrer" className={LINK}>
                {t("source")}
              </a>
              <span className="block text-muted-foreground">{t("source_note")}</span>
            </p>
          )}
          {removed && (
            <p className="mt-4 max-w-[62ch]" data-testid="page-removed">
              {removed.lu_le ? t("removed", { date: formatDay(removed.lu_le, locale, { day: "numeric", month: "long" }) }) : t("removed_undated")}
            </p>
          )}
        </div>
        {sameDay.length > 0 && (
          <section className="lg:order-3 lg:col-span-2">
            <h2 className="mb-3 text-3xl md:text-4xl">{t("same_day")}</h2>
            <ul className="border-t border-border lg:grid lg:grid-cols-2 lg:gap-x-16">
              {sameDay.map((e) => (
                <EventLine key={e.id} event={e} className="border-b" />
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
