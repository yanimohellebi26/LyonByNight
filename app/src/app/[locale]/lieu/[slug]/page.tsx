import Image from "next/image";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound, permanentRedirect } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { LieuEvents } from "@/components/cards/LieuEvents";
import { GoogleRating } from "@/components/guide/GoogleRating";
import { DrinkFacts } from "@/components/guide/DrinkFacts";
import { HoursWeek, OpenState } from "@/components/guide/Hours";
import { KindsOf } from "@/components/guide/KindLinks";
import { PlaceRow } from "@/components/guide/PlaceRow";
import { LieuMapSection } from "@/components/map/LieuMapSection";
import { VenuePlan } from "@/components/plan/VenuePlan";
import { FavoriteButton } from "@/components/shared/FavoriteButton";
import { JsonLd } from "@/components/shared/JsonLd";
import { ShareButton } from "@/components/shared/ShareButton";
import { StickyActionBar } from "@/components/shared/StickyActionBar";
import { descriptionIn } from "@/lib/data/descriptions";
import { getLieu } from "@/lib/data/guide";
import { photoOf } from "@/lib/data/photos";
import { around, type Neighbour } from "@/lib/guide/around";
import { lyonDate } from "@/lib/guide/hours";
import { inLanguage, listInLanguage } from "@/lib/guide/english";
import { toListe } from "@/lib/guide/filters";
import { lieuJsonLd } from "@/lib/guide/json-ld";
import { isBare } from "@/lib/guide/kinds";
import { duration, euros, latestSource, placeLine, unconfirmedSince, zoneOf } from "@/lib/guide/line";
import { placePhrase } from "@/lib/guide/phrase";
import { directionsTo, reportUrl } from "@/lib/guide/links";
import { placeTitle } from "@/lib/guide/title";
import { canonical } from "@/lib/seo";
import type { Lieu, Source } from "@/types/guide";

interface LieuPageProps {
  params: Promise<{ slug: string; locale: string }>;
}

/** What the place is, in words: "Bar, Cocktails", "Restaurant, italien". */
async function kindOf(lieu: Lieu): Promise<string> {
  const [tGenre, tCuisine] = await Promise.all([getTranslations("genres"), getTranslations("cuisine")]);
  return [
    ...lieu.genres.map((g) => tGenre(g as "bar")),
    ...lieu.cuisine.flatMap((c) => (tCuisine.has(c as "french") ? [tCuisine(c as "french")] : [])),
  ].join(", ");
}

/** "museedesconfluences.fr", with its last word ("tarifs") when several pages of the site are cited. */
function siteName(url: string, all: readonly string[]): string {
  const { hostname, pathname } = new URL(url);
  const site = hostname.replace("www.", "");
  const page = pathname.split("/").filter(Boolean).at(-1);
  const alone = all.filter((other) => new URL(other).hostname === hostname).length === 1;
  return alone || !page
    ? site
    : `${site}, ${decodeURIComponent(page)
        .replace(/\.\w+$/, "")
        .replaceAll("-", " ")}`;
}

export async function generateMetadata({ params }: LieuPageProps): Promise<Metadata> {
  const lieu = getLieu((await params).slug);
  if (!lieu) return { title: (await getTranslations("lieu"))("not_found") };
  const text = lieu.description && descriptionIn(lieu.description, await getLocale()).text;
  const description = [await kindOf(lieu), placeLine(lieu), text].filter(Boolean).join(". ").slice(0, 160);
  return {
    title: `${placeTitle(lieu, (await getTranslations("genres"))(lieu.genres[0] as "bar"))} | Lyon Night Guide`,
    description,
    ...canonical(await getLocale(), `/lieu/${lieu.slug}`),
    // Nothing to read there but a name and a position: open to visitors, not offered to search engines.
    ...(isBare(lieu) && { robots: { index: false, follow: true } }),
    openGraph: {
      title: lieu.nom,
      description,
      type: "website",
      // Said again here: what a page writes replaces the whole block of the layout.
      images: [lieu.photo?.fichier ?? "/partage.jpg"],
    },
  };
}

function Fact({ label, children }: { readonly label: string; readonly children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-x-4 border-b py-2.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-semibold">{children}</dd>
    </div>
  );
}

const BOOKING = { inutile: "booking_no", conseillée: "booking_advised", obligatoire: "booking_needed" } as const;

const LINK = "underline decoration-signal decoration-[3px] underline-offset-4 hover:decoration-primary";
const BUTTON = "flex min-h-12 items-center rounded-full px-5 font-semibold";

/** "2026-05" → "mai 2026", "2024-06-04" → "4 juin 2024". */
function dateText(date: string | null, locale: string): string | null {
  if (!date) return null;
  const [year, month, day] = date.split("-").map(Number);
  if (!month) return String(year);
  return new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "fr-FR", {
    year: "numeric",
    month: "long",
    day: day ? "numeric" : undefined,
    timeZone: "UTC",
  }).format(Date.UTC(year, month - 1, day || 1));
}

function SourceList({ items, locale }: { readonly items: readonly Source[]; readonly locale: string }) {
  return (
    <ul>
      {items.map((s) => (
        <li key={s.url + s.nom} className="border-b py-2">
          <a href={s.url} target="_blank" rel="noopener noreferrer" className={`font-semibold ${LINK}`}>
            {s.nom}
          </a>
          {s.date && <span className="ml-2 text-muted-foreground">{dateText(s.date, locale)}</span>}
        </li>
      ))}
    </ul>
  );
}

export default async function LieuPage({ params }: LieuPageProps) {
  const { slug } = await params;
  const lieu = getLieu(slug);
  if (!lieu) notFound();
  const locale = await getLocale();
  // An id, or the page of a record merged into this one.
  if (slug !== lieu.slug) permanentRedirect(`/${locale}/lieu/${lieu.slug}`);

  const t = await getTranslations("lieu");
  const lang = locale === "en" ? "en" : "fr";
  const kind = await kindOf(lieu);
  const [tPhrase, tCuisine] = await Promise.all([getTranslations("phrase"), getTranslations("cuisine")]);
  const phrase = placePhrase(lieu, tPhrase, (id) => tCuisine(id as "french"), locale);
  const place = placeLine(lieu);
  const directions = directionsTo(lieu);
  const { all, same, others } = around(lieu);
  const photo = photoOf(lieu.slug);
  const about = lieu.description ? descriptionIn(lieu.description, locale) : null;

  /* A field of the first version of the site, not checked since */
  const indicative = (field: string) =>
    lieu.non_verifie.includes(field) && (
      <span className="block text-sm font-normal text-muted-foreground">{t("indicative")}</span>
    );
  const yesNo = (value: boolean | null) => value !== null && t(value ? "yes" : "no");
  const [low, high] = [lieu.tarif_min, lieu.tarif_max].filter((n) => n !== null).sort((a, b) => a - b);
  const visite = lieu.visite;
  const latest = dateText(latestSource(lieu), locale);

  /** Written in French in the record: in English where a translation exists. */
  const noted = (text: string | null | undefined, className?: string) => {
    if (!text) return null;
    const said = inLanguage(text, locale);
    return (
      <span lang={said.lang} className={className}>
        {said.text}
      </span>
    );
  };
  const fee =
    visite && visite.tarif_plein_eur !== null
      ? visite.tarif_plein_eur === 0
        ? t("free")
        : euros(visite.tarif_plein_eur, locale)
      : lieu.gratuit
        ? t("free")
        : low !== undefined &&
          (high !== undefined && high !== low
            ? t("fee_range", { from: euros(low, locale), to: euros(high, locale) })
            : euros(low, locale));
  const studentFee = visite?.tarif_etudiant_eur ?? null;

  const facts: readonly (readonly [string, React.ReactNode])[] = [
    [t("drinks"), lieu.tarif && <DrinkFacts tarif={lieu.tarif} sources />],
    [t("visit_time"), visite?.duree_min && duration(visite.duree_min)],
    [
      t("fee"),
      (fee || visite?.note_tarif) && (
        <>
          {fee}
          {noted(visite?.note_tarif, `block font-normal ${fee ? "text-sm text-muted-foreground" : ""}`)}
        </>
      ),
    ],
    [
      t("student_fee"),
      studentFee !== null &&
        studentFee !== visite?.tarif_plein_eur &&
        (studentFee === 0 ? t("free") : euros(studentFee, locale)),
    ],
    [
      t("best_time"),
      visite?.moments?.length && visite.moments.map((m) => t(`moment_${m}` as "moment_soir")).join(", "),
    ],
    [t("booking"), visite?.reservation && t(BOOKING[visite.reservation])],
    [t("season"), noted(visite?.saison)],
    [t("closures"), noted(visite?.fermetures)],
    [t("transport"), noted(visite?.transport)],
    [
      t("music"),
      lieu.musique.length > 0 && (
        <>
          <span>{listInLanguage(lieu.musique, locale)}</span>
          {indicative("musique")}
        </>
      ),
    ],
    [t("mood"), lieu.ambiance.length > 0 && listInLanguage(lieu.ambiance, locale)],
    [t("terrace"), yesNo(lieu.terrasse)],
    [t("food"), yesNo(lieu.manger)],
    ["Wi-Fi", yesNo(lieu.wifi)],
    [t("wheelchair"), yesNo(lieu.acces_fauteuil)],
    [
      t("hours"),
      lieu.horaires_texte ? (
        <span lang="fr" className="font-normal">
          {lieu.horaires_texte}
        </span>
      ) : (
        !lieu.ouvertures && (
          <span className="font-normal text-muted-foreground">
            {lieu.horaires_a_verifier && lieu.horaires_source
              ? t("hours_wrong", { source: lieu.horaires_source.nom })
              : t("hours_unknown")}
          </span>
        )
      ),
    ],
    [
      t("phone"),
      lieu.telephone && (
        <a href={`tel:${lieu.telephone.replace(/\s/g, "")}`} className="underline underline-offset-4">
          {lieu.telephone}
        </a>
      ),
    ],
  ];

  /** What a visitor has to know before going: said once, under the name. */
  const outside = (href: string) =>
    function OutsideLink(text: React.ReactNode) {
      return (
        <a href={href} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:no-underline">
          {text}
        </a>
      );
    };
  const { fermeture_signalee: closure, horaires_site: ownSite } = lieu;
  const since = unconfirmedSince(lieu, lyonDate());
  const notices = [
    closure && t.rich("closure_notice", { date: dateText(closure.date, locale)!, link: outside(closure.url) }),
    ownSite && t.rich("disputed_site", { date: dateText(ownSite.lu_le, locale)!, link: outside(ownSite.url) }),
    lieu.horaires_a_verifier && !ownSite && lieu.ouvertures && t("disputed"),
    since && t("unconfirmed", { year: since }),
  ].filter(Boolean);

  const lists: readonly (readonly [string, readonly Neighbour[]])[] = [
    [t("nearby_same"), same],
    [t("nearby_other"), others],
  ];

  return (
    <div className="pb-36 md:pb-24">
      <JsonLd data={lieuJsonLd(lieu, locale)} />

      <header className="night">
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(24rem,44vw)]">
          <div
            className={`flex min-w-0 flex-col px-4 py-3 md:px-8 md:py-8 lg:pl-[max(2rem,calc((100vw-84rem)/2+2rem))] lg:pr-10 ${lieu.ouvertures ? "lg:min-h-[34rem]" : "lg:min-h-[27rem]"}`}
          >
            <div className="flex items-center justify-between">
              <Link
                href={`/explorer?univers=${lieu.univers}`}
                className="flex min-h-9 items-center underline underline-offset-4 hover:no-underline"
              >
                {t("back_to_list")}
              </Link>
              <div className="hidden gap-6 md:flex">
                <FavoriteButton lieuId={lieu.id} />
                <ShareButton title={lieu.nom} />
              </div>
            </div>
            <div className="pb-5 pt-3 md:py-8 lg:my-auto">
              <h1
                className={`break-words leading-[0.9] ${lieu.nom.length > 26 ? "text-5xl md:text-7xl" : lieu.nom.length > 14 ? "text-5xl md:text-7xl" : "text-6xl md:text-8xl"}`}
              >
                {lieu.nom}
              </h1>
              {phrase ? (
                <>
                  <p className="mt-4 max-w-[56ch] text-lg" data-testid="phrase">
                    {phrase}
                  </p>
                  <p className="mt-2 text-muted-foreground">
                    {kind}
                    {place && (
                      <>
                        <br />
                        {place}
                      </>
                    )}
                  </p>
                </>
              ) : (
                <>
                  <p className="mt-4 text-lg">{kind}</p>
                  {place && <p className="text-lg text-muted-foreground">{place}</p>}
                </>
              )}
              <p className="mt-1 text-lg">
                <OpenState lieu={lieu} />
              </p>
              {notices.length > 0 && (
                <div className="mt-3 max-w-[56ch] space-y-1 text-[0.95rem] text-muted-foreground" data-testid="notices">
                  {notices.map((notice, i) => (
                    <p key={i}>{notice}</p>
                  ))}
                </div>
              )}
            </div>
            {lieu.ouvertures && (
              <div className="max-w-xl">
                <HoursWeek lieu={lieu} />
              </div>
            )}
          </div>
          {photo ? (
            <figure className="relative h-60 w-full max-lg:order-first md:h-96 lg:h-auto">
              <Image
                src={photo.fichier}
                alt={lang === "en" ? photo.alt_en : photo.alt_fr}
                fill
                priority
                sizes="(min-width: 1024px) 44vw, 100vw"
                className="object-cover"
              />
              <figcaption className="absolute bottom-0 right-0 bg-black/65 px-2 py-0.5 text-xs text-white">
                <a href={photo.source} target="_blank" rel="noopener noreferrer" className="hover:underline">
                  {t("photo_credit", { author: photo.auteur, licence: photo.licence })}
                </a>
              </figcaption>
            </figure>
          ) : (
            <VenuePlan
              venue={lieu}
              around={all.map(({ lieu: { id, nom, slug, coordonnees } }) => ({ id, nom, slug, coordonnees }))}
              district={zoneOf(lieu)}
              className="h-72 w-full md:h-96 lg:h-auto"
            />
          )}
        </div>
      </header>

      <div className="mx-auto max-w-[84rem] px-4 pt-8 md:px-8 md:pt-10">
        <div className="flex flex-wrap gap-2">
          <a
            href={directions}
            target="_blank"
            rel="noopener noreferrer"
            className={`${BUTTON} hidden bg-primary text-primary-foreground md:flex`}
          >
            {t("directions")}
          </a>
          {[
            [t("google_reviews"), lieu.google_maps],
            [t("website"), lieu.site_web],
            ["Instagram", lieu.instagram],
          ].map(
            ([label, href]) =>
              href && (
                <a
                  key={label}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`${BUTTON} border border-input hover:bg-secondary`}
                >
                  {label}
                </a>
              ),
          )}
          <Link href={`/sortie?lieu=${lieu.slug}`} className={`${BUTTON} border border-input hover:bg-secondary`}>
            {t("organise")}
          </Link>
        </div>
        {process.env.GOOGLE_PLACES_API_KEY && <GoogleRating lieuId={lieu.id} />}

        <div className="mb-14 mt-8 grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <div>
            {visite?.pourquoi[lang] && (
              <section className="mb-6 max-w-[62ch]" data-testid="visit">
                <h2 className="mb-2 text-3xl">{t("why_go")}</h2>
                <p className="text-lg">{visite.pourquoi[lang]}</p>
                {visite.conseil[lang] && (
                  <p className="mt-3">
                    <span className="font-semibold">{t("tip")}</span> {visite.conseil[lang]}
                  </p>
                )}
              </section>
            )}
            {about && !visite?.pourquoi[lang] && (
              <div className="mb-6 max-w-[62ch]" data-testid="description">
                <p lang={about.translated ? "en" : "fr"} className="text-lg">
                  {about.text}
                </p>
                {about.translated && <p className="mt-1 text-sm text-muted-foreground">{t("translated")}</p>}
              </div>
            )}
            <dl className="border-t">
              {facts.map(
                ([label, value]) =>
                  value && (
                    <Fact key={label} label={label}>
                      {value}
                    </Fact>
                  ),
              )}
            </dl>
          </div>

          <div className="space-y-8">
            {lieu.guides.length > 0 && (
              <section>
                <h2 className="mb-2 text-3xl">{t("cited_by")}</h2>
                <SourceList items={lieu.guides} locale={locale} />
              </section>
            )}
            <section>
              <h2 className="mb-2 text-3xl">{t("sources")}</h2>
              <SourceList
                items={[
                  ...lieu.sources,
                  ...(visite?.sources ?? [])
                    .filter((url) => ![...lieu.sources, ...lieu.guides].some((s) => s.url === url))
                    .map((url, _, all) => ({ nom: siteName(url, all), url, date: null })),
                ]}
                locale={locale}
              />
              <p className="mt-3 text-[0.95rem]">
                {latest ? t("latest_source", { date: latest }) : t("latest_source_unknown")}{" "}
                <a
                  href={reportUrl(lieu, locale)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`font-semibold ${LINK}`}
                >
                  {t("report")}
                </a>
              </p>
            </section>
          </div>
        </div>

        <LieuEvents lieuId={lieu.id} />

        <LieuMapSection lieu={lieu} place={place} directions={directions} />

        <div className="grid gap-x-12 gap-y-12 xl:grid-cols-2">
          {lists.map(
            ([title, places]) =>
              places.length > 0 && (
                <section key={title}>
                  <h2 className="mb-4 text-4xl">
                    {title}
                    <span className="mt-1 block font-sans text-base font-normal text-muted-foreground">
                      {t("nearby_note")}
                    </span>
                  </h2>
                  <ul className="border-t">
                    {places.map(({ lieu: l, distance }) => (
                      <PlaceRow key={l.id} lieu={toListe(l, distance)} />
                    ))}
                  </ul>
                </section>
              ),
          )}
        </div>
        <KindsOf lieu={lieu} />
      </div>

      <StickyActionBar lieuId={lieu.id} lieuNom={lieu.nom} directions={directions} />
    </div>
  );
}
