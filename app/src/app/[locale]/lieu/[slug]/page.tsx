import { readFileSync } from "fs";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { LieuEvents } from "@/components/cards/LieuEvents";
import { GuideRow } from "@/components/cards/GuideRow";
import { LieuMapSection } from "@/components/map/LieuMapSection";
import { NightWeek } from "@/components/night/NightBar";
import { VenuePlan } from "@/components/plan/VenuePlan";
import { FavoriteButton } from "@/components/shared/FavoriteButton";
import { JsonLd } from "@/components/shared/JsonLd";
import { LieuPhoto } from "@/components/shared/LieuPhoto";
import { OpenStatusBadge } from "@/components/shared/OpenStatusBadge";
import { PhotoGallery } from "@/components/shared/PhotoGallery";
import { ShareButton } from "@/components/shared/ShareButton";
import { StickyActionBar } from "@/components/shared/StickyActionBar";
import { isOnPlan } from "@/lib/geo/lyon-plan";
import { distanceBetween, formatDistance } from "@/lib/geo/route";
import { getDataFilePath } from "@/lib/utils/data-path";
import { openingHours } from "@/lib/utils/horaires";
import { cityOf, describe, euros, isFeatureList, rating, streetOf } from "@/lib/utils/lieu-line";
import { translateLieu } from "@/lib/utils/translations";
import type { Lieu } from "@/types";

interface LieuPageProps {
  params: Promise<{ slug: string; locale: string }>;
}

let cachedLieux: Lieu[] | null = null;

function loadLieux(): Lieu[] {
  if (cachedLieux) return cachedLieux;
  try {
    cachedLieux = JSON.parse(readFileSync(getDataFilePath("merged-geocoded.json"), "utf-8")) as Lieu[];
  } catch (primaryErr) {
    console.error("[loadLieux] primary file failed:", primaryErr);
    cachedLieux = JSON.parse(readFileSync(getDataFilePath("merged.json"), "utf-8")) as Lieu[];
  }
  return cachedLieux;
}

/** By slug; events link to a venue by its id. */
const findLieu = (key: string) => loadLieux().find((l) => l.slug === key) ?? loadLieux().find((l) => l.id === key);

const DAYS = [
  ["lundi", "day_mon"],
  ["mardi", "day_tue"],
  ["mercredi", "day_wed"],
  ["jeudi", "day_thu"],
  ["vendredi", "day_fri"],
  ["samedi", "day_sat"],
  ["dimanche", "day_sun"],
] as const;

export async function generateMetadata({ params }: LieuPageProps): Promise<Metadata> {
  const { slug } = await params;
  const lieu = findLieu(slug);
  const t = await getTranslations("lieu");
  if (!lieu) return { title: t("not_found") };

  const kind = lieu.type === "club" ? t("type_club") : t("type_bar");
  const description = isFeatureList(lieu)
    ? [kind, lieu.adresse, lieu.specificites.join(", ")].filter(Boolean).join(". ").slice(0, 160)
    : describe(lieu.description).slice(0, 160);

  return {
    title: `${lieu.nom}, Lyon Night Guide`,
    description,
    openGraph: { title: lieu.nom, description, type: "website" },
  };
}

function Fact({ label, children }: { readonly label: string; readonly children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-x-4 border-b py-2.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-semibold">{children}</dd>
    </div>
  );
}

/** Google Maps route, to the address when it has a street, else to the coordinates. */
function directionsTo(lieu: Lieu): string {
  const to = streetOf(lieu.adresse)
    ? `${lieu.nom}, ${lieu.adresse}`
    : `${lieu.coordonnees?.lat},${lieu.coordonnees?.lng}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(to)}`;
}

const LINK =
  "inline-flex min-h-11 items-center font-semibold underline decoration-signal decoration-[3px] underline-offset-4 hover:decoration-primary";

export default async function LieuPage({ params }: LieuPageProps) {
  const { slug } = await params;
  const rawLieu = findLieu(slug);
  if (!rawLieu) notFound();

  const t = await getTranslations("lieu");
  const locale = await getLocale();
  const lieu = translateLieu(rawLieu, locale);

  const street = streetOf(lieu.adresse);
  const city = cityOf(lieu.arrondissement);
  const place = [street, lieu.quartier, city].filter(Boolean).join(", ") || "Lyon";
  const hours = lieu.horaires?.texte
    ? lieu.horaires.texte.split(/,\s*/)
    : DAYS.filter(([d]) => lieu.horaires?.[d]).map(([d, key]) => `${t(key)} ${lieu.horaires![d]}`);
  const priceName = { "€": t("price_budget"), "€€": t("price_mid"), "€€€": t("price_upscale") }[lieu.prix.fourchette];
  const listOnly = isFeatureList(lieu);
  /* Without a photo or a text, the facts take the whole width. */
  const story = Boolean(lieu.photo_cover || (lieu.description && !listOnly) || lieu.resume_avis);

  const weekKnown = openingHours(rawLieu.horaires) !== null;

  /* Neighbours, nearest first, as the crow flies: only between addresses with a street number */
  const numbered = (l: Lieu) => /\d/.test(streetOf(l.adresse) ?? "");
  const nearby = loadLieux()
    .flatMap((l) => {
      const km = l.id === lieu.id ? null : distanceBetween(rawLieu, l);
      return km === null ? [] : [{ lieu: l, km }];
    })
    .sort((a, b) => a.km - b.km);
  const neighbours = isOnPlan(rawLieu.coordonnees)
    ? nearby.filter(({ km }) => km < 1.6).map(({ lieu: l }) => l)
    : loadLieux().filter((l) => l.id !== lieu.id && l.arrondissement === rawLieu.arrondissement);
  const around = neighbours.map(({ id, nom, slug: s, coordonnees }) => ({ id, nom, slug: s, coordonnees }));

  /* Same category, or same type with music in common; best rated first */
  const similar = loadLieux()
    .filter(
      (l) =>
        l.id !== lieu.id &&
        (l.categorie === rawLieu.categorie ||
          (l.type === rawLieu.type && l.musique.some((m) => rawLieu.musique.includes(m))))
    )
    .sort(
      (a, b) =>
        Number(b.arrondissement === rawLieu.arrondissement) - Number(a.arrondissement === rawLieu.arrondissement) ||
        (b.note ?? 0) - (a.note ?? 0)
    )
    .slice(0, 5)
    .map((l) => translateLieu(l, locale));
  const steps = numbered(rawLieu) ? nearby.filter(({ lieu: l, km }) => numbered(l) && km < 1).slice(0, 5) : [];

  return (
    <div className="pb-36 md:pb-24">
      <JsonLd type="lieu" lieu={lieu} />

      <header className="night">
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(24rem,44vw)]">
          <div
            className={`flex flex-col px-4 py-6 md:px-8 md:py-8 lg:pl-[max(2rem,calc((100vw-84rem)/2+2rem))] lg:pr-10 ${weekKnown ? "lg:min-h-[34rem]" : "lg:min-h-[27rem]"}`}
          >
            <div className="flex items-center justify-between">
              <Link
                href="/explorer"
                className="flex min-h-9 items-center underline underline-offset-4 hover:no-underline"
              >
                {t("back_to_list")}
              </Link>
              <div className="hidden gap-6 md:flex">
                <FavoriteButton lieuId={lieu.id} />
                <ShareButton title={lieu.nom} />
              </div>
            </div>
            <div className="py-8 lg:my-auto">
              <h1
                className={`leading-[0.9] ${lieu.nom.length > 26 ? "text-5xl md:text-7xl" : lieu.nom.length > 14 ? "text-6xl md:text-8xl" : "text-7xl md:text-9xl"}`}
              >
                {lieu.nom}
              </h1>
              <p className="mt-4 text-lg">
                {lieu.type === "club" ? t("type_club") : t("type_bar")}, {place}
                <OpenStatusBadge horaires={rawLieu.horaires} />
              </p>
            </div>
            {weekKnown && (
              <div className="max-w-xl">
                <NightWeek horaires={rawLieu.horaires} />
              </div>
            )}
          </div>
          <VenuePlan
            venue={{ id: lieu.id, nom: lieu.nom, coordonnees: lieu.coordonnees }}
            around={around}
            district={lieu.arrondissement}
            className="h-72 w-full md:h-96 lg:h-auto"
          />
        </div>
      </header>

      <div className="mx-auto max-w-[84rem] px-4 pt-10 md:px-8 md:pt-12">
        <div className={`mb-14 grid gap-x-12 gap-y-8 ${story ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]" : ""}`}>
          <div>
            <dl
              className={
                story ? "border-t" : "border-t lg:columns-2 lg:gap-x-12 lg:border-t-0 lg:[&>div]:break-inside-avoid"
              }
            >
              {lieu.note !== null && (
                <Fact label={t("rating")}>
                  {rating(lieu.note, locale)}
                  <span className="font-normal text-muted-foreground">/5</span>
                </Fact>
              )}
              <Fact label={t("price")}>
                {lieu.prix.fourchette} <span className="font-normal">{priceName}</span>
                {lieu.prix.pinte_moy && (
                  <span className="block font-normal">
                    {t("pint_price", { price: euros(lieu.prix.pinte_moy, locale) })}
                  </span>
                )}
                {lieu.prix.cocktail_moy && (
                  <span className="block font-normal">
                    {t("cocktail_price", { price: euros(lieu.prix.cocktail_moy, locale) })}
                  </span>
                )}
              </Fact>
              {lieu.musique.length > 0 && <Fact label={t("music")}>{lieu.musique.join(", ")}</Fact>}
              {!weekKnown && (
                <Fact label={t("hours")}>
                  {hours.length > 0 ? (
                    hours.map((line) => (
                      <span key={line} className="block">
                        {line}
                      </span>
                    ))
                  ) : (
                    <span className="font-normal text-muted-foreground">{t("hours_unknown")}</span>
                  )}
                </Fact>
              )}
              <Fact label={t("category")}>{lieu.categorie}</Fact>
              {lieu.clientele && <Fact label={t("clientele")}>{lieu.clientele}</Fact>}
              {lieu.capacite && <Fact label={t("capacity")}>{t("places", { count: lieu.capacite })}</Fact>}
              {lieu.telephone && (
                <Fact label={t("phone")}>
                  <a href={`tel:${lieu.telephone.replace(/\s/g, "")}`} className="underline underline-offset-4">
                    {lieu.telephone}
                  </a>
                </Fact>
              )}
            </dl>
          </div>

          <div className="[&>*:first-child]:mt-0">
            {lieu.photo_cover && (
              <div className="relative aspect-[3/2] overflow-hidden bg-secondary">
                <LieuPhoto lieu={lieu} sizes="(max-width: 1024px) 100vw, 640px" priority wide />
              </div>
            )}
            {lieu.description && !listOnly && <p className="mt-6 max-w-[62ch] text-lg">{describe(lieu.description)}</p>}
            {lieu.specificites.length > 0 && !(rawLieu.specificites.length === 1 && !listOnly) && (
              <ul className="mt-5 flex flex-wrap gap-1.5" aria-label={t("features")}>
                {lieu.specificites.map((spec) => (
                  <li key={spec} className="rounded-sm bg-secondary px-2 py-1 text-[0.95rem]">
                    {describe(spec) || spec}
                  </li>
                ))}
              </ul>
            )}
            {lieu.resume_avis && (
              <div className="mt-6 max-w-[62ch]">
                <h2 className="mb-2 text-3xl">{t("reviews_summary")}</h2>
                <p>{describe(lieu.resume_avis)}</p>
              </div>
            )}

            <p className="mt-5 flex flex-wrap gap-x-6">
              {lieu.site_web && (
                <a href={lieu.site_web} target="_blank" rel="noopener noreferrer" className={LINK}>
                  {t("website")}
                </a>
              )}
              {lieu.instagram && (
                <a
                  href={
                    lieu.instagram.startsWith("http")
                      ? lieu.instagram
                      : `https://instagram.com/${lieu.instagram.replace("@", "")}`
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className={LINK}
                >
                  Instagram
                </a>
              )}
            </p>
          </div>
        </div>

        <PhotoGallery photos={lieu.photos} alt={lieu.nom} />

        <LieuEvents lieuId={lieu.id} />

        {lieu.coordonnees && (
          <LieuMapSection
            lat={lieu.coordonnees.lat}
            lng={lieu.coordonnees.lng}
            name={lieu.nom}
            slug={lieu.slug}
            adresse={lieu.adresse}
            googleMaps={lieu.google_maps}
          />
        )}

        <div className="grid gap-x-12 gap-y-12 xl:grid-cols-2">
          {steps.length > 0 && (
            <section>
              <h2 className="mb-4 text-4xl">
                {t("nearby")}
                <span className="mt-1 block font-sans text-base font-normal text-muted-foreground">
                  {t("nearby_note")}
                </span>
              </h2>
              <ul className="border-t-2 border-primary">
                {steps.map(({ lieu: l, km }) => (
                  <GuideRow key={l.id} lieu={translateLieu(l, locale)} lead={formatDistance(km, locale)} />
                ))}
              </ul>
            </section>
          )}
          {similar.length > 0 && (
            <section>
              <h2 className="mb-4 text-4xl">
                {t("explore_similar")}
                <span className="mt-1 block font-sans text-base font-normal text-muted-foreground">
                  {t("similar_note")}
                </span>
              </h2>
              <ul className="border-t-2 border-primary">
                {similar.map((s) => (
                  <GuideRow key={s.id} lieu={s} />
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>

      <StickyActionBar
        lieuId={lieu.id}
        lieuNom={lieu.nom}
        directions={street || lieu.coordonnees ? directionsTo(lieu) : null}
      />
    </div>
  );
}
