import { addDays, parisOffset } from "@/lib/calendar/paris";
import { descriptionIn } from "@/lib/data/descriptions";
import { SITE } from "@/lib/site";
import type { SortieLieu } from "@/lib/sorties/types";
import type { Evenement } from "@/types";
import type { Lieu } from "@/types/guide";
import { DAY } from "./hours";
import { VILLEURBANNE, streetOf } from "./line";

/** schema.org types, from the main kind of a place, then from its part of the guide. */
const BY_GENRE: Record<string, string> = {
  club: "NightClub",
  boulangerie: "Bakery",
  glacier: "IceCreamShop",
  "cafe-wifi": "CafeOrCoffeeShop",
  cafe: "CafeOrCoffeeShop",
  "restauration-rapide": "FastFoodRestaurant",
  musee: "Museum",
  galerie: "ArtGallery",
  cinema: "MovieTheater",
  theatre: "PerformingArtsTheater",
  bibliotheque: "Library",
  librairie: "BookStore",
  parc: "Park",
  "salle-de-sport": "ExerciseGym",
  piscine: "PublicSwimmingPool",
  bowling: "BowlingAlley",
  "lieu-de-culte": "PlaceOfWorship",
};
const BY_UNIVERS: Partial<Record<Lieu["univers"], string>> = {
  sortir: "BarOrPub",
  manger: "Restaurant",
  patrimoine: "TouristAttraction",
  sport: "SportsActivityLocation",
  shopping: "Store",
};
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const time = (minutes: number) => {
  const m = minutes % DAY;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

/**
 * What search engines read about a place: only what its sources say. No rating
 * and no price range, which no open source gives.
 */
export function lieuJsonLd(lieu: Lieu, locale = "fr"): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": BY_GENRE[lieu.genres[0]] ?? BY_UNIVERS[lieu.univers] ?? "Place",
    name: lieu.nom,
    url: `${SITE}/${locale}/lieu/${lieu.slug}`,
    description: lieu.description ? descriptionIn(lieu.description, locale).text : undefined,
    address: {
      "@type": "PostalAddress",
      streetAddress: streetOf(lieu.adresse) ?? undefined,
      postalCode: lieu.adresse?.match(/\b69\d{3}\b/)?.[0],
      addressLocality: lieu.commune ?? undefined,
      addressCountry: "FR",
    },
    geo: { "@type": "GeoCoordinates", latitude: lieu.coordonnees.lat, longitude: lieu.coordonnees.lng },
    sameAs: lieu.site_web ?? undefined,
    telephone: lieu.telephone ?? undefined,
    hasMap: lieu.google_maps,
    ...(lieu.gratuit && { isAccessibleForFree: true }),
    // Longer openings (a park never closed) have no simple form: left out.
    // Nor are hours in doubt given as sure.
    ...(!lieu.horaires_a_verifier && lieu.ouvertures?.every(([a, b]) => b - a <= DAY) && {
      openingHoursSpecification: lieu.ouvertures.map(([a, b]) => ({
        "@type": "OpeningHoursSpecification",
        dayOfWeek: DAYS[Math.floor(a / DAY) % 7],
        opens: time(a),
        closes: b - a === DAY ? "23:59" : time(b),
      })),
    }),
  };
}

/** "27 rue Burdeau, 69001 Lyon" in parts; only those that are written, or that the zone of the agenda gives. */
function eventAddress({ adresse, zone }: Pick<Evenement, "adresse" | "zone">): Record<string, unknown> {
  const [, postalCode, town] = adresse?.match(/\b(69\d{3})\b\s*([^,(]*)/) ?? [];
  const known = zone === VILLEURBANNE ? "Villeurbanne" : zone?.match(/^\de(r)?$/) ? "Lyon" : undefined;
  return {
    "@type": "PostalAddress",
    streetAddress: streetOf(adresse ?? null) ?? undefined,
    postalCode,
    addressLocality: known ?? (town?.trim() || undefined),
    addressCountry: "FR",
  };
}

/** An event of the agenda, at the place the guide knows or at the name and address its source gives. */
export function eventJsonLd(event: Evenement, place: SortieLieu | null, locale = "fr"): Record<string, unknown> {
  const { date, heure_debut: from, heure_fin: to } = event;
  const at = (day: string, hour: string) => `${day}T${hour}:00${parisOffset(day, hour)}`;
  return {
    "@context": "https://schema.org",
    "@type": "Event",
    name: event.titre,
    description: event.description || undefined,
    // Without a known time, the day alone is a valid schema.org date.
    startDate: event.du ?? (from ? at(date, from) : date),
    // An end earlier than the start is past midnight.
    endDate: event.au ?? (from && to ? at(to < from ? addDays(date, 1) : date, to) : undefined),
    url: `${SITE}/${locale}/evenement/${encodeURIComponent(event.id)}`,
    sameAs: event.url,
    location: {
      "@type": "Place",
      name: place?.nom,
      address: event.adresse || !place?.adresse ? eventAddress(event) : place.adresse,
      ...(place?.coordonnees && {
        geo: { "@type": "GeoCoordinates", latitude: place.coordonnees.lat, longitude: place.coordonnees.lng },
      }),
    },
    ...(event.artiste && { performer: { "@type": "PerformingGroup", name: event.artiste } }),
  };
}
