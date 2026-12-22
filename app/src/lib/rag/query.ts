import type { LieuType, PriceRange } from "@/types";
import { normalizeText } from "@/lib/search/keywords";

/** What the user asked for, gathered over the whole conversation */
export interface VenueQuery {
  readonly type?: LieuType;
  /** Accepted arrondissements ("1er", "2e"… or "Villeurbanne") */
  readonly arrondissements?: readonly string[];
  /** Accepted price brackets */
  readonly prix?: readonly PriceRange[];
  /** Names of THEMES (any of them is enough) */
  readonly themes: readonly string[];
  /** Other meaningful words, e.g. a venue name */
  readonly words: readonly string[];
}

interface Theme {
  /** How users ask for it (tested on normalized text) */
  readonly ask: RegExp;
  /** Keywords looked up in the venue data */
  readonly match: readonly string[];
}

export const THEMES: Record<string, Theme> = {
  jazz: { ask: /\b(jazz|swing)\b/, match: ["jazz", "swing"] },
  techno: { ask: /\btechno\b/, match: ["techno"] },
  electro: { ask: /\b(electro|electronic|electronique|house|edm)\b/, match: ["electro", "techno", "house", "deep house", "edm"] },
  rock: { ask: /\b(rock|metal|punk)\b/, match: ["rock", "metal", "punk"] },
  "hip-hop": { ask: /\b(hip.?hop|rap|rnb|trap)\b/, match: ["hip-hop", "hip hop", "rap", "rnb", "trap"] },
  latino: { ask: /\b(latino|latina|latin|salsa|bachata|reggaeton)\b/, match: ["latino", "latin", "salsa", "bachata", "reggaeton"] },
  "musique live": { ask: /\b(concerts?|live|musiciens?|jam)\b/, match: ["concert", "live", "music venue", "jam session"] },
  vin: { ask: /\b(vins?|wines?|oenologie)\b/, match: ["vin", "wine"] },
  "bière": { ask: /\b(bieres?|beers?|pintes?|pints?|ipa|craft beer)\b/, match: ["bière", "beer", "brewery", "breweries", "microbrasserie", "brewpub"] },
  cocktail: { ask: /\b(cocktails?|mixologie)\b/, match: ["cocktail", "mixologie", "speakeasy"] },
  irlandais: { ask: /\b(irlandais|irish)\b/, match: ["irlandais", "irish"] },
  "karaoké": { ask: /\b(karaoke|chanter)\b/, match: ["karaoké"] },
  terrasse: { ask: /\b(terrasses?|plein air|dehors|exterieur|terrace|outdoor)\b/, match: ["terrasse"] },
  "péniche": { ask: /\b(peniches?|bateaux?|boat)\b/, match: ["péniche", "bateau", "boat"] },
  rooftop: { ask: /\b(rooftops?|toit)\b/, match: ["rooftop"] },
  speakeasy: { ask: /\b(speakeasy|speakeasies|bar cache|secret)\b/, match: ["speakeasy", "caché"] },
  LGBT: { ask: /\b(lgbt\w*|gay|gays|queer|lesbien\w*|drag)\b/, match: ["lgbt", "lgbtq", "lgbt-friendly", "gay", "queer"] },
  jeux: { ask: /\b(jeux|jeu|billard|flechettes?|board ?games?|darts|quiz)\b/, match: ["jeux", "billard", "fléchette", "quiz"] },
  sport: { ask: /\b(sports?|matchs?|foot|football|rugby)\b/, match: ["sport", "sportif", "match", "rugby", "foot"] },
  danse: { ask: /\b(danser|danse|dansant|dancefloor|dance|dancing)\b/, match: ["dansant", "danse", "danser", "dance club", "dance", "discothèque", "dancefloor"] },
};

const ORDINALS: Record<string, string> = {
  premier: "1er", deuxieme: "2e", second: "2e", troisieme: "3e", quatrieme: "4e", cinquieme: "5e",
  sixieme: "6e", septieme: "7e", huitieme: "8e", neuvieme: "9e",
  first: "1er", third: "3e", fourth: "4e", fifth: "5e", sixth: "6e", seventh: "7e", eighth: "8e", ninth: "9e",
};

/** Neighbourhoods by arrondissement: only 1 venue in 8 has its own in the data */
const NEIGHBOURHOODS: readonly (readonly [RegExp, readonly string[]])[] = [
  [/\bvieux.lyon\b|\bsaint.jean\b|\bst.jean\b|\bfourviere\b|\bsaint.georges\b|\bsaint.paul\b/, ["5e"]],
  [/\bpentes( de la croix.rousse)?\b|\bterreaux\b/, ["1er"]],
  [/\bcroix.rousse\b/, ["4e", "1er"]],
  [/\bpresqu.?ile\b/, ["1er", "2e"]],
  [/\bconfluences?\b|\bbellecour\b|\bperrache\b|\bainay\b|\bcordeliers\b/, ["2e"]],
  [/\bguillotiere\b/, ["7e", "3e"]],
  [/\bpart.dieu\b/, ["3e"]],
  [/\bgerland\b|\bjean mace\b/, ["7e"]],
  [/\bbrotteaux\b|\btete d'or\b/, ["6e"]],
  [/\bmonplaisir\b/, ["8e"]],
  [/\bvaise\b|\bgorge de loup\b/, ["9e"]],
  [/\bvilleurbanne\b|\bgratte.ciel\b/, ["Villeurbanne"]],
];

/** Words that carry no search meaning once the constraints are read */
const STOP_WORDS = new Set(
  `un une le la les l des du de d dans en a au aux et ou qui que quoi est pas pour par sur avec sans ce cet cette ces mon ma mes ton
  ta tes son sa ses je j tu il elle on nous vous ils me m te t se s y ne n si plus moins tres trop bien cher chere chers cheres
  the an is are in with near i want looking for find best to of my some any at good nice place somewhere there what where can go
  bon bonne bons bonnes meilleur meilleure meilleurs quel quelle quels quelles cherche cherchons veux voudrais aimerais connais
  recommande recommandes conseille propose trouve trouver trouve-moi moi toi aller sortir boire ecouter regarder manger faire voir passer
  peut peux pouvoir as ai avez soiree soir nuit tonight evening night ce-soir week-end weekend samedi vendredi jeudi demain
  lieu lieux endroit endroits coin truc quelque chose autre autres quartier arrondissement district lyon ville
  bonjour salut hello hi merci svp stp please oui non no yes plutot sinon instead mais aussi and or but also
  lequel laquelle lesquels mieux note notee comment what's who's ouvert ouverte heure heures loin pres proche
  entre amis ambiance sympa cool rendez-vous verre fete style genre type avoir etre c'est qu'il l'on`.split(/\s+/)
);

const CLUB = /\b(clubs?|boites?( de nuit)?|discotheques?|night ?clubs?|clubbing)\b/;
const BAR = /\b(bars?|pubs?|bistrots?|tavernes?)\b/;

const NOT_TOO_EXPENSIVE = /\b(pas|not) (trop|too) (chere?s?|expensive)\b|\b(abordables?|prix raisonnables?|affordable)\b/g;
const CHEAP = /\bpas chere?s?\b|\bbon marche\b|\bpetits? (budgets?|prix)\b|\beconomiques?\b|\bcheap\b|\bfauches?\b|\bbudget (serre|etudiant)\b/g;
const CHEAPER = /\bmoins chere?s?\b|\btrop chere?s?\b|\bcheaper\b|\btoo expensive\b/g;
const UPSCALE = /\bchics?\b|\bhaut de gamme\b|\bluxe\b|\bluxueu(x|se)s?\b|\bupscale\b|\bfancy\b|\bplus chere?s?\b|\bclasse\b/g;

const ALL_PRICES: readonly PriceRange[] = ["€", "€€", "€€€"];

/** Price brackets asked for in one message; `before` is what held until then */
function readPrice(text: string, before?: readonly PriceRange[]): readonly PriceRange[] | undefined {
  // "pas trop cher" contains "trop cher": read it first, then take it out.
  const rest = text.replace(NOT_TOO_EXPENSIVE, " ");
  if (rest !== text) return ["€", "€€"];
  if (rest.search(CHEAPER) >= 0) {
    const cheapest = before ? ALL_PRICES.indexOf(before[0]) : 0;
    // One notch below what was asked; without a price before, the cheapest.
    return cheapest > 0 ? ALL_PRICES.slice(0, cheapest) : ["€"];
  }
  if (rest.search(CHEAP) >= 0) return ["€"];
  if (rest.search(UPSCALE) >= 0) return ["€€€"];
  return undefined;
}

function readArrondissements(text: string): readonly string[] | undefined {
  const found = new Set<string>();
  const add = (n: string) => found.add(n === "1" ? "1er" : `${n}e`);

  for (const m of text.matchAll(/\b6900([1-9])\b/g)) add(m[1]);
  for (const m of text.matchAll(/(?<![\d,.])([1-9]) ?(?:er|ere|e|eme|ieme|nd|nde|st|rd|th)\b(?! (?:verre|fois|rendez|rdv|date|etage))/g)) add(m[1]);
  for (const m of text.matchAll(/\blyon ([1-9])\b/g)) add(m[1]);
  const words = Object.keys(ORDINALS).join("|");
  for (const m of text.matchAll(new RegExp(`\\b(?:le|du|au|the) (${words})\\b(?! (?:verre|rendez|rdv|date|drink|etage))`, "g"))) {
    found.add(ORDINALS[m[1]]);
  }
  if (found.size === 0) {
    // First match only: "pentes de la Croix-Rousse" is more precise than "Croix-Rousse".
    const area = NEIGHBOURHOODS.find(([pattern]) => pattern.test(text));
    area?.[1].forEach((a) => found.add(a));
  }
  return found.size > 0 ? [...found] : undefined;
}

function readType(text: string): LieuType | undefined {
  const club = CLUB.test(text.replace(/\bcomedy clubs?\b/g, " "));
  const bar = BAR.test(text);
  if (club === bar) return undefined; // neither, or "bar ou club"
  return club ? "club" : "bar";
}

/** Words left once the themes, places, prices and venue types are taken out */
export function readWords(message: string): string[] {
  let rest = normalizeText(message);
  for (const { ask } of Object.values(THEMES)) rest = rest.replace(new RegExp(ask, "g"), " ");
  for (const [pattern] of NEIGHBOURHOODS) rest = rest.replace(new RegExp(pattern, "g"), " ");
  for (const pattern of [NOT_TOO_EXPENSIVE, CHEAPER, CHEAP, UPSCALE, new RegExp(CLUB, "g"), new RegExp(BAR, "g")]) {
    rest = rest.replace(pattern, " ");
  }
  return rest
    .split(/[^a-z0-9'&-]+/)
    .map((w) => w.replace(/^(?:[ldjmtsnc]|qu)'/, "").replace(/^['-]+|['-]+$/g, ""))
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w) && !(w in ORDINALS) && !/^\d+\w{0,4}$/.test(w));
}

/** Starts like a reply to the previous answer: "et…", "plutôt…", "avec…" */
const FOLLOW_UP = /^(et|avec|plutot|non|mais|aussi|sinon|ou alors|and|with|but|also|instead)\b/;
const REPLACES_THEME = /\b(plutot|sinon|instead)\b/;

/**
 * Reads the user's messages, oldest first. A later message overrides what it
 * mentions and keeps the rest, so "et moins cher ?" still means the same kind
 * of venue in the same place. A message naming both a venue type and a theme
 * starts a new search, unless it reads like a reply. Unknown words alone
 * ("lequel est le plus calme ?") do not drop the theme.
 */
export function parseConversation(messages: readonly string[]): VenueQuery {
  let query: VenueQuery = { themes: [], words: [] };

  for (const message of messages) {
    const text = normalizeText(message).replace(/\s+/g, " ");
    const type = readType(text);
    const themes = Object.keys(THEMES).filter((name) => THEMES[name].ask.test(text));
    const words = readWords(text);
    const arrondissements = readArrondissements(text);
    const followUp = FOLLOW_UP.test(text);

    if (type && themes.length > 0 && !followUp) query = { themes: [], words: [] };

    const addsTheme = followUp && !REPLACES_THEME.test(text);
    query = {
      type: type ?? query.type,
      arrondissements: arrondissements ?? query.arrondissements,
      prix: readPrice(text, query.prix) ?? query.prix,
      themes:
        themes.length === 0 ? query.themes : addsTheme ? [...new Set([...query.themes, ...themes])] : themes,
      words: themes.length > 0 || words.length > 0 ? words : query.words,
    };
  }
  return query;
}
