import { readFileSync } from "fs";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { LieuEvents } from "@/components/cards/LieuEvents";
import { LieuRow } from "@/components/cards/LieuRow";
import { LieuMapSection } from "@/components/map/LieuMapSection";
import { FavoriteButton } from "@/components/shared/FavoriteButton";
import { JsonLd } from "@/components/shared/JsonLd";
import { LieuPhoto } from "@/components/shared/LieuPhoto";
import { OpenStatusBadge } from "@/components/shared/OpenStatusBadge";
import { PhotoGallery } from "@/components/shared/PhotoGallery";
import { ShareButton } from "@/components/shared/ShareButton";
import { StickyActionBar } from "@/components/shared/StickyActionBar";
import { getDataFilePath } from "@/lib/utils/data-path";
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
  const to = streetOf(lieu.adresse) ? `${lieu.nom}, ${lieu.adresse}` : `${lieu.coordonnees?.lat},${lieu.coordonnees?.lng}`;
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
    .slice(0, 6)
    .map((l) => translateLieu(l, locale));

  return (
    <div className="mx-auto max-w-[84rem] px-4 pb-36 pt-6 md:px-8 md:pb-24 md:pt-8">
      <JsonLd type="lieu" lieu={lieu} />

      <header className="mb-8 border-b-2 border-primary pb-5">
        <div className="mb-3 flex items-center justify-between">
          <Link href="/explorer" className="min-h-9 underline underline-offset-4 hover:no-underline">
            {t("back_to_list")}
          </Link>
          <div className="hidden gap-6 md:flex">
            <FavoriteButton lieuId={lieu.id} />
            <ShareButton title={lieu.nom} />
          </div>
        </div>
        <h1 className="text-6xl leading-[0.9] md:text-8xl">{lieu.nom}</h1>
        <p className="mt-3 text-lg">
          {lieu.type === "club" ? t("type_club") : t("type_bar")}, {place}
          <OpenStatusBadge horaires={rawLieu.horaires} />
        </p>
      </header>

      <div className="mb-14 grid gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="relative aspect-[4/3] overflow-hidden bg-secondary lg:order-2">
          <LieuPhoto lieu={lieu} sizes="(max-width: 1024px) 100vw, 640px" priority wide />
        </div>

        <div>
          <dl className="border-t">
            {lieu.note !== null && (
              <Fact label={t("rating")}>
                {rating(lieu.note, locale)}
                <span className="font-normal text-muted-foreground">/5</span>
              </Fact>
            )}
            <Fact label={t("price")}>
              {lieu.prix.fourchette} <span className="font-normal">{priceName}</span>
              {lieu.prix.pinte_moy && (
                <span className="block font-normal">{t("pint_price", { price: euros(lieu.prix.pinte_moy, locale) })}</span>
              )}
              {lieu.prix.cocktail_moy && (
                <span className="block font-normal">
                  {t("cocktail_price", { price: euros(lieu.prix.cocktail_moy, locale) })}
                </span>
              )}
            </Fact>
            {lieu.musique.length > 0 && <Fact label={t("music")}>{lieu.musique.join(", ")}</Fact>}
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

      {similar.length > 0 && (
        <section>
          <h2 className="mb-4 text-4xl">{t("explore_similar")}</h2>
          <ul className="border-t-2 border-primary">
            {similar.map((s) => (
              <LieuRow key={s.id} lieu={s} />
            ))}
          </ul>
        </section>
      )}

      <StickyActionBar
        lieuId={lieu.id}
        lieuNom={lieu.nom}
        directions={street || lieu.coordonnees ? directionsTo(lieu) : null}
      />
    </div>
  );
}
