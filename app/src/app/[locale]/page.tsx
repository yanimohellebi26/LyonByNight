import { ArrowRight } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Agenda } from "@/components/events/Agenda";
import { PlaceRow } from "@/components/guide/PlaceRow";
import { AskBox } from "@/components/home/AskBox";
import { DistrictPhotos } from "@/components/home/DistrictPhotos";
import { LyonPlan } from "@/components/home/LyonPlan";
import { JsonLd } from "@/components/shared/JsonLd";
import { Link } from "@/i18n/navigation";
import { parisToday } from "@/lib/calendar/paris";
import { getEvents } from "@/lib/data/events";
import { getGuide } from "@/lib/data/guide";
import { filterGuide, parseFilters, toListe } from "@/lib/guide/filters";
import type { Evenement } from "@/types";

async function loadTodayEvents(): Promise<Evenement[]> {
  try {
    return await getEvents({ period: "tonight" });
  } catch (err) {
    console.error("[home] events failed:", err);
    return [];
  }
}

const EVENTS_SHOWN = 5;
const PLACES_SHOWN = 5;

/** The five things people come for, in the words they would use. */
const ENTRIES = [
  ["tonight", "/explorer?univers=sortir"],
  ["week", "/evenements"],
  ["visit", "/visiter"],
  ["outing", "/sortie"],
  ["explore", "/explorer"],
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

export default async function HomePage() {
  const t = await getTranslations("home");
  const locale = await getLocale();
  const number = new Intl.NumberFormat(locale);

  const guide = getGuide();
  const evening = guide.filter((l) => l.univers === "sortir").length;
  const today = parisToday();
  const events = await loadTodayEvents();
  const lists = LISTS.map(([key, query]) => {
    const filters = parseFilters(new URLSearchParams(query));
    const { lieux } = filterGuide(guide, filters, 0);
    return {
      key,
      query,
      total: lieux.length,
      places: lieux.slice(0, PLACES_SHOWN).map(({ lieu }) => toListe(lieu, undefined, filters.visite)),
    };
  });

  return (
    <div className="mx-auto max-w-[84rem] px-4 md:px-8">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "WebSite",
          name: "Lyon Night Guide",
          description: t("meta"),
          url: "https://lyon-inky.vercel.app",
        }}
      />

      <section className="grid gap-x-12 gap-y-10 pb-16 pt-6 md:pt-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,34rem)] lg:items-start">
        <div>
          <h1 className="text-[3.25rem] leading-[0.92] sm:text-7xl xl:text-[5.5rem]">{t("hero_title")}</h1>
          <p className="mb-5 mt-3 max-w-[50ch] text-lg">{t("hero_subtitle", { count: number.format(guide.length) })}</p>
          <nav aria-label={t("entries")}>
            <ul className="border-t-2 border-primary" data-testid="home-entries">
              {ENTRIES.map(([key, href]) => (
                <li key={key} className="border-b">
                  <Link
                    href={href}
                    className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 py-2 hover:bg-secondary sm:max-lg:grid-cols-[15rem_minmax(0,1fr)_auto] sm:max-lg:py-2.5 xl:grid-cols-[15rem_minmax(0,1fr)_auto] xl:py-2.5"
                  >
                    <span className="font-display text-[1.75rem] font-extrabold leading-none decoration-signal decoration-[3px] underline-offset-4 group-hover:underline sm:text-[2rem]">
                      {t(`entry_${key}`)}
                    </span>
                    <span className="col-start-1 row-start-2 text-[0.95rem] leading-snug text-muted-foreground sm:max-lg:col-start-2 sm:max-lg:row-start-1 xl:col-start-2 xl:row-start-1">
                      {t(`entry_${key}_text`, { count: number.format(evening) })}
                    </span>
                    <ArrowRight
                      className="row-span-2 mr-1 size-5 transition-transform group-hover:translate-x-1 group-hover:text-signal sm:max-lg:row-span-1 xl:row-span-1"
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div className="mt-6">
            <AskBox />
          </div>
        </div>
        <LyonPlan />
      </section>

      <section className="pb-20">
        <h2 className="mb-5 text-4xl md:text-5xl">{t("today")}</h2>
        {events.length > 0 ? (
          <Agenda events={events.slice(0, EVENTS_SHOWN)} today={today} showDates={false} />
        ) : (
          <p className="border-t-2 border-primary py-4">{t("no_event_today")}</p>
        )}
        <p className="mt-3 flex flex-wrap gap-x-8">
          <MoreLink href="/evenements">{t("see_agenda")}</MoreLink>
          <MoreLink href="/vie-etudiante">{t("find_group")}</MoreLink>
        </p>
      </section>

      <section className="grid gap-x-12 gap-y-14 pb-20 xl:grid-cols-2">
        {lists.map(({ key, query, total, places }) => (
          <div key={key}>
            <h2 className="mb-5 text-4xl md:text-5xl">{t(key)}</h2>
            <ul className="border-t-2 border-primary">
              {places.map((lieu) => (
                <PlaceRow key={lieu.id} lieu={lieu} plan={false} />
              ))}
            </ul>
            <p className="mt-3">
              <MoreLink href={`/explorer?${query}`}>{t("see_all", { count: total })}</MoreLink>
            </p>
          </div>
        ))}
      </section>

      <section className="pb-20">
        <h2 className="mb-6 text-4xl md:text-5xl">{t("neighborhoods")}</h2>
        <DistrictPhotos />
      </section>
    </div>
  );
}
