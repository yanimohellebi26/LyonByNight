import { addDays, isDay } from "@/lib/calendar/paris";
import { REPO } from "@/lib/guide/links";

/** What a visitor fills in to suggest an event. */
export interface Proposition {
  readonly titre: string;
  readonly date: string;
  readonly heure: string;
  readonly lieu: string;
  readonly adresse: string;
  readonly lien: string;
  readonly categorie: string;
  readonly prix: string;
}

export const CHAMPS_PROPOSITION = ["titre", "date", "heure", "lieu", "adresse", "lien", "categorie", "prix"] as const satisfies readonly (keyof Proposition)[];

/** Key of a message under propose_event.errors */
export type ErreurChamp = "titre" | "date" | "heure" | "lieu" | "lien" | "contact";
export type Erreurs = Partial<Record<keyof Proposition, ErreurChamp>>;

const TEXTE_MAX = 200;
/** An email address or a French phone number: the issue is public. */
const CONTACT = /[^\s@]+@[^\s@]+\.[a-z]{2,}|(?:\+33|\b0)\s?[1-9](?:[\s.-]?\d{2}){4}\b/i;

function estHttps(lien: string): boolean {
  try {
    const url = new URL(lien);
    return url.protocol === "https:" && url.hostname.includes(".") && !url.username && lien.length <= 500;
  } catch {
    return false;
  }
}

export function verifier(p: Proposition, aujourdhui: string): Erreurs {
  const erreurs: Erreurs = {};
  if (p.titre.trim().length < 3 || p.titre.trim().length > 120) erreurs.titre = "titre";
  if (!isDay(p.date) || p.date < aujourdhui || p.date > addDays(aujourdhui, 366)) erreurs.date = "date";
  if (p.heure && !/^([01]\d|2[0-3]):[0-5]\d$/.test(p.heure)) erreurs.heure = "heure";
  if (p.lieu.trim().length < 2) erreurs.lieu = "lieu";
  if (!estHttps(p.lien.trim())) erreurs.lien = "lien";
  for (const champ of ["titre", "lieu", "adresse", "prix"] as const) if (CONTACT.test(p[champ])) erreurs[champ] = "contact";
  return erreurs;
}

/** One line, and no "@name" that would notify a stranger on GitHub. */
const ligne = (texte: string) => texte.replace(/\s+/g, " ").trim().slice(0, TEXTE_MAX).replace(/@/g, "@\u200b");

/** A GitHub issue already filled in; nothing is sent until the visitor does it there. */
export function adresseProposition(p: Proposition): string {
  const champs: readonly (readonly [string, string])[] = [
    ["Événement", ligne(p.titre)],
    ["Date", p.heure ? `${p.date} à ${p.heure}` : p.date],
    ["Lieu", [ligne(p.lieu), ligne(p.adresse)].filter(Boolean).join(", ")],
    ["Page officielle", p.lien.trim()],
    ["Catégorie", ligne(p.categorie)],
    ["Prix", ligne(p.prix)],
  ];
  return `${REPO}/issues/new?${new URLSearchParams({
    title: `Événement : ${ligne(p.titre)}, ${p.date}`,
    body: champs
      .filter(([, valeur]) => valeur)
      .map(([nom, valeur]) => `**${nom}** : ${valeur}`)
      .join("\n"),
  })}`;
}
