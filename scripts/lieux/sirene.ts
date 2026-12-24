/** Is the company behind a place still open, according to the national register? */
import { memeAdresse, ressemblance } from "../guide/commun.mjs";
import type { Etablissement } from "./sources";
import type { Fiche, Suivi } from "./types";

type Etat = NonNullable<Suivi["sirene"]>;

const COMMERCES = /^(salle-de-sport|escape-game|bowling|salle-de-jeux|cinema|coworking|cafe-wifi|escalade)$/;
export const estCommerce = (f: Fiche) => f.univers === undefined || f.univers === "manger" || f.univers === "shopping" || COMMERCES.test(f.genre ?? "");

/** A quarter of the shops each time, those asked longest ago first: each one is seen once a month. */
export function aVerifier(fiches: readonly Fiche[], suivis: Readonly<Record<string, Suivi>>): Fiche[] {
  const commerces = fiches.filter((f) => estCommerce(f) && /^\d/.test(f.adresse ?? "") && /\b69\d{3}\b/.test(f.adresse ?? ""));
  const vu = (f: Fiche) => suivis[f.id]?.sirene?.lu_le ?? "";
  return [...commerces].sort((a, b) => vu(a).localeCompare(vu(b)) || a.id.localeCompare(b.id)).slice(0, Math.ceil(commerces.length / 4));
}

export function etat(fiche: Fiche, etablissements: readonly Etablissement[], aujourdhui: string): Etat {
  const memes = etablissements.filter((e) => {
    const noms = [e.nom_complet, e.nom_commercial ?? "", ...(e.liste_enseignes ?? [])];
    return memeAdresse(fiche.adresse, e.adresse) && Math.max(...noms.map((n) => ressemblance(fiche.nom, n))) > 0.6;
  });
  const ouvert = memes.find((e) => e.etat_administratif === "A");
  if (ouvert) return { lu_le: aujourdhui, etat: "ouvert", siret: ouvert.siret };
  const ferme = memes.sort((a, b) => (b.date_fermeture ?? "").localeCompare(a.date_fermeture ?? ""))[0];
  return ferme ? { lu_le: aujourdhui, etat: "ferme", siret: ferme.siret, fermeture: ferme.date_fermeture ?? null } : { lu_le: aujourdhui, etat: "introuvable" };
}
