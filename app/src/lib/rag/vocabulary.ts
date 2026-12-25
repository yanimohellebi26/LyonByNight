import type { Univers } from "@/types/guide";

/**
 * The words people use and what they stand for in the guide. Shared by the
 * assistant and the search of the pages, so it runs in the browser too: nothing
 * here may read a file. Every pattern is tested on normalized text.
 */

export const CHEAP =
  /\b(?:pas|not) (?:trop |too )?(?:chere?s?|expensive)\b|\bbon marche\b|\bmoins chere?s?\b|\btrop chere?s?\b|\bcheap(?:er)?\b|\btoo expensive\b|\babordables?\b|\baffordable\b|\bpetits? (?:budgets?|prix)\b|\beconomiques?\b|\bfauches?\b|\bbudget (?:serre|etudiant)\b|\bon a budget\b|\blow.cost\b|\binexpensive\b/g;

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
export const SPOKEN_KINDS = [...KINDS, ...CAFES];

/** Broader requests, only read when no kind was named. */
export const PARTS: readonly (readonly [ask: RegExp, univers: readonly Univers[]])[] = [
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

export const ORDINALS: Record<string, string> = {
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
export const NEIGHBOURHOODS: readonly (readonly [RegExp, readonly string[]])[] = [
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
export const STOP_WORDS = new Set(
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
  ennui ennuie ennuies ennuyons bored boring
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
export const BAR =
  /\b(beer ?gardens?|biergarten|bars?|pubs?|bistrots?|tavernes?|rades?|troquets?|aperos?|aperitifs?|(?:boire|prendre) (?:un|des) (?:verres?|coups?)|drinks|a drink|se mettre une (?:race|mine|caisse))\b/;
