import { readFileSync } from "fs";
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { LieuRow } from "@/components/cards/LieuRow";
import { Agenda } from "@/components/events/Agenda";
import { AskBox } from "@/components/home/AskBox";
import { DistrictPhotos } from "@/components/home/DistrictPhotos";
import { LyonPlan } from "@/components/home/LyonPlan";
import { JsonLd } from "@/components/shared/JsonLd";
import { getEvents } from "@/lib/data/events";
import { getDataFilePath } from "@/lib/utils/data-path";
import { translateEvent, translateLieu } from "@/lib/utils/translations";
import type { Evenement, Lieu } from "@/types";

let cachedLieux: Lieu[] | null = null;

function loadLieux(): Lieu[] {
  cachedLieux ??= JSON.parse(readFileSync(getDataFilePath("merged-geocoded.json"), "utf-8")) as Lieu[];
  return cachedLieux;
}

async function loadTodayEvents(): Promise<Evenement[]> {
  try {
    return await getEvents({ period: "tonight" });
  } catch (err) {
    console.error("[home] events failed:", err);
    return [];
  }
}

const EVENTS_SHOWN = 5;
const LIEUX_SHOWN = 10;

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

  const lieux = loadLieux();
  const today = new Date().toISOString().slice(0, 10);
  const events = (await loadTodayEvents()).map((e) => translateEvent(e, locale));

  /* Venues whose line is complete: a street, music and a drink price */
  const programme = lieux
    .filter((l) => l.musique.length > 0 && (l.prix.pinte_moy || l.prix.cocktail_moy) && l.arrondissement && /\d{5}/.test(l.adresse))
    .sort((a, b) => (b.note ?? 0) - (a.note ?? 0) || a.nom.localeCompare(b.nom, "fr"))
    .slice(0, LIEUX_SHOWN)
    .map((l) => translateLieu(l, locale));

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

      <section className="grid gap-x-12 gap-y-10 pb-16 pt-8 md:pt-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,36rem)] lg:items-start">
        <div className="lg:pt-6">
          <h1 className="text-[3.25rem] leading-[0.92] sm:text-7xl xl:text-[6rem]">{t("hero_title")}</h1>
          <p className="mb-8 mt-5 max-w-[46ch] text-lg">
            {t("hero_subtitle", {
              bars: lieux.filter((l) => l.type === "bar").length,
              clubs: lieux.filter((l) => l.type === "club").length,
            })}
          </p>
          <AskBox />
        </div>
        <LyonPlan lieux={lieux} />
      </section>

      <section className="pb-20">
        <h2 className="mb-5 text-4xl md:text-5xl">{t("today")}</h2>
        {events.length > 0 ? (
          <Agenda events={events.slice(0, EVENTS_SHOWN)} today={today} showDates={false} />
        ) : (
          <p className="border-t-2 border-primary py-4">{t("no_event_today")}</p>
        )}
        <p className="mt-3">
          <MoreLink href="/evenements">{t("see_agenda")}</MoreLink>
        </p>
      </section>

      <section className="pb-20">
        <h2 className="mb-5 text-4xl md:text-5xl">{t("programme")}</h2>
        <ul className="border-t-2 border-primary">
          {programme.map((lieu) => (
            <LieuRow key={lieu.id} lieu={lieu} />
          ))}
        </ul>
        <p className="mt-3">
          <MoreLink href="/explorer">{t("see_all", { count: lieux.length })}</MoreLink>
        </p>
      </section>

      <section className="pb-20">
        <h2 className="mb-6 text-4xl md:text-5xl">{t("neighborhoods")}</h2>
        <DistrictPhotos />
      </section>
    </div>
  );
}
