import type { SortieLieu } from "@/lib/sorties/types";
import type { Evenement } from "@/types";
import type { Lieu } from "@/types/guide";
import { DAY } from "./hours";
import { streetOf } from "./line";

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
export function lieuJsonLd(lieu: Lieu): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": BY_GENRE[lieu.genres[0]] ?? BY_UNIVERS[lieu.univers] ?? "Place",
    name: lieu.nom,
    url: `https://lyon-inky.vercel.app/fr/lieu/${lieu.slug}`,
    description: lieu.description ?? undefined,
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
    ...(lieu.ouvertures?.every(([a, b]) => b - a <= DAY) && {
      openingHoursSpecification: lieu.ouvertures.map(([a, b]) => ({
        "@type": "OpeningHoursSpecification",
        dayOfWeek: DAYS[Math.floor(a / DAY) % 7],
        opens: time(a),
        closes: b - a === DAY ? "23:59" : time(b),
      })),
    }),
  };
}

/** An event of the agenda, at the place the guide knows or at the name its source gives. */
export function eventJsonLd(event: Evenement, place: SortieLieu | null): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "Event",
    name: event.titre,
    description: event.description || undefined,
    // Without a known time, the day alone is a valid schema.org date.
    startDate: event.heure_debut ? `${event.date}T${event.heure_debut}:00` : event.date,
    endDate: event.heure_fin ? `${event.date}T${event.heure_fin}:00` : undefined,
    url: event.url,
    location: {
      "@type": "Place",
      name: place?.nom ?? "Lyon",
      address: place?.adresse ?? "Lyon",
      ...(place?.coordonnees && {
        geo: { "@type": "GeoCoordinates", latitude: place.coordonnees.lat, longitude: place.coordonnees.lng },
      }),
    },
    ...(event.artiste && { performer: { "@type": "PerformingGroup", name: event.artiste } }),
  };
}
