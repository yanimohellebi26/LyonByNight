import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Agenda } from "@/components/events/Agenda";
import { PhotoBand } from "@/components/shared/PhotoBand";
import { PlaceStrip } from "@/components/soir/PlaceStrip";
import { Refresh } from "@/components/soir/Refresh";
import { WherePicker } from "@/components/soir/WherePicker";
import { WayHome } from "@/components/soir/WayHome";
import { Link } from "@/i18n/navigation";
import { addDays, formatDay } from "@/lib/calendar/paris";
import { getEvents } from "@/lib/data/events";
import { getGuide } from "@/lib/data/guide";
import { ambiance } from "@/lib/data/photos";
import { filterGuide, parseFilters, toggleValue } from "@/lib/guide/filters";
import { weekMinute } from "@/lib/guide/hours";
import { clock } from "@/lib/guide/line";
import { evenementsDuSoir } from "@/lib/soir/evenements";
import { estBar, estRestaurant, estSortie, interet } from "@/lib/soir/lieux";
import { A_PIED, choisirPres, ouDe } from "@/lib/soir/ou";
import { choisir, classer, soireeDe, soireeDouteuse, type Soiree } from "@/lib/soir/soiree";
import { retour } from "@/lib/soir/transport";
import { canonical } from "@/lib/seo";
import type { Evenement } from "@/types";
import type { Lieu } from "@/types/guide";

/** What is open depends on the minute: never built in advance, never kept. */
export const dynamic = "force-dynamic";

const EVENTS_SHOWN = 8;
const PLACES_SHOWN = 4;
const LINK =
  "inline-flex min-h-11 items-center font-semibold underline decoration-signal decoration-[3px] underline-offset-4 hover:decoration-primary";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("tonight");
  return { title: t("meta_title"), description: t("meta_description"), ...canonical(await getLocale(), "/ce-soir") };
}

async function eventsOf(soiree: Soiree): Promise<readonly Evenement[] | null> {
  try {
    return evenementsDuSoir(await getEvents({ from: soiree.date }), soiree);
  } catch (err) {
    console.error("[ce-soir] events failed:", err);
    return null;
  }
}

interface TonightPageProps {
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function TonightPage({ searchParams }: TonightPageProps) {
  const [t, locale, params] = await Promise.all([getTranslations("tonight"), getLocale(), searchParams]);
  const ou = ouDe(params);
  const pinte = params.pinte === "1";
  // SOIR_INSTANT sets another time, for the tests and the screenshots.
  const now = process.env.SOIR_INSTANT ? new Date(process.env.SOIR_INSTANT) : new Date();
  const soiree = soireeDe(now);
  const { date, minute, phase } = soiree;
  const douteuse = soireeDouteuse(date);
  const events = await eventsOf(soiree);

  const guide = getGuide();
  const cheap = (l: Lieu) => !pinte || toggleValue(l, "pinte", undefined, date) === true;
  const bars = classer(guide.filter((l) => estBar(l) && cheap(l)), soiree);
  const tables = classer(guide.filter(estRestaurant), soiree);
  const sorties = classer(guide.filter((l) => estSortie(l) && cheap(l)), soiree);
  const pick = (lieux: readonly Lieu[]) =>
    ou
      ? choisirPres(lieux, ou.point, date, PLACES_SHOWN, interet)
      : choisir(lieux, date, PLACES_SHOWN, interet);

  const drink = pick(bars.ouverts);
  const eat = pick(tables.ouverts);
  const later = pick([...sorties.plusTard, ...tables.plusTard]);
  const shown = new Set([...drink, ...later].map((l) => l.id));
  const night = pick(sorties.nuit.filter((l) => !shown.has(l.id)));
  const around = ou ? `&pres=${ou.point.lat},${ou.point.lng}&rayon=${A_PIED}&tri=distance` : "";
  const happyQuery = `happy_maintenant=1${around}`;
  const happy = filterGuide(guide, parseFilters(new URLSearchParams(happyQuery)), weekMinute(now), "guides", date)
    .lieux.length;

  const day = (d: string) => formatDay(d, locale, { weekday: "long" });
  const full = formatDay(date, locale, { weekday: "long", day: "numeric", month: "long" });
  const when = phase === "nuit" ? t("night_of", { from: day(date), to: day(addDays(date, 1)) }) : full;
  const openTitle = douteuse
    ? t("open_usual", { day: day(date) })
    : phase === "avant"
      ? t("open_evening")
      : t("open_now");
  const strip = (lieux: readonly Lieu[]) => <PlaceStrip lieux={lieux} douteuse={douteuse} date={date} point={ou?.point} />;
  const happening = (
    <section className="mb-14" data-testid="tonight-events">
      <h2 className="mb-4 text-4xl md:text-5xl">{t("events")}</h2>
      {events === null || events.length === 0 ? (
        <p className="border-t border-border py-4">{t(events === null ? "events_down" : "no_events")}</p>
      ) : (
        <>
          <Agenda events={events.slice(0, EVENTS_SHOWN)} today={date} showDates={false} />
          {events.length > EVENTS_SHOWN && (
            <details className="group">
              <summary className={`${LINK} cursor-pointer group-open:hidden`}>
                {t("events_more", { count: events.length - EVENTS_SHOWN })}
              </summary>
              <Agenda events={events.slice(EVENTS_SHOWN)} today={date} showDates={false} />
            </details>
          )}
        </>
      )}
      <Link href="/evenements" className={LINK}>
        {t("agenda")}
      </Link>
    </section>
  );
  // Nothing on tonight, or a visitor who said where they are: the places answer first.
  const placesFirst = !events?.length || ou !== null || pinte;

  return (
    <div className="pb-8">
      <Refresh />
      <PhotoBand photo={ambiance("sortir", "terreaux")}>
        <h1 className="text-5xl md:text-7xl">{t("title")}</h1>
        <p className="mt-3 text-lg md:text-xl">
          <span className="inline-block first-letter:uppercase">{when}</span>
          {". "}
          {t("clock", { time: clock(minute, locale) })}
        </p>
        {douteuse && (
          <p className="mt-4 w-fit rounded-lg bg-signal px-3 py-2 font-semibold text-signal-foreground" data-testid="doubt">
            {t("doubt")}
          </p>
        )}
      </PhotoBand>

      <div className="mx-auto max-w-[84rem] px-4 pt-5 md:px-8 md:pt-8">
        <WherePicker quartier={ou?.quartier?.id ?? null} pres={ou && !ou.quartier ? String(params.pres) : null} pinte={pinte} />
        {!placesFirst && happening}

        <section className="mb-14" data-testid="tonight-open">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-x-8">
            <h2 className="text-4xl md:text-5xl">{openTitle}</h2>
            <p className="flex flex-wrap gap-x-6">
              {happy > 0 && (
                <Link href={`/explorer?${happyQuery}`} className={LINK}>
                  {t("happy", { count: happy })}
                </Link>
              )}
              <Link
                href={`/explorer?univers=sortir${phase !== "avant" && !douteuse ? "&ouvert=maintenant" : ""}${pinte ? "&pinte=1" : ""}${around}`}
                className={LINK}
              >
                {t("all_places")}
              </Link>
            </p>
          </div>
          {drink.length + eat.length === 0 && <p className="border-t border-border py-4">{t(ou || pinte ? "none_here" : "none_open")}</p>}
          {drink.length > 0 && (
            <>
              <h3 className="mb-3 text-xl font-semibold">{t("drink")}</h3>
              {strip(drink)}
            </>
          )}
          {eat.length > 0 && (
            <>
              <h3 className="mb-3 mt-8 text-xl font-semibold">{t("eat")}</h3>
              {strip(eat)}
            </>
          )}
        </section>

        {later.length > 0 && (
          <section className="mb-14" data-testid="tonight-later">
            <h2 className="mb-4 text-4xl md:text-5xl">{t(douteuse ? "later_usual" : "later")}</h2>
            {strip(later)}
          </section>
        )}

        {night.length > 0 && (
          <section className="mb-14" data-testid="tonight-night">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-x-8">
              <h2 className="text-4xl md:text-5xl">{t("night")}</h2>
              <Link href={`/explorer?univers=sortir&genre=club${ou ? `&pres=${ou.point.lat},${ou.point.lng}&tri=distance` : ""}`} className={LINK}>
                {t("all_clubs")}
              </Link>
            </div>
            {strip(night)}
          </section>
        )}

        {placesFirst && happening}

        <WayHome retour={retour(soiree)} douteuse={douteuse} />
        <p className="mb-8 max-w-[70ch] text-[0.95rem] text-muted-foreground">{t("method")}</p>
      </div>
    </div>
  );
}
