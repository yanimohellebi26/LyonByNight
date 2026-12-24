import * as cheerio from "cheerio";
import { addDays, daysBetween, parseFrDate, parseFrPeriod, parseTime } from "../dates";
import { propre } from "../texte";
import type { Contexte, Lu, Source } from "../types";

const SITE = "https://www.lyon.fr";
const PAGES_MAX = 20;
/** A page of a single event is opened again after that. */
const FICHE_JOURS = 21;

/** Cards of the agenda. The day alone is there; the address and the price are on the event's page. */
export function lireListe(html: string): Lu[] {
  const $ = cheerio.load(html);
  return $("div.suggestion-event")
    .toArray()
    .flatMap((element) => {
      const carte = $(element);
      const lien = carte.find("a.stretched-link").first();
      const quand = propre(carte.find(".event-date").first().text());
      // "Les 04/02/2027, 10/02/2027": as many sessions as dates.
      const jours = /^les /i.test(quand) ? (quand.match(/\d{2}\/\d{2}\/\d{4}/g) ?? []).flatMap((d) => parseFrDate(d) ?? []) : [];
      const periode = parseFrPeriod(quand);
      if (!lien.attr("href") || !periode) return [];
      const seul = periode.du === periode.au;
      return [
        {
          titre: propre(lien.text()),
          url: new URL(lien.attr("href")!, SITE).href,
          ...(jours.length > 1
            ? { seances: jours.map((date) => ({ date, heure_debut: "" })) }
            : seul ? { seances: [{ date: periode.du, heure_debut: parseTime(quand) ?? "" }] } : periode),
          // The site writes a label ("Equipement", "Lieu Edito") before the name.
          lieu_nom: propre(carte.find(".location-text, .event-places").first().text()).replace(
            /^([EÉ]quipement|Lieu Edito)\s+/i,
            ""
          ),
          mots: [propre(carte.find(".first-tag").first().text())],
        },
      ];
    });
}

export function lireFiche(html: string): Pick<Lu, "adresse" | "code_postal" | "ville" | "prix"> {
  const $ = cheerio.load(html);
  const infos = $(".infos-pratiques").first();
  const adresse = propre(infos.find(".event-address").text());
  const [, rue, code, ville] = adresse.match(/^(.*?)\s*(\d{5})\s*(.*)$/) ?? [null, adresse, "", ""];
  return {
    ...(rue && { adresse: rue }),
    ...(code && { code_postal: code }),
    ...(ville && { ville }),
    prix: infos
      .find(".field--name-field-infos-pratiques-supp .field--item, .field--name-field-tarif .field--item")
      .toArray()
      // Block by block: "42 €" and the next line must not run together.
      .map((e) => propre($(e).html()?.replace(/<(br|\/p|\/li)[^>]*>/g, " ; ") ?? ""))
      .join(" ; "),
  };
}

async function completer(lu: Lu, { client, connu, fiches, aujourdhui }: Contexte): Promise<Lu> {
  const ancien = connu(lu.url!);
  const lien = ancien?.liens?.find((l) => l.url === lu.url);
  if (ancien && lien?.lu_le && daysBetween(lien.lu_le, aujourdhui) < FICHE_JOURS) {
    return { ...lu, adresse: ancien.adresse, prix: ancien.prix_entree, lu_le: lien.lu_le };
  }
  if (fiches.restantes <= 0) return lu;
  fiches.restantes--;
  return { ...lu, ...lireFiche(await client.texte(lu.url!)), lu_le: aujourdhui };
}

export const lyonFr: Source = {
  id: "lyon_fr",
  nom: "Ville de Lyon",
  page: `${SITE}/agenda`,
  condition: "robots.txt ouvert, aucune clause d'extraction dans les mentions légales.",
  hote: "www.lyon.fr",
  async lire(contexte) {
    const { client, aujourdhui } = contexte;
    const parUrl = new Map<string, Lu>();
    for (let page = 0; page < PAGES_MAX; page++) {
      const recherche = new URLSearchParams({
        field_lieu: "All",
        field_main_category: "All",
        field_auj_periode: "date",
        field_date_evenement_debut: aujourdhui,
        field_date_evenement_fin_1: addDays(aujourdhui, 90),
        page: String(page),
      });
      const cartes = lireListe(await client.texte(`${SITE}/agenda?${recherche}`));
      const nouvelles = cartes.filter((lu) => !parUrl.has(lu.url!));
      // Past the end, the site gives an empty page or the same one again.
      if (nouvelles.length === 0) break;
      nouvelles.forEach((lu) => parUrl.set(lu.url!, lu));
    }
    const lus: Lu[] = [];
    for (const lu of parUrl.values()) lus.push(await completer(lu, contexte));
    return lus;
  },
};
