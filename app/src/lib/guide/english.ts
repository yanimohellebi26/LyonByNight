/**
 * The short French texts of the records, in English: moods and music of the
 * bars, and what the selection to visit says of prices, closures and transport.
 * english.test.ts fails when a record brings a text that is not here.
 */

/** Words that are the same in both languages are left out of the list. */
const WORDS: Record<string, string> = {
  "à thème": "themed",
  acoustique: "acoustic",
  allemand: "German",
  "ambiance film noir": "film noir",
  "ambiance sport": "sport",
  anglais: "English",
  "années 20": "1920s",
  "années 30": "1930s",
  "années 50-60": "1950s and 60s",
  "années 70": "1970s",
  "années 80": "1980s",
  "années folles": "Roaring Twenties",
  apéro: "early evening drinks",
  "art déco": "Art Deco",
  artisanales: "craft beers",
  associatif: "run by an association",
  astrologie: "astrology",
  "baby-foot": "table football",
  "bar festif": "party bar",
  bavarois: "Bavarian",
  belge: "Belgian",
  billard: "pool table",
  bières: "beers",
  "bières artisanales": "craft beers",
  "blind-test": "music quiz",
  "blind test": "music quiz",
  bois: "wood",
  britannique: "British",
  british: "British",
  bruyant: "noisy",
  "cabinet de curiosités": "cabinet of curiosities",
  caché: "hidden",
  calme: "quiet",
  cave: "cellar",
  caviste: "wine shop",
  chaleureux: "warm",
  chocolaterie: "chocolate",
  cirque: "circus",
  clandestin: "clandestine",
  "cocktail bar avec dj": "cocktail bar with DJ",
  coloré: "colourful",
  concerts: "live music",
  "concerts live": "live music",
  "concerts variés": "varied live music",
  console: "video games",
  convivial: "friendly",
  culturel: "arts",
  dansant: "dancing",
  danse: "dancing",
  danser: "dancing",
  décontracté: "relaxed",
  défis: "challenges",
  discothèque: "nightclub",
  "dj sets ponctuels": "occasional DJ sets",
  écossais: "Scottish",
  électro: "electro",
  "électro légère": "light electro",
  électronique: "electronic",
  élégant: "elegant",
  énigmes: "puzzles",
  étudiant: "student",
  étudiants: "students",
  "étudiants internationaux": "international students",
  évolutive: "changing through the evening",
  exotique: "exotic",
  famil: "family",
  féminine: "for women",
  festif: "party",
  festive: "party",
  fête: "party",
  feutré: "hushed",
  fléchettes: "darts",
  "folk irlandais": "Irish folk",
  "fond sonore": "background music",
  "gaming ost": "video game music",
  généraliste: "mixed",
  "généraliste club": "mixed, club",
  "halle à manger": "food hall",
  historique: "historic",
  "hits actuels": "current hits",
  hôtel: "hotel",
  improvisation: "improv",
  inclusif: "inclusive",
  indépendant: "independent",
  industriel: "industrial",
  intimiste: "intimate",
  irlandais: "Irish",
  italien: "Italian",
  jardin: "garden",
  "jazz doux": "soft jazz",
  "jazz manouche": "gypsy jazz",
  "jazz moderne et classique": "modern and classic jazz",
  "jeu de plateau": "board games",
  jeux: "games",
  karaoké: "karaoke",
  krach: "prices that move like a stock market",
  latino: "Latin",
  lesbien: "lesbian",
  "libre-service": "self-service",
  live: "live music",
  livres: "books",
  lumineux: "bright",
  mezzé: "meze",
  mixologie: "mixology",
  moto: "motorbikes",
  "musique irlandaise": "Irish music",
  "musique live": "live music",
  "new-yorkais": "New York style",
  "nouvelle-orléans": "New Orleans",
  néons: "neon lights",
  ost: "soundtracks",
  "petits prix": "low prices",
  pétanque: "pétanque",
  planches: "sharing boards",
  plantes: "plants",
  privatisation: "private hire",
  prix: "prices",
  raffiné: "refined",
  récup: "reclaimed furniture",
  rétro: "retro",
  rhum: "rum",
  "ruin's pub": "ruin pub",
  "scène ouverte": "open stage",
  soirées: "parties",
  "sous-sol": "basement",
  spiritueux: "spirits",
  tamisé: "dim light",
  taverne: "tavern",
  terrasse: "outdoor seating",
  théâtre: "theatre",
  tireuse: "beer taps",
  tireuses: "beer taps",
  urbain: "urban",
  variée: "varied",
  variété: "French pop",
  végétal: "greenery",
  velours: "velvet",
  "vins naturels": "natural wines",
  vinyle: "vinyl",
  vinyles: "vinyl",
  voûtée: "vaulted",
  voyage: "travel",
  vue: "view",
  "zéro déchet": "zero waste",
};

/** The same word in both languages, as the records write them. */
const SAME = new Set(
  "arcade,arty,bachata,bear,beer garden,belle époque,bingo,bistrot,blues,burgers,chic,chill,club,cocktails,coffee house,coffee shop,confluence,cosmos,cosy,dance,deep house,disco,dj,dj sets,dj soft,drag shows,e-sport,electro,electro underground,esport,folk,food court,funk,gamer,geek,gin,groovy,guinness,hip-hop,hits,house,indie,jam,jam sessions,jazz,jazz soft,jazzy,lounge,metal,nu-disco,peaky blinders,ping-pong,pop,pop rock,pop-rock,pub,quiz,rap,reggae,reggaeton,restaurant,rock,ruin pub,rugby,salsa,soul,speakeasy,sport,steampunk,street-art,surf,tapas,techno,tropical,underground,vintage,whisky,world,afterwork,art nouveau".split(
    ",",
  ),
);

/** Whole texts of the selection to visit. */
const TEXTS: Record<string, string> = {
  // Prices
  "Tarif selon la soirée": "Price depends on the night",
  "Tarif selon le concert": "Price depends on the concert",
  "Tarif selon le spectacle": "Price depends on the show",
  "Tarif réduit 11 € ; soirées jam gratuites (tarifs 2025)": "Reduced price €11; jam nights free (2025 prices)",
  "Bière 7 €, cocktails 15 à 17 €": "Beer €7, cocktails €15 to €17",
  "Visite guidée + 3 € ; inclus dans la Lyon City Card": "Guided tour €3 extra; included in the Lyon City Card",
  "Gratuit étudiants 18-25 ans et moins de 18 ans ; 18-25 ans en activité 7 €":
    "Free for students aged 18 to 25 and under-18s; €7 for other visitors aged 18 to 25",
  "Tarifs à partir de ; gratuit moins de 14 ans": "Starting prices; free under 14",
  "Entrée libre ; visites guidées des toits payantes": "Free entry; guided tours of the roofs are paid",
  "Site en accès libre": "Site open to all, free",
  "Vue depuis l'extérieur, gratuite": "Seen from outside, free",
  "Visites guidées 5 €": "Guided tours €5",
  "6 € de 18 à 25 ans ; gratuit moins de 18 ans": "€6 for ages 18 to 25; free under 18",
  "Menu 33 € ; midi 22 €": "Set menu €33; lunch €22",
  "Murs peints gratuits ; appartement témoin 7,50 € / 5 € ; parcours découverte 10 € / 7 €":
    "Painted walls free; show flat €7.50 / €5; discovery tour €10 / €7",
  "Un atelier 8 € / 6 € ; deux ateliers 12 € / 8 €": "One workshop €8 / €6; two workshops €12 / €8",
  "4 € de 18 à 25 ans ; gratuit moins de 18 ans ; exposition temporaire en cours 14 € / 8 €":
    "€4 for ages 18 to 25; free under 18; current temporary exhibition €14 / €8",
  "Tarif réduit 19,95 €": "Reduced price €19.95",
  "Tarif d'hiver ; réduit étudiants de moins de 26 ans ; été 8 € et 5,50 €":
    "Winter price; reduced for students under 26; summer €8 and €5.50",
  "Menu 36 € ; midi 23 à 26,50 € ; plat du jour 19 €": "Set menu €36; lunch €23 to €26.50; dish of the day €19",
  "Cours en accès libre ; visites guidées payantes": "Courtyards free to enter; guided tours are paid",
  "Menus de 25 à 30,50 €": "Set menus from €25 to €30.50",
  "Menu dès 28 € ; midi dès 20 €": "Set menu from €28; lunch from €20",
  "Mâchon du week-end 25 €": "Weekend mâchon (Lyon brunch) €25",
  "Participation libre, prix d'équilibre 13 €": "Pay what you want, break-even price €13",
  "Spectacles payants ; voir l'extérieur est gratuit": "Shows are paid; seeing the outside is free",
  "Menus de 29 à 39 €": "Set menus from €29 to €39",
  "Menu 36 € ; midi 18 à 26 €": "Set menu €36; lunch €18 to €26",
  "Partie publique": "Public part",
  "Menus de 34 à 43 €": "Set menus from €34 to €43",
  "Menus 29 à 39 € ; midi 18 à 23 € ; plat 15 €": "Set menus €29 to €39; lunch €18 to €23; main course €15",
  "Menu 29,50 €": "Set menu €29.50",
  "Menus de 32 à 49 €": "Set menus from €32 to €49",
  "Soir dès 27 € ; midi dès 22 € ; plat 14 €": "Dinner from €27; lunch from €22; main course €14",
  "Visite commentée 10 €, étudiants 7 € ; gratuit jusqu'à 11 ans":
    "Tour with commentary €10, students €7; free up to age 11",
  "Enfant 9 € ; incluse dans la Lyon City Card selon disponibilité":
    "Children €9; included in the Lyon City Card, subject to availability",
  "Entrée libre ; dégustation et restaurants payants": "Free entry; tastings and restaurants are paid",
  "Menu 41 € ; midi 21 €": "Set menu €41; lunch €21",
  "Menu 43 € ; midi 23 €": "Set menu €43; lunch €23",
  "8 € et 6 € avec exposition temporaire ; 4 € de 18 à 25 ans ; gratuit moins de 18 ans":
    "€8 and €6 with the temporary exhibition; €4 for ages 18 to 25; free under 18",
  "Enfant 13 €": "Children €13",
  "À la carte 6 à 8 € ; menus 8 à 12,90 €": "À la carte €6 to €8; set menus €8 to €12.90",
  "Carte de 6 à 11 €": "Dishes from €6 to €11",
  "Première séance 10 €, matériel compris ; tarif réduit étudiant":
    "First session €10, equipment included; reduced price for students",
  "Chaussons compris": "Climbing shoes included",
  "Visites guidées payantes": "Guided tours are paid",
  "7 € avec exposition temporaire ; gratuit étudiants 18-25 ans, moins de 18 ans et premier dimanche du mois":
    "€7 with the temporary exhibition; free for students aged 18 to 25, under-18s and on the first Sunday of the month",
  "9 € et 7 € avec exposition temporaire ; gratuit moins de 18 ans":
    "€9 and €7 with the temporary exhibition; free under 18",
  "Crypte et cachot seuls : 5 €": "Crypt and dungeon only: €5",
  "Menus de 33,50 à 38,50 €": "Set menus from €33.50 to €38.50",
  "Accès libre": "Free access",
  "Location de patins 3,30 € ; tarif réduit étudiants de moins de 26 ans":
    "Skate hire €3.30; reduced price for students under 26",
  "De 18 à 20,50 € selon le billet": "€18 to €20.50 depending on the ticket",
  "À partir de 18 € l'heure ; 30 minutes offertes avec la Lyon City Card":
    "From €18 an hour; 30 minutes free with the Lyon City Card",
  "Skatepark couvert payant dès 3 €, extérieur gratuit": "Indoor skatepark from €3, outdoor one free",
  "De 9 à 39 € selon la formule, réduit de 7 à 31 € ; musée OL 10 €, étudiants 8 €":
    "€9 to €39 depending on the option, reduced €7 to €31; OL museum €10, students €8",
  "13,20 € de 12 à 25 ans": "€13.20 for ages 12 to 25",
  "Visite complète ; expositions seules 7 €": "Full visit; exhibitions only €7",
  "Trois plages gratuites ; plage de L'atol' 8,50 € en 2026": "Three free beaches; L'atol' beach €8.50 in 2026",
  "Prix du théâtre ; gratuit le premier dimanche du mois ; train environ 10 €":
    "Price of the theatre; free on the first Sunday of the month; train about €10",
  "Ruelles en accès libre": "Lanes free to walk",
  "Train de 5 à 10 €": "Train €5 to €10",
  "Demi-journée à partir de 99 €, vendue par l'office du tourisme": "Half day from €99, sold by the tourist office",
  "Entrée libre": "Free entry",
  // Season
  "Baignade de juin à début septembre": "Swimming from June to early September",
  "Septembre, années impaires": "September, odd-numbered years",
  Octobre: "October",
  Mai: "May",
  "Juin et juillet": "June and July",
  Juin: "June",
  "Juillet et août": "July and August",
  "Début décembre, quatre jours autour du 8 (5 au 8 décembre en 2026)":
    "Early December, four days around the 8th (5 to 8 December in 2026)",
  "Début avril": "Early April",
  // Closures
  "Dimanche, lundi et mardi": "Sunday, Monday and Tuesday",
  "La nuit": "At night",
  "Lundi ; 1er janvier, 1er mai, 25 décembre": "Monday; 1 January, 1 May, 25 December",
  "Lundi hors vacances scolaires, et en été ; 1er janvier, 1er mai et 25 décembre":
    "Monday outside school holidays, and in summer; 1 January, 1 May and 25 December",
  "1er janvier, 1er mai, 25 décembre ; ferme à 17h les 24 et 31 décembre":
    "1 January, 1 May, 25 December; closes at 17:00 on 24 and 31 December",
  "Site fermé à la visite": "Not open to visitors",
  "Ouvre à 13h le 1er janvier, le lundi de Pâques, les 1er et 8 mai, le lundi de Pentecôte, les 14 juillet et 11 novembre":
    "Opens at 13:00 on 1 January, Easter Monday, 1 and 8 May, Whit Monday, 14 July and 11 November",
  "Fermé jusqu'au 25 février 2027": "Closed until 25 February 2027",
  "Ouvert le samedi en saison seulement (4 avril au 30 octobre en 2026)":
    "Open on Saturdays in season only (4 April to 30 October in 2026)",
  "Dimanche et lundi": "Sunday and Monday",
  "Accueil fermé du 24 décembre 2026 au 4 janvier 2027": "Reception closed from 24 December 2026 to 4 January 2027",
  "Dimanche, lundi et jours fériés ; du 19 au 23 janvier et du 3 au 21 août 2027":
    "Sunday, Monday and public holidays; 19 to 23 January and 3 to 21 August 2027",
  "Mardi et jours fériés": "Tuesday and public holidays",
  "Mardi matin hors vacances scolaires": "Tuesday morning outside school holidays",
  "Dimanche, sauf certains événements": "Sunday, except for some events",
  "Fermé du 21 décembre 2026 au 10 janvier 2027": "Closed from 21 December 2026 to 10 January 2027",
  "Dimanche soir": "Sunday evening",
  "Lundi et samedi": "Monday and Saturday",
  "Fermeture estivale du 1er au 21 août": "Summer closure from 1 to 21 August",
  "1er janvier et 25 décembre": "1 January and 25 December",
  "Samedi et dimanche": "Saturday and Sunday",
  "Dimanche, lundi et jours fériés (sauf 8 mai)": "Sunday, Monday and public holidays (except 8 May)",
  "Lundi et mardi hors vacances scolaires": "Monday and Tuesday outside school holidays",
  "Chaque commerce a ses horaires ; beaucoup ferment le lundi": "Each shop has its own hours; many close on Monday",
  "1er janvier, 1er et 8 mai, 14 juillet, 15 août, 1er et 11 novembre, 25 décembre":
    "1 January, 1 and 8 May, 14 July, 15 August, 1 and 11 November, 25 December",
  "Lundi et mardi ; jours fériés sauf 8 mai et 11 novembre":
    "Monday and Tuesday; public holidays except 8 May and 11 November",
  "Dimanche et lundi du 16 octobre au 30 avril": "Sunday and Monday from 16 October to 30 April",
  "Grille fermée de 23h à 6h30": "Gate closed from 23:00 to 06:30",
  Lundi: "Monday",
  "Mardi, mercredi et jeudi": "Tuesday, Wednesday and Thursday",
  "Lundi et mardi ; 1er janvier, dimanche de Pâques, 1er mai, 14 juillet, 25 décembre":
    "Monday and Tuesday; 1 January, Easter Sunday, 1 May, 14 July, 25 December",
  "Lundi et mardi ; 1er janvier, week-ends de Pâques et de Pentecôte, 1er mai, 25 décembre":
    "Monday and Tuesday; 1 January, Easter and Whitsun weekends, 1 May, 25 December",
  "25 décembre": "25 December",
  "Lundi ; dimanche soir": "Monday; Sunday evening",
  "Lundi matin et dimanche ; 1er janvier, lundi de Pâques, 1er mai, 15 août, 25 décembre":
    "Monday morning and Sunday; 1 January, Easter Monday, 1 May, 15 August, 25 December",
  "Dimanche après-midi": "Sunday afternoon",
  "Jours fériés et jours de match": "Public holidays and match days",
  "Du 16 octobre au 14 avril ; lundi et mardi": "From 16 October to 14 April; Monday and Tuesday",
  "1er janvier, 1er mai, 25 décembre ; en semaine hors vacances de la zone A":
    "1 January, 1 May, 25 December; weekdays outside the school holidays of zone A",
  "Théâtre fermé le lundi de septembre à mars": "Theatre closed on Mondays from September to March",
  "Lundi, mardi, mercredi et vendredi": "Monday, Tuesday, Wednesday and Friday",
  // Transport that follows no pattern
  "TER, gare de Vienne": "Regional train (TER), Vienne station",
  "TER, gare de Meximieux-Pérouges": "Regional train (TER), Meximieux-Pérouges station",
  "TER, gare de L'Arbresle": "Regional train (TER), L'Arbresle station",
  "départ en minibus depuis Lyon": "leaves Lyon by minibus",
};

const TRANSPORT = /^(?:métro|tram|funiculaire|bus) /;

/** "métro A Foch (à 210 m à vol d'oiseau)" → "metro A Foch (210 m away, straight line)". */
const transport = (text: string) =>
  text
    .replace(/\bmétro\b/g, "metro")
    .replace(/\bfuniculaire\b/g, "funicular")
    .replace(/\(à (\d+) m à vol d'oiseau\)/g, "($1\u00a0m away, straight line)")
    .replace(/\(à (\d+) m\)/g, "($1\u00a0m)")
    .replace(/ d'avril à septembre/g, " from April to September")
    .replace(/ depuis /g, " from ")
    .replace(/, arrêt /g, ", stop ")
    .replace(/(\d) et (\d)/g, "$1 and $2")
    .replaceAll(" ; ", "; ");

/** Null when there is no translation: the page then shows the French, marked as such. */
export function english(text: string): string | null {
  if (TEXTS[text]) return TEXTS[text];
  if (TRANSPORT.test(text)) return transport(text);
  const word = text.toLowerCase();
  return WORDS[word] ?? (SAME.has(word) ? text : null);
}

/** A short text of a record in the language of the page, with the language it ends up in. */
export function inLanguage(text: string, locale: string): { readonly text: string; readonly lang: "fr" | "en" } {
  const translated = locale === "en" ? english(text) : null;
  return translated === null ? { text, lang: "fr" } : { text: translated, lang: "en" };
}

/** A list of them; a translation can give the same word twice ("concerts", "live"). */
export function listInLanguage(texts: readonly string[], locale: string): string {
  return [...new Set(texts.map((x) => inLanguage(x, locale).text))].join(", ");
}
