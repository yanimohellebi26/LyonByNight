import { Map as MapIcon, SlidersHorizontal } from "lucide-react";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/shared/JsonLd";
import { PhotoBand } from "@/components/shared/PhotoBand";
import { Link, redirect } from "@/i18n/navigation";
import { getGuide } from "@/lib/data/guide";
import { ambiance } from "@/lib/data/photos";
import { filterGuide, parseFilters, toListe } from "@/lib/guide/filters";
import { weekMinute } from "@/lib/guide/hours";
import { kindPath, kinds } from "@/lib/guide/kinds";
import { ZONES, zoneOf } from "@/lib/guide/line";
import { QUARTIERS } from "@/lib/quartiers";
import { canonical } from "@/lib/seo";
import { SITE } from "@/lib/site";
import { KindChip, placeName } from "./KindLinks";
import { PlaceTile } from "./PlaceTile";

const PAGE_SIZE = 30;
/** Zones named in the first sentence. */
const NAMED = 3;

interface KindProps {
  readonly genre: string;
  readonly zone: string | null;
  readonly page: number;
}

/** The number in `?page=`; 1 for anything that is not one. */
export const pageOf = (value: string | string[] | undefined): number =>
  Math.max(1, Math.floor(Number([value].flat()[0])) || 1);

function placesOf({ genre, zone }: Pick<KindProps, "genre" | "zone">) {
  const params = new URLSearchParams({ genre, ...(zone && { arrondissement: zone }) });
  return filterGuide(getGuide(), parseFilters(params), weekMinute()).lieux.map(({ lieu }) => lieu);
}

const pagePath = (path: string, page: number) => (page > 1 ? `${path}?page=${page}` : path);

export async function kindMetadata({ genre, zone, page }: KindProps): Promise<Metadata> {
  const path = kindPath(genre, zone);
  if (!path) return {};
  const [t, locale] = await Promise.all([getTranslations("listing"), getLocale()]);
  const kind = t(`kinds.${genre}` as "kinds.bar");
  const place = placeName(zone);
  const title = t("title", { kind, place });
  const description = `${title}. ${await figures({ genre, zone })}`;
  return {
    title: page > 1 ? t("meta_title_page", { kind, place, page }) : t("meta_title", { kind, place, count: placesOf({ genre, zone }).length }),
    description,
    openGraph: { title, description, type: "website", images: ["/partage.jpg"] },
    ...canonical(locale, pagePath(path, page)),
  };
}

/** What the guide knows of these places, in figures: "34 adresses, dont 12 à Lyon 2e. Horaires connus pour 28." */
async function figures({ genre, zone }: Pick<KindProps, "genre" | "zone">): Promise<string> {
  const [t, locale] = await Promise.all([getTranslations("listing"), getLocale()]);
  const places = placesOf({ genre, zone });
  const inZone = ZONES.map((z) => ({ z, count: places.filter((l) => zoneOf(l) === z).length }))
    .filter(({ count }) => count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, NAMED)
    .map(({ z, count }) => t("zone_count", { count, place: placeName(z) }));
  const zones = new Intl.ListFormat(locale, { type: "conjunction" }).format(inZone);
  const known = places.filter((l) => l.ouvertures || l.horaires_texte).length;
  const cited = places.filter((l) => l.guides.length > 0).length;
  const first = [
    t("count", { count: places.length }),
    zone ? t("of_all", { total: kinds().get(genre)!.total }) : inZone.length > 0 && t("among", { zones }),
  ];
  return [
    first.filter(Boolean).join(", "),
    known > 0 && t("hours", { count: known }),
    cited > 0 && t("cited", { count: cited }),
  ]
    .filter(Boolean)
    .map((sentence) => `${sentence}.`)
    .join(" ");
}

/** Every place of one kind, in one district or in the whole city. */
export async function KindListing({ genre, zone, page }: KindProps) {
  const path = kindPath(genre, zone);
  const [t, tGuide, locale] = await Promise.all([getTranslations("listing"), getTranslations("guide"), getLocale()]);
  const filter = new URLSearchParams({ genre, ...(zone && { arrondissement: zone }) }).toString();
  const places = placesOf({ genre, zone });
  if (!path) {
    // Too few for a page of their own, today at least: the explorer has them.
    if (places.length > 0) redirect({ href: `/explorer?${filter}`, locale });
    notFound();
  }
  const pages = Math.ceil(places.length / PAGE_SIZE);
  if (page > pages) notFound();

  const name = (g: string) => t(`kinds.${g}` as "kinds.bar");
  const title = t("title", { kind: name(genre), place: placeName(zone) });
  const shown = places.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const district = QUARTIERS.find((q) => q.arrondissement === zone);
  const photo = district
    ? { fichier: `/images/quartiers/${district.id}.webp`, alt: district.alt }
    : ambiance(shown[0].univers, "presquile");
  const { zones } = kinds().get(genre)!;
  const others = [...kinds().values()].flatMap((k) => {
    if (k.genre === genre) return [];
    const total = zone ? k.zones.find((z) => z.zone === zone)?.total : k.total;
    return total ? [{ genre: k.genre, total }] : [];
  });
  const crumbs = [
    [t("index_title"), "/guide"],
    ...(zone ? [[t("title", { kind: name(genre), place: placeName(null) }), `/guide/${genre}`]] : []),
    [title, path],
  ];

  return (
    <div className="pb-24">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: crumbs.map(([label, href], i) => ({
            "@type": "ListItem",
            position: i + 1,
            name: label,
            item: `${SITE}/${locale}${href}`,
          })),
        }}
      />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: title,
          numberOfItems: places.length,
          itemListElement: shown.map((l, i) => ({
            "@type": "ListItem",
            position: (page - 1) * PAGE_SIZE + i + 1,
            name: l.nom,
            url: `${SITE}/${locale}/lieu/${l.slug}`,
          })),
        }}
      />
      <PhotoBand photo={photo}>
        <h1 className="text-5xl md:text-7xl">{title}</h1>
        <p className="mt-4 max-w-[60ch] text-lg md:text-xl" data-testid="kind-figures">
          {await figures({ genre, zone })}
        </p>
        <p className="mt-6 flex flex-wrap gap-2">
          {(
            [
              [`/carte?${filter}`, MapIcon, tGuide("on_map")],
              [`/explorer?${filter}`, SlidersHorizontal, tGuide("filters")],
            ] as const
          ).map(([href, Icon, label]) => (
            <Link
              key={href}
              href={href}
              className="flex min-h-11 items-center gap-2 rounded-full bg-primary px-4 font-semibold text-primary-foreground"
            >
              <Icon className="size-4" aria-hidden="true" />
              {label}
            </Link>
          ))}
        </p>
      </PhotoBand>

      <div className="mx-auto max-w-[84rem] px-4 pt-6 md:px-8">
        {zones.length > 0 && (
          <nav aria-label={t("by_district")} className="mb-6">
            <ul className="flex flex-wrap gap-2">
              {zone && (
                <KindChip href={`/guide/${genre}`} count={kinds().get(genre)!.total}>
                  {t("everywhere")}
                </KindChip>
              )}
              {zones
                .filter((z) => z.zone !== zone)
                .map((z) => (
                  <KindChip key={z.zone} href={`/guide/${genre}/${z.zone}`} count={z.total}>
                    {placeName(z.zone)}
                  </KindChip>
                ))}
            </ul>
          </nav>
        )}

        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((lieu) => (
            <PlaceTile key={lieu.id} lieu={toListe(lieu)} />
          ))}
        </ul>

        {pages > 1 && (
          <nav aria-label={t("pages")} className="mt-8">
            <ul className="flex flex-wrap gap-2">
              {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
                <li key={n}>
                  <Link
                    href={pagePath(path, n)}
                    prefetch={false}
                    aria-current={n === page ? "page" : undefined}
                    className={`grid size-11 place-items-center rounded-full border font-semibold tabular-nums ${
                      n === page ? "border-foreground bg-foreground text-background" : "border-input hover:bg-secondary"
                    }`}
                  >
                    {n}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}

        {others.length > 0 && (
          <section className="mt-14">
            <h2 className="mb-4 text-3xl md:text-4xl">
              {zone ? t("others_here", { place: placeName(zone) }) : t("others")}
            </h2>
            <ul className="flex flex-wrap gap-2">
              {others.map((k) => (
                <KindChip key={k.genre} href={`/guide/${k.genre}${zone ? `/${zone}` : ""}`} count={k.total}>
                  {name(k.genre)}
                </KindChip>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
