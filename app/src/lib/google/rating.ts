import { haversineDistance } from "@/lib/utils/geo";
import { normalizeText } from "@/lib/search/keywords";
import type { Lieu } from "@/types/guide";

/** What Google Maps says of a place, right now. Its terms forbid keeping it: never write it anywhere. */
export interface GoogleRating {
  readonly note: number;
  readonly avis: number;
  readonly url: string;
}

const ENDPOINT = "https://places.googleapis.com/v1/places:searchText";
/** Only what is shown, and what tells that it is the right place. */
const FIELDS = ["displayName", "location", "rating", "userRatingCount", "googleMapsUri"];
const REACH_M = 250;

interface Answer {
  readonly places?: readonly {
    readonly displayName?: { readonly text?: string };
    readonly location?: { readonly latitude: number; readonly longitude: number };
    readonly rating?: number;
    readonly userRatingCount?: number;
    readonly googleMapsUri?: string;
  }[];
}

/** The quota set on the key is used up: Google answers again later, and asking before then is useless. */
export class QuotaReached extends Error {}

const COMMON = /^(le|la|les|de|du|des|et|the|bar|pub|club|cafe|restaurant|musee|theatre|parc|lyon)$/;
const words = (name: string) =>
  normalizeText(name)
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 1);

/** The two names share a word that means something, or all they have. */
export function sameName(a: string, b: string): boolean {
  const [x, y] = [words(a), words(b)];
  const shared = x.filter((w) => y.includes(w));
  return shared.some((w) => !COMMON.test(w)) || (shared.length > 0 && shared.length === Math.min(x.length, y.length));
}

/**
 * Asks Places API (New) for the rating of one place. Null when Google has none,
 * or answers with another place: a wrong rating is worse than none.
 */
export async function fetchGoogleRating(
  lieu: Pick<Lieu, "nom" | "adresse" | "coordonnees">,
  key: string,
  request: typeof fetch = fetch
): Promise<GoogleRating | null> {
  const { lat, lng } = lieu.coordonnees;
  const response = await request(ENDPOINT, {
    method: "POST",
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": key,
      "X-Goog-FieldMask": FIELDS.map((f) => `places.${f}`).join(","),
    },
    body: JSON.stringify({
      textQuery: [lieu.nom, lieu.adresse ?? "Lyon"].join(", "),
      languageCode: "fr",
      pageSize: 1,
      locationBias: { circle: { center: { latitude: lat, longitude: lng }, radius: REACH_M } },
    }),
  });
  if (response.status === 429) throw new QuotaReached("Places API answered 429");
  if (!response.ok) throw new Error(`Places API answered ${response.status}`);

  const place = ((await response.json()) as Answer).places?.[0];
  if (!place?.rating || !place.userRatingCount || !place.googleMapsUri || !place.location) return null;
  const metres = haversineDistance(lat, lng, place.location.latitude, place.location.longitude) * 1000;
  if (metres > REACH_M || !sameName(lieu.nom, place.displayName?.text ?? "")) return null;
  return { note: place.rating, avis: place.userRatingCount, url: place.googleMapsUri };
}
