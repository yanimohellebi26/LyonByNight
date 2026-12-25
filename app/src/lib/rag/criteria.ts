import { estRecent } from "@/lib/guide/tarifs";
import { normalizeText } from "@/lib/search/keywords";
import type { Lieu } from "@/types/guide";

/**
 * What a request asks of a place besides its kind and where it is: a budget, free
 * entry, step-free access, shelter from the rain, a diet, an atmosphere. The guide
 * often does not know: a place is then neither right nor wrong, and it is said.
 */
export interface Criteria {
  /** Euros a person, and whether it is about a pint */
  readonly max?: { readonly eur: number; readonly pint: boolean };
  /** A low price without a figure */
  readonly cheap: boolean;
  readonly free?: boolean;
  readonly access?: boolean;
  readonly happyHour?: boolean;
  readonly indoor?: boolean;
  readonly wifi?: boolean;
  /** The reduced fee counts */
  readonly student?: boolean;
  /** Names of WISHES */
  readonly wishes: readonly string[];
}

export const NO_CRITERIA: Criteria = { cheap: false, wishes: [] };

export const CHEAP =
  /\b(?:pas|not) (?:trop |too )?(?:chere?s?|expensive)\b|\bbon marche\b|\bmoins chere?s?\b|\btrop chere?s?\b|\bcheap(?:er)?\b|\btoo expensive\b|\babordables?\b|\baffordable\b|\bpetits? (?:budgets?|prix)\b|\beconomiques?\b|\bfauches?\b|\bbudget (?:serre|etudiant)\b|\bon a budget\b|\blow.cost\b|\binexpensive\b/g;

/** "Gluten free" and "we are free on Saturday" are not about the price, nor is "free wifi". */
const FREE =
  /\bgratuite?s?(?:ment)?\b(?! ?wi-?fi)|(?<!\b(?:gluten|lactose|dairy|milk|alcohol|meat|sugar|nut|smoke|car|am|are|i'm|we're)[ -])\b(?:for )?free\b(?! ?wi-?fi)(?! (?:on|this|tonight|tomorrow|time)\b)/g;
const FREE_WIFI = /\b(?:free wi-?fi|wi-?fi (?:gratuit|free)|gratuit wi-?fi)\b/g;
const ACCESS =
  /\b(?:fauteuils?(?: roulants?)?|pmr|handicap\w*|wheel ?chairs?|(?:personnes? )?a mobilite reduite|mobilite reduite|reduced mobility|disabled|step.free|accessible(?! (?:en|a|by|with|on) (?:metro|tram|bus|transports?|voiture|velo|pied|foot|car|bike)))\b/g;
const HAPPY = /\bhappy ?hours?\b/g;
const INDOOR = /\b(?:(?:s')?il pleut|pleut|pluie|pluvieux|rain(?:y|ing|s)?|a l'abri|(?:en|a l') ?interieur|indoors?)\b/g;
const WIFI = /\bwi-?fi\b/g;

const LESS = "(?:moins de|maximum|max|under|below|less than|jusqu'a|pas plus de|no more than|up to|budget(?: de| of)?)";
const EUROS = "(?:€|euros?\\b|eur\\b|balles\\b)";
const CAP = new RegExp(
  `(?:\\b${LESS} ?)?(?:€ ?(\\d{1,3})|\\b(\\d{1,3})(?:[.,]\\d+)? ?${EUROS})(?: ?(?:max(?:imum)?|ou moins|or less)\\b)?(?: (?:a|pour|for|between) (deux|trois|quatre|two|three|four|[2-9])\\b(?! ?(?:h|€|euros?)\\b))?(?: ?(?:par personne|(?:par|per) (?:tete|person)|chacun|each)\\b)?`,
  "g"
);
const PEOPLE: Record<string, number> = { deux: 2, two: 2, trois: 3, three: 3, quatre: 4, four: 4 };

interface Wish {
  /** As the guide would say it, in French */
  readonly name: string;
  readonly ask: RegExp;
  /** What a record says when it has it; null when no record ever says */
  readonly match: RegExp | null;
}

/** Asked for in words no field of the guide holds: looked up in what is written about the place. */
export const WISHES: readonly Wish[] = [
  { name: "halal", ask: /\bhalals?\b/g, match: /\bhalal\b/ },
  { name: "casher", ask: /\b(?:k|c)(?:asher|acher|osher)\b/g, match: /\b(?:casher|kasher|kosher)\b/ },
  { name: "sans gluten", ask: /\b(?:sans.gluten|gluten.free|coeliaques?|coeliac|celiac)\b/g, match: /\bsans gluten\b/ },
  { name: "sans lactose", ask: /\b(?:sans.(?:lactose|lait)|(?:lactose|dairy|milk).free)\b/g, match: /\bsans lactose\b/ },
  { name: "végan", ask: /\b(?:vegans?|vegetalien\w*)\b/g, match: /\b(?:vegans?|vegetalien\w*)\b/ },
  { name: "sans alcool", ask: /\b(?:sans alcool|non alcoolise\w*|alcohol.free|non.alcoholic|mocktails?)\b/g, match: /\bsans alcool\b/ },
  {
    name: "romantique",
    ask: /\b(?:romanti\w+|en amoureux|premiers? (?:rendez.vous|rdv|rencard|date)|1er (?:rendez.vous|rdv|date)|first date|date night|rencard|crush)\b/g,
    match: /\b(?:romanti\w+|intimistes?|tamise\w*|feutre\w*|cosy|cosi|chic)\b/,
  },
  {
    name: "calme",
    ask: /\b(?:calmes?|calmer|quiet(?:er)?|tranquilles?|peaceful|chill\w*|posee?s?|sans musique|no music|au calme)\b/g,
    match: /\b(?:calmes?|paisibles?|tranquilles?|feutre\w*|intimistes?|cosy|detente)\b/,
  },
  { name: "cosy", ask: /\b(?:cosy|cozy|cocooning|chaleureu(?:x|ses?))\b/g, match: /\b(?:cosy|cosi|chaleureu\w+|intimistes?|feutre\w*|tamise\w*)\b/ },
  {
    name: "avec vue",
    ask: /\b(?:(?:avec|with|and|et) (?:une? |a )?(?:belle |jolie |super |nice |great )?(?:vue|views?)(?: panoramique)?|(?:une|belle|a|nice) (?:vue|view)|vue panoramique)\b(?! d'ensemble)/g,
    match: /\b(?:vues?|panoram\w+|rooftop)\b/,
  },
  {
    name: "adapté à un groupe",
    ask: /\b(?:grandes? (?:tablees?|tables?)|(?:en|pour un|pour une|for a|big|large|grand) (?:groupes?|groups?|bande)(?: (?:de|of) \d+)?(?: personnes| people)?|(?:on|nous) (?:est|sera|serait|sommes) (?:[6-9]|[1-9]\d)\b(?! ?€)|we(?: are|'re) (?:[6-9]|[1-9]\d)\b|(?:pour|for|a) (?:[6-9]|[1-9]\d) (?:personnes|people|persons)|a [6-9](?= (?:quand|ce|demain|samedi|vendredi|dimanche)\b)|anniversaires?|birthdays?|evjf|evg|famille nombreuse)\b/g,
    match: /\b(?:groupes?|privatis\w+|grandes? tablees?)\b/,
  },
  {
    name: "adapté aux enfants",
    ask: /\b(?:(?:avec |with )?(?:des |mes |nos |les |my |our )?(?:enfants?|kids?|children)(?: (?:de|aged) [\d et,and-]+ans)?(?:.friendly)?|en famille|famil(?:y|ial\w*)(?:.friendly)?|bebes?|poussettes?|toddlers?)\b/g,
    match: /\b(?:en famille|jeune public|petits et grands|pour (?:les )?enfants)\b/,
  },
  {
    name: "original",
    ask: /\b(?:original(?:e|es|aux)?|originaux|insolites?|atypiques?|unusual|quirky|qui (?:change|sort de l'ordinaire))\b/g,
    match: /\b(?:originale?s?|originaux|insolites?|atypiques?|steampunk|clandestin\w*|speakeasy|cabinet de curiosites)\b/,
  },
  {
    name: "sécurité",
    ask: /\b(?:safe(?:ty|r)?|securite|secure|dangereu(?:x|ses?)|dangerous|craint|(?:pour une|une) (?:fille|femme) seule|seule la nuit)\b/g,
    match: null,
  },
  { name: "météo", ask: /\b(?:meteo|weather|quel temps (?:fait|fera)|forecast)\b/g, match: null },
  { name: "étoile Michelin", ask: /\b(?:etoiles? (?:au )?(?:guide )?michelin|michelin(?:.starr?(?:ed)?)?|(?<=\brest\w{0,8} )etoiles?)\b/g, match: null },
  { name: "chiens acceptés", ask: /\b(?:(?:avec |with )?(?:mon |my |les |a )?(?:chiens?|dogs?)(?: (?:acceptes?|friendly))?)\b/g, match: null },
  { name: "parking", ask: /\b(?:parkings?|se garer|to park)\b/g, match: null },
  { name: "affluence", ask: /\b(?:(?:du|de) monde|pas (?:trop )?(?:bonde|blinde)\w*|crowded|busy)\b/g, match: null },
];

const wishByName = new Map(WISHES.map((w) => [w.name, w]));

/** Reads the criteria out of a message (normalized text), and gives back the rest. */
export function readCriteria(text: string): { readonly criteria: Criteria; readonly rest: string } {
  let rest = text;
  const take = (pattern: RegExp, by = " "): boolean => {
    const next = rest.replace(pattern, by);
    const found = next !== rest;
    rest = next;
    return found;
  };

  let max: Criteria["max"];
  const pint = /\b(?:pintes?|pints?|bieres?|beers?|demis?)\b/.test(rest);
  rest = rest.replace(CAP, (_, before?: string, after?: string, people?: string) => {
    const total = Number(before ?? after);
    max = { eur: total / (people ? (PEOPLE[people] ?? Number(people)) : 1), pint };
    return " ";
  });
  const wifi = take(FREE_WIFI, " wifi ");
  const cheap = take(CHEAP);
  const free = take(FREE);
  const access = take(ACCESS);
  const happyHour = take(HAPPY);
  const indoor = take(INDOOR);
  // A vegan looks among the vegetarian tables: the kind stays in the text.
  const wishes = WISHES.filter(({ name, ask }) => take(ask, name === "végan" ? " vegetarien " : " ")).map((w) => w.name);
  return {
    criteria: {
      cheap,
      wishes,
      ...(max && { max }),
      ...(free && { free }),
      ...(access && { access }),
      ...(happyHour && { happyHour }),
      ...(indoor && { indoor }),
      // Left in the text: "un café avec wifi" is also a kind of place.
      ...((wifi || new RegExp(WIFI.source).test(rest)) && { wifi: true }),
    },
    rest,
  };
}

/** A later message adds criteria, or changes the budget. */
export const mergeCriteria = (before: Criteria, after: Criteria): Criteria => ({
  ...before,
  ...after,
  cheap: before.cheap || after.cheap,
  wishes: [...new Set([...before.wishes, ...after.wishes])],
});

/** The figures and the names above, for the words left over: "sans gluten" is not the name of a place. */
export const withoutCriteria = (text: string): string => readCriteria(text).rest;

/** Kinds one goes into when it rains, whatever the record says. */
export const INDOOR_KINDS: ReadonlySet<string> = new Set([
  "musee", "cinema", "escape-game", "bowling", "salle-de-jeux", "escalade", "bibliotheque", "theatre", "galerie", "piscine",
  "salle", "centre-culturel", "coworking", "salle-de-sport", "danse",
]);

/** Euros: at or under these, a place is said to be cheap. */
const CHEAP_PINT = 6;
const CHEAP_MEAL = 15;

export type Miss = "prix" | "gratuit" | "accès fauteuil" | "happy hour" | "à l'abri";

/** The cheapest known way in: a dish, a pint or an entry; null when no recent source says. */
function priceOf(lieu: Lieu, today: string, student = false): number | null {
  const pint = lieu.tarif && estRecent(lieu.tarif, today) ? lieu.tarif.pinte : undefined;
  if (lieu.univers === "manger") return lieu.tarif_min;
  if (lieu.univers === "sortir") return pint ?? lieu.tarif_min;
  if (lieu.gratuit) return 0;
  return (student ? lieu.visite?.tarif_etudiant_eur : null) ?? lieu.visite?.tarif_plein_eur ?? lieu.tarif_min;
}

function pintOf(lieu: Lieu, today: string): number | null {
  if (!lieu.tarif || !estRecent(lieu.tarif, today)) return null;
  const pints = [lieu.tarif.pinte, ...(lieu.tarif.happy_hours ?? []).map((h) => h.pinte)].filter((n) => n !== undefined);
  return pints.length > 0 ? Math.min(...pints) : null;
}

const texts = new WeakMap<Lieu, string>();
function textOf(lieu: Lieu): string {
  let text = texts.get(lieu);
  if (text === undefined) {
    text = normalizeText([lieu.nom, ...lieu.genres, ...lieu.ambiance, lieu.description, lieu.visite?.pourquoi.fr].filter(Boolean).join(" | "));
    texts.set(lieu, text);
  }
  return text;
}

export interface Checked {
  readonly misses: readonly Miss[];
  readonly unknown: readonly string[];
  /** From 0 to 1, how far under the budget the known price is: the cheapest come first */
  readonly saving: number;
}

/** What the record says of each criterion: false is a miss, not known has to be said. */
export function checkCriteria(lieu: Lieu, criteria: Criteria, today: string): Checked {
  const misses: Miss[] = [];
  const unknown: string[] = [];
  const check = (known: boolean | null, name: Miss) => {
    if (known === false) misses.push(name);
    else if (known === null) unknown.push(name);
  };
  const { max, cheap, free } = criteria;
  let saving = 0;
  const pay = (price: number | null, limit: number) => {
    check(price === null ? null : price <= limit, "prix");
    if (price !== null && price <= limit) saving = 1 - price / limit;
  };

  if (max?.pint) {
    pay(pintOf(lieu, today), max.eur);
  } else if (max || cheap) {
    pay(priceOf(lieu, today, criteria.student), max?.eur ?? (lieu.univers === "sortir" ? CHEAP_PINT : CHEAP_MEAL));
  }
  if (free) {
    const open = lieu.gratuit || lieu.visite?.tarif_plein_eur === 0 || (criteria.student && lieu.visite?.tarif_etudiant_eur === 0);
    // One does not eat for nothing because the market hall is free to enter.
    const paid = Boolean(lieu.tarif_min || lieu.visite?.tarif_plein_eur) || lieu.gratuit === false || lieu.univers === "manger";
    check(lieu.univers !== "manger" && open ? true : paid ? false : null, "gratuit");
  }
  if (criteria.access) check(lieu.acces_fauteuil, "accès fauteuil");
  if (criteria.happyHour) {
    const known = (lieu.tarif?.happy_hours?.length && estRecent(lieu.tarif, today)) || lieu.happy_hours_osm;
    check(known ? true : lieu.univers === "sortir" ? null : false, "happy hour");
  }
  if (criteria.indoor) {
    const sheltered = lieu.visite?.interieur ?? null;
    const usual = lieu.univers === "sortir" || lieu.univers === "manger" || lieu.genres.some((g) => INDOOR_KINDS.has(g));
    check(sheltered ?? (usual ? true : lieu.univers === "loisirs" ? null : false), "à l'abri");
  }
  if (criteria.wifi && !lieu.wifi && !lieu.genres.includes("cafe-wifi")) unknown.push("Wi-Fi");
  for (const name of criteria.wishes) {
    const { match } = wishByName.get(name)!;
    if (match && !match.test(textOf(lieu))) unknown.push(name);
  }
  return { misses, unknown, saving };
}

/** Wishes no record ever answers: said once, for all the places. */
export const neverKnown = ({ wishes }: Criteria): readonly string[] => wishes.filter((name) => wishByName.get(name)!.match === null);
