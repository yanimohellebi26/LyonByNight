import type { Univers } from "@/types/guide";
import { CHEAP, NO_CRITERIA, mergeCriteria, readCriteria, withoutCriteria, type Criteria } from "@/lib/rag/criteria";
import { CLOSE, readNear, type Near } from "@/lib/rag/near";
import { asksForOthers, readReference } from "@/lib/rag/reference";
import { mergeWhen, nowInLyon, readWhen, type Now, type When } from "@/lib/rag/when";
import { normalizeText } from "@/lib/search/keywords";

export { CHEAP };

export type NightType = "bar" | "club";

/** A message of the visitor, with the ids given in the answer just before it, in their order */
export interface Turn {
  readonly text: string;
  readonly cited?: readonly string[];
}

/** What the visitor does not want */
export interface Excluded {
  readonly types: readonly NightType[];
  readonly genres: readonly string[];
  readonly cuisine: readonly string[];
  readonly themes: readonly string[];
  readonly arrondissements: readonly string[];
}
const NOTHING: Excluded = { types: [], genres: [], cuisine: [], themes: [], arrondissements: [] };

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
  /** Names of THEMES */
  readonly themes: readonly string[];
  /** "Jazz ou rock": one of the themes is enough */
  readonly anyTheme?: boolean;
  /** Other meaningful words, e.g. the name of a place */
  readonly words: readonly string[];
  /** Budget, access, shelter, diet, atmosphere */
  readonly criteria: Criteria;
  readonly near?: Near;
  readonly excluded: Excluded;
  /** Ids of the places the last message is about: "le deuxième", "celui-là" */
  readonly about?: readonly string[];
  /** Ids of the places to be next to: "un bar à côté" after a restaurant */
  readonly around?: readonly string[];
  /** Ids already given, when something else is asked for */
  readonly seen?: readonly string[];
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
  terrasse: { ask: /\b(beer ?gardens?|biergarten|terrasses?|plein air|dehors|exterieur|terrace|outdoor)\b/, match: ["terrasse"] },
  péniche: { ask: /\b(peniches?|bateaux?|boat)\b/, match: ["péniche", "bateau", "boat"] },
  rooftop: { ask: /\b(rooftops?|toit)\b/, match: ["rooftop"] },
  speakeasy: { ask: /\b(speakeasy|speakeasies|bar cache|secret)\b/, match: ["speakeasy", "caché"] },
  LGBT: { ask: /\b(lgbt\w*|gay|gays|queer|lesbien\w*|drag)\b/, match: ["lgbt", "gay", "queer", "drag"] },
  jeux: { ask: /\b(jeux? (?:de societe|de plateau)|jeux|jeu|board ?games?)\b/, match: ["jeux", "jeu de plateau", "arcade"] },
  billard: { ask: /\b(billards?|pool table|snooker)\b/, match: ["billard"] },
  fléchettes: { ask: /\b(flechettes?|darts)\b/, match: ["fléchette"] },
  quiz: { ask: /\b(quiz|blind.?tests?|pub quiz)\b/, match: ["quiz", "blind test", "blind-test"] },
  sport: { ask: /\b(sports?|matchs?|match(?:es)?|foot|football|rugby)\b/, match: ["sport", "sportif", "match", "rugby", "foot"] },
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
  [/\b(?:cinemas?|cines?|movies?|films?)\b/g, ["cinema"]],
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

/** Read by the assistant only, after the kinds above: in the search field, "café" is also half of the names. */
const CAFES: typeof KINDS = [[/\b(?:cafes?|coffee ?shops?|coffee|salons? de the|tea ?rooms?)\b/g, ["cafe", "cafe-wifi"]]];
const SPOKEN_KINDS = [...KINDS, ...CAFES];

/** Broader requests, only read when no kind was named. */
const PARTS: readonly (readonly [ask: RegExp, univers: readonly Univers[]])[] = [
  [/\b(?:restaurants?|restos?|restau|manger|bouffer|diner|dejeuner|eats?|eating|food|dinner|lunch)\b/g, ["manger"]],
  [
    /\b(?:visiter|incontournables?|must.?sees?|sightseeing|tourist\w*|patrimoine|quoi voir|what to see)\b/g,
    ["patrimoine", "culture"],
  ],
  [/\b(?:culture\w*|expos?|expositions?|exhibitions?)\b/g, ["culture"]],
  [/\b(?:faire (?:du|un) sport|play sports?|work ?out)\b/g, ["sport"]],
  [/\b(?:balades?|balader|promenades?|promener|nature|walks?)\b/g, ["nature"]],
  [/\b(?:things to do|choses a (?:faire|voir))\b/g, ["patrimoine", "culture", "nature", "loisirs"]],
  [/\b(?:activites?|activities)\b/g, ["loisirs"]],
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
  [/\bguill(?:otiere)?\b/, ["7e", "3e"]],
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
  lequel laquelle lesquels mieux note notee comment what's who's ouvert ouverte ouverts ouvertes ouvre sont heure heures loin pres proche proches proximite cote vers autour face pas-loin nearby close next far there around coin
  entre amis ambiance sympa cool rendez-vous verre fete style genre type avoir etre c'est qu'il l'on
  beaucoup thank much many celui celle ceux celles milieu middle music musique sortie sorties teuf teufs fiesta out music's langue langues
  it its i'm we're you your one ones this that these those be been do does did how when why have has had will would could should like get got go going
  there's let's us we our they them he she if so not all any more most very just only even really around between
  possible fait fais font faut suis sommes sera serait ai as ait eu ete etre allons allez vais vas va vont viens venir
  veut veulent voulez voulons voulait aimons aime aimes adore envie besoin sais sait savez pense dis dit donne donnez donne-moi montre propose-moi conseilles conseiller conseils recommend recommendation recommendations suggest suggestion suggestions tell show give help need
  chez leur leurs notre nos votre vos tout tous toute toutes tu'as t'as y'a ya jusque jusqu'a depuis pendant avant apres ensuite puis alors donc car comme quand combien pourquoi parce
  super top genial genre bails wsh wesh hey coucou choper prendre mettre passe passes rester reste reviens monde gens personne personnes people person friends friend pote potes copains copines amies ami amie colocs
  petit petite petits petites grand grande grands grandes belle beau beaux jolie joli vrai vraie
  mat heure min minutes minute moment instant fois date an ans annee table tables adresse adresses place places spot spots endroit rue
  idee idees idea ideas something anything else other another everything nothing thing things option options choix
  hier semaine semaines week weeks mois month prochain prochaine next coming
  euros euro budget prix price prices cost costs tarif tarifs payer pay expensive menu
  drink drinks boisson boissons bouche soif faim hungry thirsty bouger bouffe
  visiter jouer acheter dimanche lundi mardi mercredi sunday monday tuesday wednesday thursday friday saturday deux trois jour jours days suis journee matin midi apres-midi salle terrain wifi wi-fi open now late maintenant tard minuit`.split(
    /\s+/
  )
);

/** "Club de course", "running club": people who meet, not a night club. */
export const CLUB =
  /\b((?<!(?:running|book|chess|sports?|tennis|hiking) )clubs?(?! (?:de |d')(?:course|running|sport|lecture|foot\w*|rugby|tennis|rando\w*|echecs|jeux|theatre))|boites?( de nuit)?|boites? a danser|discotheques?|night ?clubs?|clubbing)\b/;
const BAR =
  /\b(beer ?gardens?|biergarten|bars?|pubs?|bistrots?|tavernes?|rades?|troquets?|aperos?|aperitifs?|(?:boire|prendre) (?:un|des) (?:verres?|coups?)|drinks|a drink|se mettre une (?:race|mine|caisse))\b/;
/** The districts written in figures or in words */
function readDistricts(text: string): readonly string[] | undefined {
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
    new RegExp(`\\b(?:le|du|au|the) (${words})\\b(?! (?:verre|rendez|rdv|date|drink|etage|metro))`, "g")
  )) {
    found.add(ORDINALS[m[1]]);
  }
  return found.size > 0 ? [...found] : undefined;
}

/** First match only: "pentes de la Croix-Rousse" is more precise than "Croix-Rousse". */
const readArea = (text: string): readonly string[] | undefined => NEIGHBOURHOODS.find(([pattern]) => pattern.test(text))?.[1];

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

const NO =
  "(?<!\\b(?:pourquoi|why) )\\b(?:sauf|sans|hors|excepte|hormis|a part|pas|ni|except(?: for)?|but not|not|no|without|but|other than)";
/** Small words between the refusal and what is refused: "pas dans le", "sans musique" */
const BETWEEN = "(?: (?:de|du|des|un|une|la|le|les|l'|d'|a|an|the|any|dans|in|on|musique|music|trop|en|cuisine)){0,4} ?(?:d'|l')?";
/** "Tout sauf", "anything but": "but" alone only refuses after these. */
const ANYTHING_BUT = /\b(?:anything|everything|anywhere|tout) (?=(?:but|sauf)\b)/;

/** Takes out what is refused: "sauf italien", "pas de techno ni d'électro", "not in the 2nd". */
function readExcluded(text: string): { readonly excluded: Excluded; readonly rest: string } {
  const no = ANYTHING_BUT.test(text) ? NO : NO.replace("|but|", "|");
  let rest = text;
  const refused = (ask: RegExp): boolean => {
    let found = false;
    // What was refused leaves a mark, so that "pas de techno ou d'électro" refuses both.
    rest = rest.replace(new RegExp(`(?:${no}|§ *(?:ou|or|ni|nor)\\b)${BETWEEN}\\s*(?:${ask.source})`, "g"), () => {
      found = true;
      return " § ";
    });
    return found;
  };
  const both = (read: () => Excluded): Excluded => {
    // Twice: in "ni techno ni jazz", the order of the tables is not that of the words.
    const [a, b] = [read(), read()];
    return {
      types: [...a.types, ...b.types],
      genres: [...a.genres, ...b.genres],
      cuisine: [...a.cuisine, ...b.cuisine],
      themes: [...a.themes, ...b.themes],
      arrondissements: [...a.arrondissements, ...b.arrondissements],
    };
  };
  const excluded = both(() => ({
    genres: SPOKEN_KINDS.filter(([ask]) => refused(ask)).flatMap(([, genres]) => genres),
    cuisine: CUISINES.filter(([ask]) => refused(ask)).flatMap(([, cuisine]) => cuisine),
    themes: Object.keys(THEMES).filter((name) => refused(THEMES[name].ask)),
    types: ([["club", CLUB], ["bar", BAR]] as const).filter(([, ask]) => refused(ask)).map(([type]) => type),
    arrondissements: [
      ...NEIGHBOURHOODS.filter(([ask]) => refused(ask)).flatMap(([, zones]) => zones),
      ..."123456789".split("").filter((n) => refused(new RegExp(`${n} ?(?:er|e|eme|nd|st|rd|th)\\b(?: arrondissement| district)?`))).map((n) => (n === "1" ? "1er" : `${n}e`)),
    ],
  }));
  return { excluded, rest: rest.replace(/§/g, " ").replace(/\s+/g, " ").trim() };
}

/** The text without the words for a kind of place: what is left can be a name. */
export const withoutKinds = (text: string): string => take(text.replace(CHEAP, " "), KINDS).rest;

/** Words left once the themes, places, prices and kinds are taken out */
export function readWords(message: string): string[] {
  let rest = withoutCriteria(normalizeText(message));
  for (const table of [SPOKEN_KINDS, PARTS, CUISINES]) rest = take<string>(rest, table).rest;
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
  [...KINDS, ...CUISINES].flatMap(([ask]) => text.match(ask) ?? []).flatMap((m) =>
    m.split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !STOP_WORDS.has(w))
  );

/** "What about Sunday lunch?" after a vegetarian restaurant: a time for the same table, not a new kind of place. */
const MEALS = /\b(?:dejeuner|lunch|diner|dinner)\b/g;
const TABLES = new Set(["bouchon", "vegetarien", "restauration-rapide"]);
const isAboutEating = ({ univers, cuisine, genres }: PlaceQuery): boolean =>
  Boolean(univers?.includes("manger") || cuisine || genres?.some((g) => TABLES.has(g)));

/** Watching a match is done in a bar, not in a gym. */
const WATCHING = /\b(?:regarder|voir|mater|suivre|watch\w*|diffus\w*|retransm\w*)\b.{0,30}\b(?:matchs?|match(?:es)?|foot\w*|rugby|sports?|coupe|games?|euro)\b/;

/** One message, read on its own */
export interface Heard {
  readonly when: When;
  /** The message without the day, the hour and what is refused */
  readonly text: string;
  readonly type?: NightType;
  readonly genres?: readonly string[];
  readonly univers?: readonly Univers[];
  readonly cuisine?: readonly string[];
  readonly themes: readonly string[];
  readonly anyTheme: boolean;
  readonly districts?: readonly string[];
  readonly area?: readonly string[];
  readonly near?: Near;
  readonly criteria: Criteria;
  readonly excluded: Excluded;
  readonly words: readonly string[];
}

const namesKind = (text: string): boolean =>
  readType(text) !== undefined || [...SPOKEN_KINDS, ...PARTS, ...CUISINES].some(([ask]) => new RegExp(ask.source).test(text));

/** "Un resto avant d'aller en boîte", "a bar after dinner": only the first is asked for. */
function withoutOuting(text: string): string {
  const [, head, tail] = /^(.+?)\b(?:avant|before|apres|after) (?=(?:d'|de|le|la|l'|un|une|the|a|an|going|we|on|dinner|diner|manger)\b)(.+)$/.exec(text) ?? [];
  return head && namesKind(head) && namesKind(tail) ? head : text;
}

export function readMessage(message: string, now: Now, eating = false): Heard {
  const { when, rest: untimed } = readWhen(withoutOuting(normalizeText(message).replace(/\s+/g, " ")), now);
  const { excluded, rest: text } = readExcluded(untimed);
  const { near, rest: placed } = readNear(text, readArea(text) !== undefined);
  const { criteria: asks, rest: plain } = readCriteria(placed);
  const type = readType(plain);

  // In "un bar à pétanque", the bar is the kind of place and the rest describes it.
  const kinds = type ? { found: undefined, rest: plain } : take(plain, SPOKEN_KINDS);
  const dishes = type ? { found: undefined, rest: kinds.rest } : take(kinds.rest, CUISINES);
  const askable = eating ? dishes.rest.replace(MEALS, " ") : dishes.rest;
  const parts = type || kinds.found ? { found: undefined, rest: dishes.rest } : take(askable, PARTS);
  // A pint at a price: the bars that say it, whether or not they are known for their beers.
  const pint = asks.max?.pint;
  // "Un musée pour étudiants" asks for the reduced fee; only a bar can be a student place.
  const visit = !type && Boolean(kinds.found || parts.found || dishes.found);
  const student = THEMES.étudiant.ask.test(plain);
  const criteria: Criteria = { ...asks, ...(student && visit && { student }) };
  const asked = Object.keys(THEMES).filter((name) => !(pint && name === "bière") && !(visit && name === "étudiant")).filter((name) => THEMES[name].ask.test(parts.rest));
  return {
    when,
    text,
    type: type ?? (pint && !kinds.found && !parts.found ? "bar" : undefined),
    genres: kinds.found,
    univers: parts.found ?? (!type && !kinds.found && WATCHING.test(plain) ? (["sortir"] as const) : undefined) ?? (dishes.found && !kinds.found ? (["manger"] as const) : undefined),
    cuisine: dishes.found,
    // "Où danser la salsa ?" is about salsa: any club would do for the rest.
    themes: asked.length > 1 ? asked.filter((name) => name !== "danse") : asked,
    anyTheme: /\b(?:ou|or)\b/.test(parts.rest),
    districts: readDistricts(plain),
    // A stop of the metro with its own circle does not need the district around it.
    area: near?.within ? undefined : readArea(plain),
    near,
    criteria,
    excluded,
    words: [...readWords(plain), ...(type ? kindWords(plain.replace(/\bbeer ?gardens?\b/g, " ")) : [])],
  };
}

/** Starts like a reply to the previous answer: "et…", "plutôt…", "avec…" */
const FOLLOW_UP = /^(et|avec|plutot|non|mais|aussi|sinon|ou alors|and|with|but|also|instead)\b/;
const REPLACES_THEME = /\b(plutot|sinon|instead)\b/;
/** Music one goes out for: "something calmer" gives it up. */
const LOUD = new Set(["techno", "electro", "rock", "hip-hop", "latino", "danse", "karaoké", "musique live"]);

/**
 * Reads the user's messages, oldest first. A later message overrides what it
 * mentions and keeps the rest, so "et dans le 7e ?" still means the same kind
 * of place. A message naming both a kind of place and a theme starts a new
 * search, unless it reads like a reply. Unknown words alone ("lequel est le
 * plus calme ?") do not drop the theme. A message about a place already given
 * ("le deuxième est ouvert ?") leaves the search as it was.
 */
export function parseConversation(messages: readonly (string | Turn)[], now: Now = nowInLyon()): PlaceQuery {
  const blank: PlaceQuery = { themes: [], words: [], criteria: NO_CRITERIA, excluded: NOTHING };
  let query = blank;
  const given: string[] = [];

  for (const message of messages) {
    const { text: said, cited = [] } = typeof message === "string" ? { text: message } : message;
    given.push(...cited);
    const { when: before, about: last } = query;
    query = { ...query, about: undefined, seen: undefined };

    const heard = readMessage(said, now, isAboutEating(query));
    const others = asksForOthers(heard.text);
    const reference = readReference(heard.text, cited.length);
    const kind = Boolean(heard.type || heard.genres || heard.univers);
    const place = Boolean(heard.districts || heard.area || heard.near);
    const meant = reference?.ranks.map((r) => cited[r]) ?? [];

    // "Un bar près du deuxième" looks for a bar; "ce bar est ouvert ?" does not.
    const nextTo = kind && CLOSE.test(heard.text) && !place;
    if (reference && !nextTo && (reference.exact || !place)) {
      query = { ...query, about: meant, when: mergeWhen(before, heard.when) };
      continue;
    }
    // "Et dimanche ?", still about the place of the question before
    const onlyWhen = !kind && !place && !others && heard.when.dates && heard.words.length === 0 && heard.themes.length === 0;
    if (last && onlyWhen) {
      query = { ...query, about: last, when: mergeWhen(before, heard.when) };
      continue;
    }

    const followUp = FOLLOW_UP.test(heard.text) || others;
    const { themes, words } = heard;
    // A new search, but still for the evening they are planning.
    if (kind && themes.length > 0 && !followUp) query = { ...blank, when: query.when };

    const addsTheme = followUp && !REPLACES_THEME.test(heard.text);
    // "Plutôt du jazz" after a museum: the museum does not hold any more.
    const keepsKind = !kind && (themes.length === 0 || query.type !== undefined || addsTheme);
    const calmer = heard.criteria.wishes.includes("calme") && themes.length === 0;
    const around = nextTo ? (meant.length > 0 ? meant : cited) : [];
    query = {
      type: keepsKind ? query.type : heard.type,
      genres: keepsKind ? query.genres : heard.genres,
      univers: keepsKind ? query.univers : heard.univers,
      cuisine: heard.cuisine ?? (keepsKind ? query.cuisine : undefined),
      arrondissements: heard.districts ?? heard.area ?? (heard.near || around.length > 0 ? undefined : query.arrondissements),
      near: heard.near ?? (heard.districts || heard.area || around.length > 0 ? undefined : query.near),
      ...(around.length > 0 && { around }),
      themes:
        themes.length > 0
          ? addsTheme
            ? [...new Set([...query.themes, ...themes])]
            : themes
          : heard.genres || heard.univers
            ? []
            : calmer
              ? query.themes.filter((name) => !LOUD.has(name))
              : query.themes,
      anyTheme: themes.length > 0 ? heard.anyTheme : query.anyTheme,
      words: kind || themes.length > 0 || words.length > 0 ? words : query.words,
      // Another kind of place is another search: the free museum does not make the bar free.
      criteria: mergeCriteria(keepsKind || followUp ? query.criteria : lasting(query.criteria), heard.criteria),
      excluded: mergeExcluded(keepsKind ? query.excluded : NOTHING, heard.excluded),
      when: mergeWhen(query.when, heard.when),
      ...(others && given.length > 0 && { seen: [...given] }),
    };
  }
  return query;
}

/** What holds for the people going out, whatever they look for next */
const lasting = ({ access, cheap, wishes }: Criteria): Criteria => ({ cheap, wishes, ...(access && { access }) });

const mergeExcluded = (a: Excluded, b: Excluded): Excluded => ({
  types: [...a.types, ...b.types],
  genres: [...a.genres, ...b.genres],
  cuisine: [...a.cuisine, ...b.cuisine],
  themes: [...a.themes, ...b.themes],
  arrondissements: [...a.arrondissements, ...b.arrondissements],
});
