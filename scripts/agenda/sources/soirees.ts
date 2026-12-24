import * as cheerio from "cheerio";
import { addDays, daysBetween, parseFrDate, parseSchemaDate, parseTime } from "../dates";
import { lireJsonLd, type EvenementJsonLd } from "../lecteurs/json-ld";
import { propre, simple } from "../texte";
import type { Contexte, Lu, Source } from "../types";

/**
 * Clubs, bars and halls that publish their own programme for machines, or whose
 * terms let others repeat it. Most do not, and are left alone: see index.ts.
 */

function depuisJsonLd(e: EvenementJsonLd, url = e.url): Lu | null {
  const debut = parseSchemaDate(e.debut);
  if (!debut) return null;
  const fin = parseSchemaDate(e.fin);
  return {
    titre: propre(e.titre),
    url,
    seances: [{ date: debut.date, heure_debut: debut.time, ...(debut.time && fin?.time && { heure_fin: fin.time }) }],
    lieu_nom: propre(e.lieu_nom),
    adresse: propre(e.adresse),
    code_postal: e.code_postal,
    ville: e.ville,
    prix: e.prix,
  };
}

/** A page of a single event is opened again after that. */
const FICHE_JOURS = 14;

/** One page per event, read once and kept for two weeks: the list alone gives no year, or no end. */
async function lireFiches(urls: readonly string[], { client, connu, fiches, aujourdhui }: Contexte): Promise<Lu[]> {
  const lus: Lu[] = [];
  for (const url of new Set(urls)) {
    const ancien = connu(url);
    const lien = ancien?.liens?.find((l) => l.url === url);
    if (ancien && lien?.lu_le && daysBetween(lien.lu_le, aujourdhui) < FICHE_JOURS) {
      const { titre, date, heure_debut, heure_fin, seances, lieu_nom, adresse, prix_entree, type, categories } = ancien;
      lus.push({
        titre, url, lieu_nom, adresse, prix: prix_entree, type, lu_le: lien.lu_le,
        categories: [...(categories ?? [])],
        seances: seances ? [...seances] : [{ date, heure_debut, heure_fin }],
      });
      continue;
    }
    if (fiches.restantes <= 0) continue;
    fiches.restantes--;
    const [evenement] = lireJsonLd(await client.texte(url));
    const lu = evenement && depuisJsonLd(evenement, url);
    if (lu) lus.push({ ...lu, lu_le: aujourdhui });
  }
  return lus;
}

// ── Le Petit Salon ─────────────────────────────────────────────────────────

const PETIT_SALON = "https://www.lpslyon.fr/programmation/";
export const liensPetitSalon = (html: string): string[] =>
  [...html.replace(/\\\//g, "/").matchAll(/"@type":"ListItem","position":\d+,"url":"(https:\/\/www\.lpslyon\.fr\/programmation\/[^"/]+\/)"/g)].map((m) => m[1]);

export const petitSalon: Source = {
  id: "petit_salon",
  nom: "Le Petit Salon",
  page: PETIT_SALON,
  condition: "Programme publié par le club en données schema.org, robots.txt ouvert, aucune clause d'extraction dans les mentions légales.",
  hote: "www.lpslyon.fr",
  categories: ["soiree"],
  lire: async (contexte) =>
    (await lireFiches(liensPetitSalon(await contexte.client.texte(PETIT_SALON)), contexte)).map((lu) => ({ ...lu, type: "dj_set" })),
};

// ── Paddy's Corner ─────────────────────────────────────────────────────────

const PADDY = "https://paddyscorner.com/fr/events";
/** The matches shown on the screens are listed apart, without a page: they are not events of the pub. */
export const liensPaddy = (html: string): string[] => {
  const $ = cheerio.load(html);
  return $(".event-card a[href*='/events/']").toArray().map((a) => new URL($(a).attr("href")!, PADDY).href);
};

export const paddysCorner: Source = {
  id: "paddys_corner",
  nom: "Paddy's Corner",
  page: PADDY,
  condition: "Programme publié par le pub en données schema.org, robots.txt ouvert, aucune clause trouvée.",
  hote: "paddyscorner.com",
  categories: ["soiree"],
  lire: async (contexte) =>
    (await lireFiches(liensPaddy(await contexte.client.texte(PADDY)), contexte)).map((lu) =>
      /quiz/.test(simple(lu.titre)) ? { ...lu, type: "quiz" as const } : { ...lu, type: "concert" as const, categories: ["concert" as const] }
    ),
};

// ── La Clef de Voûte ───────────────────────────────────────────────────────

const CLEF = "https://www.laclefdevoute.fr/concerts-de-jazz-a-lyon/";
export const clefDeVoute: Source = {
  id: "clef_de_voute",
  nom: "La Clef de Voûte",
  page: CLEF,
  condition: "Calendrier public du club de jazz, en schema.org et à l'abonnement, aucune restriction trouvée.",
  hote: "www.laclefdevoute.fr",
  categories: ["concert", "soiree"],
  lire: async ({ client }) =>
    lireJsonLd(await client.texte(CLEF)).flatMap((e) => {
      const lu = depuisJsonLd(e);
      // "17h30 – THE AFTER SHOPPING SESSION": the time has its own field.
      if (!lu) return [];
      return [
        {
          ...lu,
          titre: lu.titre.replace(/^\d{1,2}h\d{0,2}\s*[–-]\s*/i, ""),
          // The page says "Participation libre" where the data say 0.
          prix: /^0\b/.test(lu.prix ?? "") ? "Prix libre" : lu.prix,
          type: "concert" as const,
        },
      ];
    }),
};

// ── La Rayonne ─────────────────────────────────────────────────────────────

const RAYONNE = "https://larayonne.org/agenda/";

/** "sam. 23 janvier" is the next one: the page never writes the year. */
function sansAnnee(texte: string, aujourdhui: string): string | null {
  const annee = Number(aujourdhui.slice(0, 4));
  const dates = [annee, annee + 1].map((a) => parseFrDate(`${texte} ${a}`));
  // A night begun yesterday is still on the page this morning.
  return dates.find((d) => d !== null && d >= addDays(aujourdhui, -2)) ?? null;
}

export function lireRayonne(html: string, aujourdhui: string): Lu[] {
  const $ = cheerio.load(html);
  return $(".evenement-card")
    .toArray()
    .flatMap((element) => {
      const carte = $(element);
      const titre = propre(carte.find(".evenement-card-title").text());
      const url = carte.find("a.evenement-card-title").attr("href");
      // "du ven. 19 février au sam. 20 février" with "23h30 > 05h": one night, told by its first day.
      const jour = propre(carte.find(".evenement-card-date").text()).replace(/^du /i, "").split(/ au /)[0];
      const date = sansAnnee(jour, aujourdhui);
      if (!url || !date) return [];
      const [debut, fin] = propre(carte.find(".evenement-card-horaire").text()).split(">");
      const club = /^\[night club\]/i.test(titre);
      const mots = carte.find(".evenement-card-tax a").toArray().map((a) => propre($(a).text()));
      const heure = parseTime(debut ?? "") ?? "";
      return [
        {
          titre: titre.replace(/^\[night club\]\s*/i, ""),
          url,
          seances: [{ date, heure_debut: heure, ...(heure && fin && { heure_fin: parseTime(fin) ?? undefined }) }],
          lieu_nom: "La Rayonne",
          adresse: "7 rue Henri Legay",
          code_postal: "69100",
          ville: "Villeurbanne",
          ...(club
            ? { type: "dj_set" as const, categories: ["soiree" as const] }
            : mots.includes("Musique") && !/market|marche|bourse/.test(simple(titre))
              ? { type: "concert" as const, categories: ["concert" as const] }
              : { mots: mots.filter((m) => m !== "Musique") }),
        },
      ];
    });
}

export const rayonne: Source = {
  id: "la_rayonne",
  nom: "La Rayonne",
  page: RAYONNE,
  condition: "Reprise autorisée hors usage commercial ou publicitaire, avec le nom, la source et le lien (mentions légales).",
  hote: "larayonne.org",
  lire: async ({ client, aujourdhui }) => lireRayonne(await client.texte(RAYONNE), aujourdhui),
};
