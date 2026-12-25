import * as cheerio from "cheerio";
import { addDays, daysBetween, parseFrPeriod } from "../dates";
import { lireJsonLd } from "../lecteurs/json-ld";
import { lireOuvertures } from "../lecteurs/ouvertures";
import { propre, simple } from "../texte";
import type { Contexte, Evenement, Lu, Source } from "../types";

const SITE = "https://www.visiterlyon.com";
const LISTE = `${SITE}/sortir/l-agenda/tous-les-evenements`;
const PAGES_MAX = 25;
/** Pages of single events are heavy: those of the next months only, the nearest first, within what a run may open. */
const FICHES_JOURS = 180;
/** Then a page is opened again. */
const FICHE_JOURS = 21;

/** Shops and year-round markets are no outing with a date. */
const HORS_SUJET = /^(shopping|brocantes et vide-greniers)$/;

export function lireListe(html: string): Lu[] {
  const $ = cheerio.load(html);
  return $("div.back")
    .toArray()
    .flatMap((element) => {
      const carte = $(element);
      const lignes = carte.find("p").toArray().map((p) => propre($(p).text()));
      const [rubrique = "", titre = ""] = lignes;
      const quand = lignes.find((ligne) => /\d{2}\/\d{2}\/\d{4}/.test(ligne)) ?? "";
      const periode = parseFrPeriod(quand);
      const lien = carte.find("a[href^='/sortir/']").attr("href");
      if (!periode || !lien || HORS_SUJET.test(simple(rubrique))) return [];
      // "149 rue Garibaldi - 69003 Lyon 3ème"
      const adresse = propre(carte.find("address").text());
      const [, rue, code, ville] = adresse.match(/^(.*?)\s*-\s*(\d{5})\s*(.*)$/) ?? [null, adresse, "", ""];
      const seul = periode.du === periode.au;
      return [
        {
          titre,
          url: new URL(lien, SITE).href,
          ...(seul ? { seances: [{ date: periode.du, heure_debut: "" }] } : periode),
          adresse: rue,
          code_postal: code,
          ville: ville.replace(/\s+\d+(er|[eè]me|e)$/, ""),
          // A treasure hunt is filed with the marathons: the title says which it is.
          mots: rubrique === "Sports et Jeux" ? [] : [rubrique],
        },
      ];
    });
}

/** Rubrics where a minimum age means a show for children, and not a museum that also takes them. */
const SCENE = /spectacles|musique/;
/** "Dès 3 ans", "De 3 à 8 ans": looked for in the text of the page, which is not kept. */
const JEUNE_PUBLIC = /\b(?:(?:des|a partir de)(?: l'age de)? (?:\d{1,2} mois|[1-5] ans)|de \d{1,2} (?:mois )?a (?:\d|1[0-2]) ans|jeune public)\b/;

/** Name of the hall, price, and the sessions behind "from the 6th to the 27th" when they are written out. */
export function lireFiche(html: string, lu: Lu): Lu {
  const [evenement] = lireJsonLd(html);
  const $ = cheerio.load(html);
  $("script, style").remove();
  const ouvertures = $("h3")
    .filter((_, e) => propre($(e).text()) === "Ouvertures")
    .first()
    .parent()
    .children()
    .toArray()
    .slice(1)
    .map((e) => propre($(e).text()))
    .join(" ");
  const seances = lireOuvertures(ouvertures);
  const [du, au] = bornes(lu);
  // The page and the list must tell the same days, or the list is right.
  const daccord = seances?.every((s) => s.date >= du && s.date <= au);
  const jeune = SCENE.test(simple((lu.mots ?? []).join(" "))) && JEUNE_PUBLIC.test(simple(propre($("body").text())));
  const { du: _du, au: _au, ...reste } = lu;
  return {
    ...(seances && daccord ? { ...reste, seances } : lu),
    lieu_nom: evenement?.lieu_nom || undefined,
    prix: evenement?.prix || undefined,
    ...(jeune && { categories: ["famille" as const] }),
  };
}

const bornes = (lu: Lu): [string, string] => [lu.du ?? lu.seances?.[0]?.date ?? "", lu.au ?? lu.seances?.at(-1)?.date ?? ""];

/** What the page said last time holds as long as the days given by the list have not moved. */
function deMemoire(lu: Lu, ancien: Evenement): Lu | null {
  const [du, au] = bornes(lu);
  const { du: _du, au: _au, ...reste } = lu;
  const commun = {
    lieu_nom: ancien.lieu_nom,
    prix: [ancien.prix_entree, ancien.gratuit_etudiants && "gratuit étudiants"].filter(Boolean).join(", "),
    ...(ancien.categories?.includes("famille") && { categories: ["famille" as const] }),
  };
  if (ancien.du) return ancien.du === du && ancien.au === au ? { ...lu, ...commun } : null;
  const seances = [...(ancien.seances ?? [{ date: ancien.date, heure_debut: ancien.heure_debut, heure_fin: ancien.heure_fin }])];
  const derniere = seances.at(-1)!.date;
  if (seances[0].date < du || derniere > au || daysBetween(derniere, au) > 7) return null;
  return { ...reste, ...commun, seances };
}

async function completer(lu: Lu, { client, connu, fiches, aujourdhui }: Contexte): Promise<Lu> {
  const ancien = connu(lu.url!);
  const lien = ancien?.liens?.find((l) => l.url === lu.url);
  if (ancien && lien?.lu_le && daysBetween(lien.lu_le, aujourdhui) < FICHE_JOURS) {
    const memoire = deMemoire(lu, ancien);
    if (memoire) return { ...memoire, lu_le: lien.lu_le };
  }
  const [debut, fin] = bornes(lu);
  if (fiches.restantes <= 0 || debut > addDays(aujourdhui, FICHES_JOURS) || daysBetween(debut, fin) >= 300) return lu;
  fiches.restantes--;
  return { ...lireFiche(await client.texte(lu.url!), lu), lu_le: aujourdhui };
}

export const visiterLyon: Source = {
  id: "visiter_lyon",
  nom: "ONLYLYON Tourisme",
  page: LISTE,
  condition: "robots.txt ouvert, aucune clause d'extraction dans les conditions d'utilisation.",
  hote: "www.visiterlyon.com",
  async lire(contexte) {
    const { client, aujourdhui } = contexte;
    const parUrl = new Map<string, Lu>();
    for (let page = 1; page <= PAGES_MAX; page++) {
      const html = await client.texte(page === 1 ? LISTE : `${LISTE}?page=${page}`);
      if (!/class="[^"]*\bback\b/.test(html)) break;
      for (const lu of lireListe(html)) if (!parUrl.has(lu.url!)) parUrl.set(lu.url!, lu);
    }
    const aVenir = [...parUrl.values()]
      .filter((lu) => (lu.au ?? lu.seances?.[0]?.date ?? "") >= aujourdhui)
      .sort((a, b) => bornes(a)[0].localeCompare(bornes(b)[0]));
    const lus: Lu[] = [];
    for (const lu of aVenir) lus.push(await completer(lu, contexte));
    return lus;
  },
};
