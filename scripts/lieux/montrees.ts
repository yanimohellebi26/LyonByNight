import { universOf } from "../../app/src/lib/guide/genres";
import { UNIVERS, type Univers } from "../../app/src/types/guide";
import type { Fiche } from "./types";

/** Two pages of a list, on a computer. */
const PREMIERES = 50;

/** A second kind, as the site counts them: a bar is one already, a pub or a club says so itself. */
const deuxGenres = ({ univers, genre, genres, vegetarien }: Fiche) => {
  if (univers === undefined) return (genres ?? []).length >= (genres?.some((g) => /^(pub|club|strip-club)$/.test(g)) ? 2 : 1);
  return genres ? genres.length > 1 : genre && vegetarien;
};
const richesse = (f: Fiche) => [f.ouvertures, f.adresse, f.description, !f.site_masque && f.site_web, f.instagram, f.telephone, deuxGenres(f)].filter(Boolean).length;
const parties = (f: Fiche) => universOf({ univers: (f.univers ?? "sortir") as Univers, genres: f.genres ?? (f.genre ? [f.genre] : []) });
const guides = (f: Fiche) => (f.guides as readonly unknown[] | undefined)?.length ?? 0;
const noms = new Intl.Collator("fr", { sensitivity: "base", numeric: true });

/**
 * Slugs of the places most visitors see: the must-sees, those a guide names, and
 * the first pages of each part, in the order of app/src/lib/guide/filters.ts.
 */
export function plusMontrees(fiches: readonly Fiche[]): Set<string> {
  const ordre = [...fiches].sort(
    (a, b) => guides(b) - guides(a) || Number(Boolean(b.visite)) - Number(Boolean(a.visite)) || richesse(b) - richesse(a) || noms.compare(a.nom, b.nom)
  );
  return new Set(
    [...ordre.filter((f) => f.visite || guides(f) > 0), ...UNIVERS.flatMap((u) => ordre.filter((f) => parties(f).includes(u)).slice(0, PREMIERES))].map((f) => f.slug)
  );
}
