import type { Lieu } from "@/types/guide";
import { placeLine, streetOf } from "./line";

export const REPO = "https://github.com/yanimohellebi26/LyonByNight";

/** Google Maps route: to the address when there is a street, else to the position. */
export function directionsTo(
  lieu: Pick<Lieu, "nom" | "adresse" | "arrondissement" | "commune" | "coordonnees">
): string {
  const { lat, lng } = lieu.coordonnees;
  const to = streetOf(lieu.adresse) ? `${lieu.nom}, ${placeLine(lieu)}` : `${lat},${lng}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(to)}`;
}

/** "@handle", "https://handle" or a full address → the profile page. */
export function instagramUrl(value: string): string {
  const handle = value
    .replace(/^https?:\/\//, "")
    .replace(/^(www\.)?instagram\.com\//, "")
    .replace(/^@/, "")
    .replace(/[/?].*$/, "");
  return `https://www.instagram.com/${handle}/`;
}

/** A GitHub issue with the place already named: the visitor only writes what is wrong. */
export function reportUrl(lieu: Pick<Lieu, "id" | "nom" | "slug">, locale: string): string {
  const [title, body] =
    locale === "en"
      ? [`Wrong information: ${lieu.nom}`, "What is wrong, and where did you see the right information?"]
      : [`Erreur sur une fiche : ${lieu.nom}`, "Qu'est-ce qui est faux, et où avez-vous vu la bonne information ?"];
  const params = new URLSearchParams({
    title,
    body: `${body}\n\n\n---\nhttps://lyon-inky.vercel.app/${locale}/lieu/${lieu.slug}\n${lieu.id}`,
  });
  return `${REPO}/issues/new?${params}`;
}
