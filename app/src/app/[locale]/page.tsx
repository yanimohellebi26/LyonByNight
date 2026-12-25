import Image from "next/image";
import type { Metadata } from "next";
import { Search } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Agenda } from "@/components/events/Agenda";
import { PlacePicture } from "@/components/guide/PlacePicture";
import { KindLinks } from "@/components/guide/KindLinks";
import { PlaceTile } from "@/components/guide/PlaceTile";
import { AskBox } from "@/components/home/AskBox";
import { DistrictPhotos } from "@/components/home/DistrictPhotos";
import { LyonPlan } from "@/components/home/LyonPlan";
import { JsonLd } from "@/components/shared/JsonLd";
import { PageMessages } from "@/i18n/PageMessages";
import { Link } from "@/i18n/navigation";
import { addDays, longDay, parisToday } from "@/lib/calendar/paris";
import { getEvents } from "@/lib/data/events";
import { getGuide } from "@/lib/data/guide";
import { ambiance } from "@/lib/data/photos";
import { filterGuide, parseFilters, toListe } from "@/lib/guide/filters";
import { canonical } from "@/lib/seo";
import type { Evenement } from "@/types";
import type { LieuListe } from "@/types/guide";

const EVENTS_SHOWN = 5;
const NEXT_SHOWN = 3;
/** Days ahead the agenda is read when nothing is on today. */
const AHEAD = 6;

/** The events of today or, on a day without any, those of the next day that has some. */
async function loadEvents(today: string): Promise<{ date: string; events: Evenement[] }> {
  try {
    for (let i = 0; i <= AHEAD; i++) {
      const date = addDays(today, i);
      const events = await getEvents({ period: "tonight", from: date });
      if (events.length > 0) return { date, events: events.slice(0, i === 0 ? EVENTS_SHOWN : NEXT_SHOWN) };
    }
  } catch (err) {
    console.error("[home] events failed:", err);
  }
  return { date: today, events: [] };
}

const PLACES_SHOWN = 4;

/** The six things people come for: the page, its photograph, and the district one that stands in for it. */
const ENTRIES = [
  ["tonight", "/ce-soir", "sortir", "terreaux"],
  ["week", "/evenements", "culture", "presquile"],
  ["visit", "/visiter", "patrimoine", "vieux-lyon"],
  ["meet", "/rencontrer", "etudiante", "guillotiere"],
  ["outing", "/sortie", "sorties", "part-dieu"],
  ["explore", "/explorer", "nature", "confluence"],
] as const;

/** Two short lists, each one a search of the explorer. */
const LISTS = [
  ["to_see", "visite=1"],
  ["cited", "univers=sortir&cite=1"],
] as const;

function MoreLink({ href, children }: { readonly href: string; readonly children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center font-semibold underline decoration-signal decoration-[3px] underline-offset-4 hover:decoration-primary"
    >
      {children}
    </Link>
  );
}

interface PlaceStripProps {
  readonly title: string;
  readonly more: string;
  readonly query: string;
  readonly places: readonly LieuListe[];
}

/** Four places side by side; on a phone they slide. */
function PlaceStrip({ title, more, query, places }: PlaceStripProps) {
  return (
    <section className="pb-16">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-x-8">
        <h2 className="text-4xl md:text-5xl">{title}</h2>
        <MoreLink href={`/explorer?${query}`}>{more}</MoreLink>
      </div>
      <ul className="scrollbar-hide -mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-1 pt-px *:w-[17rem] *:shrink-0 *:snap-start *:scroll-ml-4 md:mx-0 md:grid md:grid-cols-2 md:gap-5 md:px-0 md:*:w-auto xl:grid-cols-4">
        {places.map((lieu) => (
          <PlaceTile key={lieu.id} lieu={lieu} sizes="(min-width: 1280px) 20rem, (min-width: 768px) 45vw, 17rem" />
        ))}
      </ul>
    </section>
  );
}

export const generateMetadata = async (): Promise<Metadata> => canonical(await getLocale(), "");

export default async function HomePage() {
  const t = await getTranslations("home");
  const locale = await getLocale();
  const number = new Intl.NumberFormat(locale);

  const guide = getGuide();
  const today = parisToday();
  const hero = ambiance("hero-nuit", "presquile");
  const { date, events } = await loadEvents(today);
  const lists = LISTS.map(([key, query]) => {
    const filters = parseFilters(new URLSearchParams(query));
    const { lieux } = filterGuide(guide, filters, 0);
    return {
      key,
      query,
      total: lieux.length,
      // The first of the list, those that can be shown before the others.
      places: [...lieux.filter(({ lieu }) => lieu.photo), ...lieux.filter(({ lieu }) => !lieu.photo)]
        .slice(0, PLACES_SHOWN)
        .map(({ lieu }) => toListe(lieu, undefined, filters.visite)),
    };
  });

  return (
    <div>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "WebSite",
          name: "Lyon Night Guide",
          description: t("meta"),
          url: "https://lyon-inky.vercel.app",
        }}
      />

      <section className="night relative isolate">
        <Image
          src={hero.fichier}
          alt={hero.alt[locale === "en" ? "en" : "fr"]}
          fill
          priority
          sizes="100vw"
          className="-z-20 object-cover"
        />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/85 via-black/45 to-black/25" />
        <div className="mx-auto flex min-h-[22rem] max-w-[84rem] flex-col justify-end px-4 pb-20 pt-10 md:min-h-[32rem] md:px-8 md:pb-32">
          <h1 className="text-6xl leading-[0.95] sm:text-7xl md:text-8xl">{t("hero_title")}</h1>
          <p className="mt-3 max-w-[50ch] text-lg md:text-xl">
            {t("hero_subtitle", { count: number.format(guide.length) })}
          </p>
          <form
            action={`/${locale}/explorer`}
            role="search"
            className="mt-6 flex max-w-xl rounded-full bg-white p-1.5 text-[#24121f] focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-white"
          >
            <input
              type="search"
              name="q"
              aria-label={t("search_label")}
              placeholder={t("search_placeholder")}
              className="h-12 min-w-0 flex-1 bg-transparent pl-5 text-lg outline-none placeholder:text-[#695562]"
            />
            <button
              type="submit"
              aria-label={t("search_button")}
              className="flex h-12 shrink-0 items-center gap-2 rounded-full bg-[#c4124a] px-4 font-semibold text-white hover:bg-[#a30d3c] sm:px-6"
            >
              <Search className="size-5" aria-hidden="true" />
              <span className="hidden sm:inline">{t("search_button")}</span>
            </button>
          </form>
        </div>
      </section>

      <div className="mx-auto max-w-[84rem] px-4 md:px-8">
        <nav aria-label={t("entries")} className="relative z-10 -mt-14 pb-16 md:-mt-20">
          <ul className="grid grid-cols-2 gap-2.5 md:grid-cols-3 md:gap-4 xl:grid-cols-6" data-testid="home-entries">
            {ENTRIES.map(([key, href, name, quartier]) => (
              <li key={key}>
                <Link
                  href={href}
                  className="group flex h-full items-center overflow-hidden rounded-xl xl:flex-col xl:items-stretch bg-card shadow-[0_4px_18px_rgb(40_10_30/0.18)] ring-1 ring-border"
                >
                  <PlacePicture
                    photo={ambiance(name, quartier)}
                    univers="sortir"
                    sizes="(min-width: 1280px) 14vw, 7rem"
                    className="h-16 w-16 shrink-0 md:h-full md:min-h-28 md:w-24 xl:aspect-[4/3] xl:h-auto xl:min-h-0 xl:w-full"
                  />
                  <span className="block px-3 md:py-2 xl:p-3.5">
                    <span className="block font-display text-xl font-extrabold leading-none group-hover:text-primary xl:text-2xl xl:leading-tight">
                      {t(`entry_${key}`)}
                    </span>
                    <span className="mt-1 hidden text-[0.95rem] leading-snug text-muted-foreground lg:block">
                      {t(`entry_${key}_text`)}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        {lists.slice(0, 1).map((list) => (
          <PlaceStrip
            key={list.key}
            query={list.query}
            places={list.places}
            title={t(list.key)}
            more={t("see_all", { count: list.total })}
          />
        ))}
      </div>

      <section className="mb-16 bg-secondary py-12 md:py-16">
        <div className="mx-auto grid max-w-[84rem] items-center gap-x-14 gap-y-8 px-4 md:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,38rem)]">
          <div>
            <h2 className="text-4xl md:text-5xl">{t("map_title")}</h2>
            <p className="mt-3 max-w-[45ch] text-lg">{t("map_text")}</p>
            <p className="mt-4 flex gap-6 font-semibold">
              <span className="flex items-center gap-2">
                <span className="size-3 rounded-full bg-[var(--univers-sortir)]" aria-hidden="true" />
                {t("map_evening")}
              </span>
              <span className="flex items-center gap-2">
                <span className="size-3 rounded-full bg-[var(--univers-manger)]" aria-hidden="true" />
                {t("map_day")}
              </span>
            </p>
            <div className="mt-8">
              <h3 className="mb-3 text-2xl">{t("ask_title")}</h3>
              <AskBox />
            </div>
          </div>
          <LyonPlan />
        </div>
      </section>

      <div className="mx-auto max-w-[84rem] px-4 md:px-8">
        <section className="pb-16">
          <h2 className="mb-5 text-4xl first-letter:uppercase md:text-5xl">
            {date === today
              ? t("today")
              : date === addDays(today, 1)
                ? t("tomorrow", { day: longDay(date, locale, today) })
                : longDay(date, locale, today)}
          </h2>
          {events.length > 0 ? (
            <PageMessages names={["events", "agenda", "calendar"]}>
              <Agenda events={events} today={today} showDates={false} />
            </PageMessages>
          ) : (
            <p className="border-t py-4">{t("no_event_today")}</p>
          )}
          <p className="mt-3 flex flex-wrap gap-x-8">
            <MoreLink href="/evenements">{t("see_agenda")}</MoreLink>
            <MoreLink href="/vie-etudiante">{t("find_group")}</MoreLink>
          </p>
        </section>

        {lists.slice(1).map((list) => (
          <PlaceStrip
            key={list.key}
            query={list.query}
            places={list.places}
            title={t(list.key)}
            more={t("see_all", { count: list.total })}
          />
        ))}

        <section className="pb-20">
          <h2 className="mb-6 text-4xl md:text-5xl">{t("neighborhoods")}</h2>
          <DistrictPhotos />
          <KindLinks heading="h3" />
        </section>
      </div>
    </div>
  );
}
