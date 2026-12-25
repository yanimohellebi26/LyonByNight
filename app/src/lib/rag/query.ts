import type { Univers } from "@/types/guide";
import { mergeWhen, nowInLyon, readWhen, type Now, type When } from "@/lib/rag/when";
import { normalizeText } from "@/lib/search/keywords";

export type NightType = "bar" | "club";

/** What the user asked for, gathered over the whole conversation */
export interface PlaceQuery {
  readonly type?: NightType;
  /** Accepted kinds of places (any of them), as in the guide's `genres` */
  readonly genres?: readonly string[];
  /** Accepted parts of the guide, when the request is no more precise than that */
  readonly univers?: readonly Univers[];
  /** Accepted cuisines, as in the guide's `cuisine` */
  readonly cuisine?: readonly string[];
  /** Accepted zones ("1er", "2e"… or "villeurbanne") */
  readonly arrondissements?: readonly string[];
  /** Names of THEMES (any of them is enough) */
  readonly themes: readonly string[];
  /** Other meaningful words, e.g. the name of a place */
  readonly words: readonly string[];
  /** A preference, not a filter: few places give their prices */
  readonly cheap: boolean;
  /** Day and time asked for: a place known to be closed then is a miss, one without hours is said to be so */
  readonly when?: When;
}

interface Theme {
  /** How users ask for it (tested on normalized text) */
  readonly ask: RegExp;
  /** Keywords looked up in the guide */
  readonly match: readonly string[];
}

/** Atmospheres and drinks, looked up in the words of a place. */
export const THEMES: Record<string, Theme> = {
  jazz: { ask: /\b(jazz|swing)\b/, match: ["jazz", "jazzy", "swing"] },
  techno: { ask: /\btechno\b/, match: ["techno"] },
  electro: {
    ask: /\b(electro|electronic|electronique|house|edm)\b/,
    match: ["electro", "électronique", "techno", "house", "deep house", "edm"],
  },
  rock: { ask: /\b(rock|metal|punk)\b/, match: ["rock", "metal", "punk"] },
  "hip-hop": { ask: /\b(hip.?hop|rap|rnb|trap)\b/, match: ["hip-hop", "hip hop", "rap", "rnb", "trap"] },
  latino: {
    ask: /\b(latino|latina|latin|salsa|bachata|reggaeton)\b/,
    match: ["latino", "latin", "salsa", "bachata", "reggaeton"],
  },
  "musique live": { ask: /\b(concerts?|live|musiciens?|jam)\b/, match: ["concert", "live", "jam session"] },
  vin: { ask: /\b(vins?|wines?|oenologie)\b/, match: ["vin", "wine"] },
  bière: {
    ask: /\b(bieres?|beers?|pintes?|pints?|ipa|craft beer)\b/,
    match: ["bière", "beer", "brasserie artisanale", "microbrasserie", "brewpub"],
  },
  cocktail: { ask: /\b(cocktails?|mixologie)\b/, match: ["cocktail", "mixologie", "speakeasy"] },
  irlandais: { ask: /\b(irlandais|irish)\b/, match: ["irlandais", "irlandaise", "irlande", "irish"] },
  karaoké: { ask: /\b(karaoke|chanter)\b/, match: ["karaoké"] },
  terrasse: { ask: /\b(terrasses?|plein air|dehors|exterieur|terrace|outdoor)\b/, match: ["terrasse"] },
  péniche: { ask: /\b(peniches?|bateaux?|boat)\b/, match: ["péniche", "bateau", "boat"] },
  rooftop: { ask: /\b(rooftops?|toit)\b/, match: ["rooftop"] },
  speakeasy: { ask: /\b(speakeasy|speakeasies|bar cache|secret)\b/, match: ["speakeasy", "caché"] },
  LGBT: { ask: /\b(lgbt\w*|gay|gays|queer|lesbien\w*|drag)\b/, match: ["lgbt", "gay", "queer", "drag"] },
  jeux: {
    ask: /\b(jeux|jeu|billard|flechettes?|board ?games?|darts|quiz)\b/,
    match: ["jeux", "billard", "fléchette", "quiz", "arcade"],
  },
  sport: { ask: /\b(sports?|matchs?|foot|football|rugby)\b/, match: ["sport", "sportif", "match", "rugby", "foot"] },
  danse: {
    ask: /\b(danser|danse|dansant|dancefloor|dance|dancing)\b/,
    match: ["club", "dansant", "danse", "danser", "discothèque", "dancefloor"],
  },
  étudiant: { ask: /\b(etudiante?s?|students?|erasmus)\b/, match: ["étudiant"] },
};

/**
 * Kinds of places, by the words people use. The first ones win: "climbing gym"
 * is read as climbing, and the gym is taken out before the next line.
 */
export const KINDS: readonly (readonly [ask: RegExp, genres: readonly string[]])[] = [
  [
    /\b(?:cafes?|coffee ?shops?)\b.*\b(?:reviser|etudier|travailler|bosser|study|work|wi-?fi)\b/g,
    ["cafe-wifi", "coworking"],
  ],
  [
    /\b(?:reviser|etudier|travailler|bosser|study|studying|work remotely|remote work)\b/g,
    ["bibliotheque", "cafe-wifi", "coworking"],
  ],
  [/\bco-?working\b/g, ["coworking"]],
  [/\b(?:bibliotheques?|mediatheques?|library|libraries)\b/g, ["bibliotheque"]],
  [/\b(?:musees?|museums?)\b/g, ["musee"]],
  [/\b(?:cinemas?|movies?|films?)\b/g, ["cinema"]],
  [/\b(?:theatres?|theaters?|comedy clubs?)\b/g, ["theatre"]],
  [/\b(?:salles? de (?:spectacles?|concerts?)|operas?|auditorium|concert halls?)\b/g, ["salle"]],
  [/\b(?:galeries?(?: d'art)?|art galler(?:y|ies)|galler(?:y|ies))\b/g, ["galerie"]],
  [/\bcentres? culturels?\b/g, ["centre-culturel"]],
  [/\btraboules?\b/g, ["traboule"]],
  [/\b(?:eglises?|church(?:es)?|mosquees?|synagogues?|temples?)\b/g, ["lieu-de-culte"]],
  [/\b(?:murs? peints?|fresques?|murals?)\b/g, ["mur-peint"]],
  [/\b(?:monuments?|basiliques?|cathedrales?|landmarks?)\b/g, ["monument"]],
  [/\b(?:salles? d'escalade|escalade|grimper|climbing(?: gyms?)?|bouldering)\b/g, ["escalade"]],
  [/\b(?:agres|street ?workout|outdoor gyms?)\b/g, ["musculation-plein-air"]],
  [/\b(?:salles? de (?:sport|muscu\w*|fitness)|fitness|musculation|gyms?|crossfit)\b/g, ["salle-de-sport"]],
  [/\b(?:piscines?|nager|natation|swimming(?: pools?)?|swim)\b/g, ["piscine"]],
  [/\b(?:terrains? de )?basket(?:ball)?(?: courts?)?\b/g, ["basket"]],
  [/\bskate(?: ?parks?)?\b/g, ["skatepark"]],
  [/\b(?:ping.?pong|tennis de table|table tennis)\b/g, ["ping-pong"]],
  [/\b(?:petanque|boulodromes?|jouer aux boules)\b/g, ["petanque"]],
  [/\b(?:points? de vue|belvederes?|panoramas?|viewpoints?)\b/g, ["vue"]],
  [/\b(?:parcs?|jardins?|parks?|gardens?|pique.?niques?|picnics?|courir|jogging|footing|running)\b/g, ["parc"]],
  [/\bescape.?(?:games?|rooms?)\b/g, ["escape-game"]],
  [/\bbowlings?\b/g, ["bowling"]],
  [/\b(?:salles? de jeux|salles? d'arcade|laser ?games?|realite virtuelle)\b/g, ["salle-de-jeux"]],
  [/\b(?:cours de danse|ecoles? de danse|apprendre a danser|dance (?:class(?:es)?|schools?|lessons?))\b/g, ["danse"]],
  [/\b(?:strip.?(?:clubs?|tease))\b/g, ["strip-club"]],
  [/\b(?:fast.?foods?|restauration rapide)\b/g, ["restauration-rapide"]],
  [/\b(?:librairies?|bookshops?|bookstores?)\b/g, ["librairie"]],
  [/\b(?:friperies?|fripes?|thrift ?(?:shops?|stores?)|vintage (?:shops?|clothes))\b/g, ["friperie"]],
  [/\bbouchons?\b/g, ["bouchon"]],
  [/\b(?:boulangeries?|bakery|bakeries|croissants?)\b/g, ["boulangerie"]],
  [/\b(?:marches?|markets?)\b/g, ["marche"]],
  [/\b(?:chocolats?|chocolatiers?|chocolates?)\b/g, ["chocolatier"]],
  [/\b(?:glaces?|glaciers?|ice.?creams?)\b/g, ["glacier"]],
  [/\b(?:vegetarien\w*|vegetarian\w*|vegetalien\w*|vegan\w*|vege)\b/g, ["vegetarien"]],
];

/** Broader requests, only read when no kind was named. */
const PARTS: readonly (readonly [ask: RegExp, univers: readonly Univers[]])[] = [
  [/\b(?:restaurants?|restos?|manger|diner|dejeuner|eat|eating|food|dinner|lunch)\b/g, ["manger"]],
  [
    /\b(?:visiter|incontournables?|must.?sees?|sightseeing|tourist\w*|patrimoine|quoi voir|what to see)\b/g,
    ["patrimoine", "culture"],
  ],
  [/\b(?:culture\w*|expos?|expositions?|exhibitions?)\b/g, ["culture"]],
  [/\b(?:faire (?:du|un) sport|play sports?|work ?out)\b/g, ["sport"]],
  [/\b(?:balades?|balader|promenades?|promener|nature|walks?)\b/g, ["nature"]],
  [/\b(?:activites?|activities|things to do)\b/g, ["loisirs"]],
  [/\b(?:shopping|boutiques?|shops?)\b/g, ["shopping"]],
];

export const CUISINES: readonly (readonly [ask: RegExp, cuisine: readonly string[]])[] = [
  [/\b(?:italiens?|italiennes?|italian)\b/g, ["italian"]],
  [/\bpizz(?:as?|erias?)\b/g, ["pizza"]],
  [/\b(?:burgers?|hamburgers?)\b/g, ["burger"]],
  [/\b(?:japonais|japonaise|japanese)\b/g, ["japanese", "sushi", "ramen"]],
  [/\bsushis?\b/g, ["sushi"]],
  [/\bramens?\b/g, ["ramen"]],
  [/\b(?:libanais|libanaise|lebanese)\b/g, ["lebanese"]],
  [/\b(?:asiatiques?|asian)\b/g, ["asian", "japanese", "chinese", "thai", "vietnamese", "korean"]],
  [/\b(?:chinois|chinoise|chinese)\b/g, ["chinese"]],
  [/\b(?:vietnamiens?|vietnamiennes?|vietnamese)\b/g, ["vietnamese"]],
  [/\b(?:thai|thais|thailandais\w*)\b/g, ["thai"]],
  [/\b(?:coreens?|coreennes?|korean)\b/g, ["korean"]],
  [/\b(?:indiens?|indiennes?|indian)\b/g, ["indian"]],
  [/\b(?:mexicains?|mexicaines?|mexican|tacos)\b/g, ["mexican"]],
  [/\b(?:turcs?|turque|turkish|kebabs?)\b/g, ["turkish", "kebab"]],
  [/\b(?:grecs?|grecque|greek)\b/g, ["greek"]],
  [/\b(?:africains?|africaines?|african)\b/g, ["african"]],
  [/\b(?:gastronomiques?|gastro|fine dining)\b/g, ["fine_dining"]],
  [/\bcrepes?|creperies?\b/g, ["crepe"]],
  [/\bbrunchs?\b/g, ["brunch", "breakfast"]],
  [/\btapas\b/g, ["tapas"]],
];

const ORDINALS: Record<string, string> = {
  premier: "1er",
  deuxieme: "2e",
  second: "2e",
  troisieme: "3e",
  quatrieme: "4e",
  cinquieme: "5e",
  sixieme: "6e",
  septieme: "7e",
  huitieme: "8e",
  neuvieme: "9e",
  first: "1er",
  third: "3e",
  fourth: "4e",
  fifth: "5e",
  sixth: "6e",
  seventh: "7e",
  eighth: "8e",
  ninth: "9e",
};

/** Neighbourhoods by arrondissement: few places have their own in the data */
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
  [/\bvilleurbanne\b|\bgratte.ciel\b/, ["villeurbanne"]],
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
  lequel laquelle lesquels mieux note notee comment what's who's ouvert ouverte ouverts ouvertes ouvre sont heure heures loin pres proche
  entre amis ambiance sympa cool rendez-vous verre fete style genre type avoir etre c'est qu'il l'on
  visiter jouer acheter dimanche lundi mardi mercredi sunday monday tuesday wednesday thursday friday saturday deux trois jour jours days suis journee matin midi apres-midi salle terrain wifi wi-fi open now late maintenant tard minuit`.split(
    /\s+/
  )
);

export const CLUB = /\b(clubs?|boites?( de nuit)?|boites? a danser|discotheques?|night ?clubs?|clubbing)\b/;
const BAR = /\b(bars?|pubs?|bistrots?|tavernes?)\b/;
export const CHEAP =
  /\b(?:pas|not) (?:trop |too )?(?:chere?s?|expensive)\b|\bbon marche\b|\bmoins chere?s?\b|\btrop chere?s?\b|\bcheap(?:er)?\b|\btoo expensive\b|\babordables?\b|\baffordable\b|\bpetits? (?:budgets?|prix)\b|\beconomiques?\b|\bfauches?\b|\bbudget (?:serre|etudiant)\b|\bgratuite?s?\b|\bfree\b/g;

function readArrondissements(text: string): readonly string[] | undefined {
  const found = new Set<string>();
  const add = (n: string) => found.add(n === "1" ? "1er" : `${n}e`);

  for (const m of text.matchAll(/\b6900([1-9])\b/g)) add(m[1]);
  for (const m of text.matchAll(
    /(?<![\d,.])([1-9]) ?(?:er|ere|e|eme|ieme|nd|nde|st|rd|th)\b(?! (?:verre|fois|rendez|rdv|date|etage))/g
  ))
    add(m[1]);
  for (const m of text.matchAll(/\blyon ([1-9])\b/g)) add(m[1]);
  const words = Object.keys(ORDINALS).join("|");
  for (const m of text.matchAll(
    new RegExp(`\\b(?:le|du|au|the) (${words})\\b(?! (?:verre|rendez|rdv|date|drink|etage))`, "g")
  )) {
    found.add(ORDINALS[m[1]]);
  }
  if (found.size === 0) {
    // First match only: "pentes de la Croix-Rousse" is more precise than "Croix-Rousse".
    const area = NEIGHBOURHOODS.find(([pattern]) => pattern.test(text));
    area?.[1].forEach((a) => found.add(a));
  }
  return found.size > 0 ? [...found] : undefined;
}

function readType(text: string): NightType | undefined {
  const club = CLUB.test(text.replace(/\bcomedy clubs?\b/g, " "));
  const bar = BAR.test(text);
  if (club === bar) return undefined; // neither, or "bar ou club"
  return club ? "club" : "bar";
}

/** Takes the matches of a table out of the text, and returns what they mean. */
function take<T>(text: string, table: readonly (readonly [RegExp, readonly T[]])[]) {
  const found = new Set<T>();
  let rest = text;
  for (const [ask, values] of table) {
    const next = rest.replace(ask, " ");
    if (next !== rest) values.forEach((v) => found.add(v));
    rest = next;
  }
  return { found: found.size > 0 ? [...found] : undefined, rest };
}

/** The text without the words for a kind of place: what is left can be a name. */
export const withoutKinds = (text: string): string => take(text.replace(CHEAP, " "), KINDS).rest;

/** Words left once the themes, places, prices and kinds are taken out */
export function readWords(message: string): string[] {
  let rest = withoutKinds(normalizeText(message));
  for (const table of [PARTS, CUISINES]) rest = take<string>(rest, table).rest;
  for (const { ask } of Object.values(THEMES)) rest = rest.replace(new RegExp(ask, "g"), " ");
  for (const [pattern] of NEIGHBOURHOODS) rest = rest.replace(new RegExp(pattern, "g"), " ");
  for (const pattern of [CLUB, BAR]) rest = rest.replace(new RegExp(pattern, "g"), " ");
  return rest
    .split(/[^a-z0-9'&-]+/)
    .map((w) => w.replace(/^(?:[ldjmtsnc]|qu)'/, "").replace(/^['-]+|['-]+$/g, ""))
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w) && !(w in ORDINALS) && !/^\d+\w{0,4}$/.test(w));
}

/** The words for a kind of place, as said: in "un bar avec un jardin", the garden is worth looking up. */
const kindWords = (text: string): string[] =>
  KINDS.flatMap(([ask]) => text.match(ask) ?? []).flatMap((m) =>
    m.split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !STOP_WORDS.has(w))
  );

/** "What about Sunday lunch?" after a vegetarian restaurant: a time for the same table, not a new kind of place. */
const MEALS = /\b(?:dejeuner|lunch|diner|dinner)\b/g;
const TABLES = new Set(["bouchon", "vegetarien", "restauration-rapide"]);
const isAboutEating = ({ univers, cuisine, genres }: PlaceQuery): boolean =>
  Boolean(univers?.includes("manger") || cuisine || genres?.some((g) => TABLES.has(g)));

/** Starts like a reply to the previous answer: "et…", "plutôt…", "avec…" */
const FOLLOW_UP = /^(et|avec|plutot|non|mais|aussi|sinon|ou alors|and|with|but|also|instead)\b/;
const REPLACES_THEME = /\b(plutot|sinon|instead)\b/;

/**
 * Reads the user's messages, oldest first. A later message overrides what it
 * mentions and keeps the rest, so "et dans le 7e ?" still means the same kind
 * of place. A message naming both a kind of place and a theme starts a new
 * search, unless it reads like a reply. Unknown words alone ("lequel est le
 * plus calme ?") do not drop the theme.
 */
export function parseConversation(messages: readonly string[], now: Now = nowInLyon()): PlaceQuery {
  const blank: PlaceQuery = { themes: [], words: [], cheap: false };
  let query = blank;

  for (const message of messages) {
    const { when, rest: text } = readWhen(normalizeText(message).replace(/\s+/g, " "), now);
    const followUp = FOLLOW_UP.test(text);
    const type = readType(text);
    const plain = text.replace(CHEAP, " ");

    // In "un bar à pétanque", the bar is the kind of place and the rest describes it.
    const kinds = type ? { found: undefined, rest: plain } : take(plain, KINDS);
    const dishes = type ? { found: undefined, rest: kinds.rest } : take(kinds.rest, CUISINES);
    const askable = isAboutEating(query) ? dishes.rest.replace(MEALS, " ") : dishes.rest;
    const parts = type || kinds.found ? { found: undefined, rest: dishes.rest } : take(askable, PARTS);
    const asked = Object.keys(THEMES).filter((name) => THEMES[name].ask.test(parts.rest));
    // "Où danser la salsa ?" is about salsa: any club would do for the rest.
    const themes = asked.length > 1 ? asked.filter((name) => name !== "danse") : asked;
    const words = [...readWords(text), ...(type ? kindWords(plain) : [])];

    const univers = parts.found ?? (dishes.found && !kinds.found ? (["manger"] as const) : undefined);
    const kind = Boolean(type || kinds.found || univers);
    // A new search, but still for the evening they are planning.
    if (kind && themes.length > 0 && !followUp) query = { ...blank, when: query.when };

    const addsTheme = followUp && !REPLACES_THEME.test(text);
    // "Plutôt du jazz" after a museum: the museum does not hold any more.
    const keepsKind = !kind && (themes.length === 0 || query.type !== undefined || addsTheme);
    query = {
      type: keepsKind ? query.type : type,
      genres: keepsKind ? query.genres : kinds.found,
      univers: keepsKind ? query.univers : univers,
      cuisine: dishes.found ?? (keepsKind ? query.cuisine : undefined),
      arrondissements: readArrondissements(text) ?? query.arrondissements,
      themes:
        themes.length > 0
          ? addsTheme
            ? [...new Set([...query.themes, ...themes])]
            : themes
          : kinds.found || univers
            ? []
            : query.themes,
      words: kind || themes.length > 0 || words.length > 0 ? words : query.words,
      cheap: query.cheap || plain !== text,
      when: mergeWhen(query.when, when),
    };
  }
  return query;
}
