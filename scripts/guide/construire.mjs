// Construit la base du guide à partir de sources ouvertes et vérifiables.
//   data/lieux.json     bars, pubs, clubs, salles (le soir)
//   data/adresses.json  culture, patrimoine, manger, sport, nature, loisirs, étudier (le jour)
// Usage : node scripts/guide/construire.mjs [dossier des sources brutes]
import { existsSync, readdirSync } from "node:fs";
import { plages } from "./ouvertures.mjs";
import { RACINE, lire, ecrire, cle, slug, trouver, metres, ressemblance, sansAccent, memeAdresse } from "./commun.mjs";
import { dedoublonner } from "./doublons.mjs";

const SRC = process.argv[2] ?? `${RACINE}data/sources/`;
const AUJOURDHUI = new Date().toISOString().slice(0, 10);
const brut = (f, defaut) => (existsSync(`${SRC}/${f}`) ? lire(`${SRC}/${f}`) : defaut);

// ── Sources ────────────────────────────────────────────────────────────────

const osm = new Map();
for (const f of readdirSync(SRC).filter((f) => /^osm\d*\.json$/.test(f))) {
  for (const e of lire(`${SRC}/${f}`).elements ?? []) {
    const lat = e.lat ?? e.center?.lat,
      lng = e.lon ?? e.center?.lon;
    if (lat && lng)
      osm.set(`${e.type}/${e.id}`, {
        ref: `${e.type}/${e.id}`,
        nom: e.tags.name ?? "",
        t: e.tags,
        position: { lat, lng },
      });
  }
}
const OSM = [...osm.values()];
const contact = (p, champ) => (p.contact ?? []).map((c) => c[champ]).find(Boolean) ?? null;
const APIDAE = brut("lieux.json", { features: [] })
  .features.filter((f) => f.geometry?.coordinates && f.properties.datemaj >= "2024")
  .map(({ properties: p, geometry: g }) => ({
    nom: p.nom.trim(),
    p,
    position: { lng: g.coordinates[0], lat: g.coordinates[1] },
  }));
const SIRENE = brut("sirene.json", {});
const POSITIONS = brut("positions.json", {});
// Trois médias relaient le même palmarès (French Bar Awards) : on ne garde que l'original. Les contenus payés sont écartés.
const CITATIONS = brut("citations.json", []).filter(
  (c) =>
    !/sponsor/i.test(c.source) && !(c.source !== "French Bar Awards" && /100-meilleurs-bars|bar-awards/i.test(c.url))
);
const ANNUAIRE = /r[eé]pertoire/i; // dit qu'un lieu existe, pas qu'il est conseillé
const INCONTOURNABLES = brut("incontournables.json", []);

// ── Aides ──────────────────────────────────────────────────────────────────

const propre = (s) => s?.replace(/\s+/g, " ").trim() || null;
const lien = (u) => (!u ? null : /^https?:\/\//.test(u) ? u : `https://${u}`);
/** « @bar », « bar » ou une adresse complète → la page Instagram ; null pour une publication, un lieu ou un autre site. */
const instagram = (v) => {
  const nom = v?.match(/instagram\.com\/([\w.]+)/i)?.[1] ?? v?.trim().match(/^@?([\w.]{2,30})$/)?.[1];
  return nom && !/^(p|reel|reels|explore|stories)$/i.test(nom) ? `https://www.instagram.com/${nom}/` : null;
};
const oui = (v) =>
  v === undefined ? null : /^(yes|designated|only|wlan|free|limited)$/.test(v) ? true : v === "no" ? false : null;
const premiere = (texte, max = 220) => {
  const t = propre(texte);
  if (!t || t.length <= max) return t;
  const coupe = t.slice(0, max),
    fin = Math.max(coupe.lastIndexOf(". "), coupe.lastIndexOf("! "), coupe.lastIndexOf("? "));
  return fin > 60 ? coupe.slice(0, fin + 1) : `${coupe.slice(0, coupe.lastIndexOf(" "))}…`;
};

const ARR = {
  69381: "1er",
  69382: "2e",
  69383: "3e",
  69384: "4e",
  69385: "5e",
  69386: "6e",
  69387: "7e",
  69388: "8e",
  69389: "9e",
};
const POLYGONES = brut("arrondissements.json", { features: [] }).features;
function dedans([x, y], anneau) {
  let ok = false;
  for (let i = 0, j = anneau.length - 1; i < anneau.length; j = i++) {
    const [xi, yi] = anneau[i],
      [xj, yj] = anneau[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ok = !ok;
  }
  return ok;
}
/** Arrondissement d'après la position (contours de la Métropole), pas d'après l'adresse saisie. */
function arrondissement({ lat, lng }) {
  for (const { geometry: g, properties: p } of POLYGONES) {
    const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
    if (polys.some((r) => dedans([lng, lat], r[0]))) return ARR[p.insee] ?? null;
  }
  return null;
}

/** Lyon (et son arrondissement) ou Villeurbanne ; null ailleurs. */
const commune = (position, adresse) =>
  arrondissement(position) ? "Lyon" : /villeurbanne|69100/i.test(adresse ?? "") ? "Villeurbanne" : null;
const INVERSE = brut("inverse.json", {});
const clePosition = ({ lat, lng }) => `${lat.toFixed(5)},${lng.toFixed(5)}`;
const precise = (adresse) => /\d+.*[a-z]{4}.*,/i.test(sansAccent(adresse)) && !/^lyon/i.test(adresse);
/** Un numéro et une rue : « 24 rue Pizay, 69001 Lyon », pas « Lyon 1er » ni « Quai Augagneur ». */
const numerotee = (adresse) =>
  /\d+[^,]*[a-z]{4}/.test(
    sansAccent(adresse)
      .replace(/\b69\d{3}\b.*/, "")
      .replace(/^lyon.*/, "")
  );

const adresseOsm = (t) => {
  const v = (k) => t[`addr:${k}`] ?? t[`contact:${k}`];
  if (!v("street")) return null;
  return [
    `${v("housenumber") ?? ""} ${v("street")}`.trim(),
    [v("postcode"), v("postcode") === "69100" ? "Villeurbanne" : (v("city") ?? "Lyon")].filter(Boolean).join(" "),
  ].join(", ");
};
const adresseApidae = (p) => {
  const a = p.address ?? {};
  return a.streetAddress
    ? `${propre(a.streetAddress)}, ${a.postalCode} ${a.addressLocality?.replace(/ \d+(er|e|ème)?$/, "")}`
    : null;
};
const maps = (nom, adresse) =>
  `https://www.google.com/maps/search/?${new URLSearchParams({ api: "1", query: `${nom} ${adresse ?? "Lyon"}` })}`;
const BAR = /^(bar|pub|nightclub|biergarten|music_venue|hookah_lounge|karaoke_box)$/;
const srcOsm = (o) => ({
  ...(BAR.test(o.t.amenity ?? "") && { barOsm: true }),
  nom: "OpenStreetMap",
  url: `https://www.openstreetmap.org/${o.ref}`,
  date: o.t["check_date:opening_hours"] ?? o.t.check_date ?? o.t["survey:date"] ?? null,
});
const srcApidae = (a) => ({
  nom: "ONLYLYON Tourisme",
  url: "https://data.grandlyon.com",
  date: a.p.datemaj.slice(0, 10),
});
const srcSirene = (s) => ({
  nom: "Répertoire SIRENE",
  url: `https://annuaire-entreprises.data.gouv.fr/etablissement/${s.siret}`,
  date: AUJOURDHUI,
});

const slugs = new Set();
const unique = (s) => {
  let x = s || "lieu",
    n = 2;
  while (slugs.has(x)) x = `${s}-${n++}`;
  slugs.add(x);
  return x;
};

/** Horaires en toutes lettres, sauf ceux d'une année passée ou de la période du Covid. */
const encoreValable = (texte) => {
  const annees = texte?.match(/\b20\d\d\b/g) ?? [];
  return /covid/i.test(texte ?? "") || (annees.length && annees.every((a) => a < AUJOURDHUI.slice(0, 4)))
    ? null
    : propre(texte);
};

/** Champs communs à toutes les fiches, avec la source de chacun choisie dans un ordre fixe. */
function commun({ nom, position, o, a, adresse, relue = null }) {
  const t = o?.t ?? {},
    p = a?.p ?? {};
  const connues = [
    o && adresseOsm(t),
    a && adresseApidae(p),
    adresse?.replace(/, France$/, "").replace(/ Lyon \S+ Arrondissement$/, " Lyon"),
  ].filter(Boolean);
  const adr = connues.find(precise) ?? relue ?? INVERSE[clePosition(position)] ?? connues[0] ?? null;
  return {
    adresse: adr,
    arrondissement: arrondissement(position),
    commune: commune(position, adr),
    coordonnees: { lat: +position.lat.toFixed(6), lng: +position.lng.toFixed(6) },
    horaires_osm: t.opening_hours ?? null,
    horaires_texte: t.opening_hours ? null : encoreValable(p.ouvertureenclair),
    site_web: lien(t.website ?? t["contact:website"] ?? contact(p, "Site web (URL)")),
    instagram: instagram(t["contact:instagram"]) ?? instagram(contact(p, "Instagram")),
    telephone: propre(t.phone ?? t["contact:phone"] ?? contact(p, "Téléphone")),
    google_maps: maps(nom, adr),
    acces_fauteuil: t.wheelchair ? oui(t.wheelchair) : null,
  };
}

// ── Le soir ────────────────────────────────────────────────────────────────

const GENRES = [
  ["club", /club|bo[iî]te|discoth/i],
  ["cocktails", /cocktail|speakeasy/i],
  ["bieres", /bi[eè]re|brasseur|craft/i],
  ["vins", /\bvins?\b/i],
  ["pub", /\bpub\b/i],
  ["concert", /concert|salle|jazz|live/i],
  ["jeux", /jeux/i],
  ["rooftop", /rooftop|toit/i],
  ["peniche", /p[eé]niche/i],
  ["lgbt", /lgbt|gay/i],
  ["etudiant", /[eé]tudiant/i],
  ["karaoke", /karaok/i],
];
function genresNuit(o, citations, ancien) {
  const g = new Set(),
    t = o?.t ?? {};
  if (t.amenity === "nightclub") g.add("club");
  if (t.amenity === "pub") g.add("pub");
  if (t.amenity === "music_venue" || t.live_music === "yes") g.add("concert");
  if (t.microbrewery === "yes" || t["drink:craft_beer"] || (t.brewery ?? "").split(";").length > 2) g.add("bieres");
  if (/^(yes|primary|welcome|only)$/.test(t.lgbtq ?? "")) g.add("lgbt");
  if (t.karaoke === "yes" || t.amenity === "karaoke_box") g.add("karaoke");
  if (/wine/.test(`${t.bar} ${t.cuisine} ${t["drink:wine"] && "wine"}`)) g.add("vins");
  if (/cocktail/.test(`${t.bar} ${t["drink:cocktail"] && "cocktail"}`)) g.add("cocktails");
  const mots = [
    ...citations.map((c) => `${c.genre} ${(c.ambiance ?? []).join(" ")}`),
    t.name ?? "",
    ancien?.sources.includes("liste4") === false ? ancien.categorie.split("&")[0] : "",
  ].join(" ");
  for (const [k, re] of GENRES) if (re.test(mots)) g.add(k);
  return [...g];
}

const ACTIFS = OSM.filter(
  (o) => o.nom && /^(bar|pub|nightclub|biergarten|music_venue|hookah_lounge|karaoke_box)$/.test(o.t.amenity ?? "")
);
const TOUS = OSM.filter((o) => o.nom && (o.t.amenity || o.t.leisure || o.t.tourism || o.t.shop));
const FERMES = OSM.filter((o) => o.t["disused:amenity"]).map((o) => ({ ...o, nom: o.nom || o.t.old_name || "" }));
const NOCTURNE = APIDAE.filter((a) => a.p.theme.includes("Nocturne"));
// Noms et adresses de la première version du site : une piste à vérifier, jamais une preuve.
const anciens = lire(`${RACINE}data/premiere-liste.json`);

const pris = new Set(),
  nuit = [],
  ecartes = [];
const citees = new Set();
/** Citations d'un lieu : même nom, et même adresse ou position proche quand le média les donne. */
const citationsDe = (nom, position, adresse) =>
  CITATIONS.filter((c) => {
    const r = ressemblance(c.nom, nom),
      p = POSITIONS[c.adresse];
    return p
      ? (r > 0.72 && metres(p, position) < 120) || (r > 0.92 && metres(p, position) < 400)
      : r > 0.92 || (r > 0.72 && c.adresse && adresse && memeAdresse(c.adresse, adresse));
  });

function ajouterNuit({ nom, position, o, a, ancien, sirene, adresse }) {
  // L'ancienne adresse ne vaut que si elle tombe bien là où une source ouverte situe le lieu.
  const p = POSITIONS[ancien?.adresse],
    vieille = p && metres(p, position) > 200 ? null : ancien?.adresse;
  const base = commun({ nom, position, o, a, adresse: adresse ?? vieille });
  const cit = citationsDe(nom, position, base.adresse);
  cit.forEach((c) => citees.add(c));
  const ferme = cit.some((c) => c.fermé === true);
  if (ferme) return ecartes.push({ nom, raison: "fermeture signalée dans la presse" });
  const t = o?.t ?? {},
    genres = genresNuit(o, cit, ancien);
  const main = ancien && !ancien.sources.includes("liste4");
  const guides = [
    ...new Map(
      cit
        .filter((c) => !ANNUAIRE.test(c.source))
        .map((c) => [c.source, { nom: c.source, url: c.url, date: c.date_article ?? null }])
    ).values(),
  ];
  const sources = [
    o && srcOsm(o),
    a && srcApidae(a),
    sirene?.etat === "ouvert" && srcSirene(sirene),
    ...cit
      .filter((c) => ANNUAIRE.test(c.source))
      .slice(0, 1)
      .map((c) => ({ nom: "ONLYLYON Tourisme", url: c.url, date: c.date_article ?? null })),
  ].filter(Boolean);
  // Le registre seul dit qu'une entreprise est ouverte, pas que c'est un bar : son activité doit le confirmer.
  if (!o && !a && !guides.length && sources.length && !/^(56\.30|93\.2|90\.0)/.test(sirene.activite))
    return ecartes.push({ nom, raison: "restaurant ou commerce d'après le registre" });
  if (!sources.length && !guides.length) return ecartes.push({ nom, raison: "aucune source ouverte ne le confirme" });
  nuit.push({
    id: ancien?.id ?? `osm-${o?.ref.replace("/", "-") ?? slug(nom)}`,
    nom,
    slug: unique(ancien?.slug ?? slug(nom)),
    type: genres.includes("club") ? "club" : "bar",
    genres,
    ...base,
    quartier: ancien?.quartier ?? null,
    description: a ? premiere(a.p.descrcourtfr) : null,
    ambiance: [...new Set(cit.flatMap((c) => c.ambiance ?? []))]
      .filter((m) => !/incontournable|meilleur|top/i.test(m))
      .slice(0, 5),
    terrasse: oui(t.outdoor_seating) ?? (cit.some((c) => c.ambiance?.includes("terrasse")) ? true : null),
    wifi: t.internet_access ? oui(t.internet_access) : null,
    manger: t.food || t.cuisine ? t.food !== "no" : null,
    cuisine: t.cuisine?.split(";").map((c) => c.trim()) ?? [],
    happy_hours_osm: t.happy_hours ?? null,
    prix:
      main && ancien.prix
        ? { pinte: ancien.prix.pinte_moy, cocktail: ancien.prix.cocktail_moy }
        : { pinte: null, cocktail: null },
    musique: main ? ancien.musique : [],
    non_verifie: main
      ? [ancien.musique.length && "musique", (ancien.prix.pinte_moy || ancien.prix.cocktail_moy) && "prix"].filter(
          Boolean
        )
      : [],
    guides,
    sources,
    date_maj: AUJOURDHUI,
  });
}

const numeroArr = (adresse) =>
  adresse
    ?.match(/lyon (\d)|6900(\d)/i)
    ?.slice(1)
    .find(Boolean) ?? null;
/** Position de l'adresse qu'un guide donne à ce nom exact, dans le même arrondissement quand on le connaît. */
const adresseCitee = ({ nom, adresse }) =>
  CITATIONS.filter((c) => {
    const [x, y] = [numeroArr(adresse), numeroArr(POSITIONS[c.adresse]?.adresse)];
    return ressemblance(c.nom, nom) >= 0.95 && y && (!x || x === y);
  }).map((c) => POSITIONS[c.adresse])[0] ?? null;
/** Anciennes fiches qui désignaient le même établissement qu'une autre : leur page redirige vers celle qui reste. */
const doubles = [],
  parRef = new Map();
for (const l of anciens) {
  let o = trouver(l.nom, l.coordonnees, TOUS),
    a = trouver(l.nom, l.coordonnees, NOCTURNE);
  const s = SIRENE[l.slug];
  // Beaucoup d'anciennes positions sont le centre d'un arrondissement : sans fiche ouverte à cet endroit,
  // seule une adresse numérotée, la sienne ou celle que donne un guide, situe le lieu.
  const situe = o || a ? null : numerotee(l.adresse) ? (POSITIONS[l.adresse] ?? l.coordonnees) : adresseCitee(l);
  if (situe) {
    o = trouver(l.nom, situe, TOUS);
    a = trouver(l.nom, situe, NOCTURNE);
  }
  const f = !o && trouver(l.nom, situe ?? l.coordonnees, FERMES);
  const position = o?.position ?? a?.position ?? situe;
  if (!position) {
    ecartes.push({ nom: l.nom, raison: "sans position" });
    continue;
  }
  if (f || (!o && s?.etat === "ferme")) {
    ecartes.push({
      nom: l.nom,
      raison: f ? "désaffecté dans OpenStreetMap" : `fermé au registre (${s.fermeture ?? "date inconnue"})`,
    });
    continue;
  }
  if (
    o &&
    !/^(bar|pub|nightclub|biergarten|music_venue|hookah_lounge|karaoke_box|theatre|arts_centre|casino)$/.test(
      o.t.amenity ?? ""
    ) &&
    !citationsDe(l.nom, position, l.adresse).length
  ) {
    ecartes.push({ nom: l.nom, raison: `ni bar ni club : ${o.t.amenity ?? o.t.shop ?? o.t.tourism}` });
    continue;
  }
  if (o) {
    if (pris.has(o.ref)) {
      ecartes.push({ nom: l.nom, raison: "doublon" });
      doubles.push([l, o.ref]);
      continue;
    }
    parRef.set(o.ref, l.id);
    pris.add(o.ref);
  }
  ajouterNuit({ nom: o?.nom ?? l.nom, position, o, a, ancien: l, sirene: s, adresse: situe?.adresse });
}
for (const o of ACTIFS)
  if (
    !pris.has(o.ref) &&
    !nuit.some((n) => ressemblance(n.nom, o.nom) > 0.85 && metres(n.coordonnees, o.position) < 80)
  ) {
    pris.add(o.ref);
    ajouterNuit({ nom: o.nom, position: o.position, o, a: trouver(o.nom, o.position, NOCTURNE) });
  }

// Lieux cités récemment par un guide, absents des cartes comme de l'ancienne liste.
for (const c of CITATIONS) {
  const p = POSITIONS[c.adresse];
  if (citees.has(c) || !p || !commune(p, p.adresse)) continue;
  const groupe = citationsDe(c.nom, p, c.adresse);
  if (
    !groupe.some((g) => (g.date_article ?? "") >= "2024") ||
    nuit.some((n) => ressemblance(n.nom, c.nom) > 0.8 && metres(n.coordonnees, p) < 150)
  )
    continue;
  const o = trouver(c.nom, p, TOUS);
  if (o) {
    if (pris.has(o.ref)) continue;
    pris.add(o.ref);
  }
  ajouterNuit({
    nom: o?.nom ?? c.nom,
    position: o?.position ?? p,
    o,
    a: trouver(c.nom, p, NOCTURNE),
    adresse: p.adresse,
  });
}

// ── Le jour ────────────────────────────────────────────────────────────────

const jour = [];
const UNIVERS_OSM = [
  ["culture", "musee", (t) => t.tourism === "museum"],
  ["culture", "galerie", (t) => t.tourism === "gallery"],
  ["culture", "theatre", (t) => t.amenity === "theatre"],
  ["culture", "cinema", (t) => t.amenity === "cinema"],
  ["culture", "centre-culturel", (t) => t.amenity === "arts_centre"],
  ["culture", "bibliotheque", (t) => t.amenity === "library"],
  ["nature", "parc", (t) => /^(park|garden)$/.test(t.leisure ?? "")],
  ["nature", "vue", (t) => t.tourism === "viewpoint"],
  ["sport", "escalade", (t) => /climbing/.test(t.sport ?? "") && !!t.name],
  [
    "sport",
    "piscine",
    (t) => /swimming/.test(t.leisure ?? "") || (t.leisure === "sports_centre" && /swimming/.test(t.sport ?? "")),
  ],
  ["sport", "musculation-plein-air", (t) => t.leisure === "fitness_station"],
  ["sport", "basket", (t) => t.leisure === "pitch" && /basketball/.test(t.sport ?? "")],
  ["sport", "ping-pong", (t) => t.leisure === "pitch" && /table_tennis/.test(t.sport ?? "")],
  ["sport", "skatepark", (t) => /skateboard/.test(t.sport ?? "")],
  ["sport", "petanque", (t) => t.leisure === "pitch" && /boules|petanque/.test(t.sport ?? "")],
  ["sport", "salle-de-sport", (t) => /^(sports_centre|fitness_centre|sports_hall)$/.test(t.leisure ?? "")],
  ["loisirs", "escape-game", (t) => t.leisure === "escape_game"],
  ["loisirs", "bowling", (t) => t.leisure === "bowling_alley"],
  ["loisirs", "salle-de-jeux", (t) => /^(amusement_arcade|dance)$/.test(t.leisure ?? "")],
  ["manger", "marche", (t) => t.amenity === "marketplace"],
  [
    "manger",
    "bouchon",
    (t) => t.amenity === "restaurant" && /lyonnaise|bouchon/.test(`${t.cuisine} ${sansAccent(t.name)}`),
  ],
  ["manger", "glacier", (t) => t.amenity === "ice_cream"],
  ["manger", "chocolatier", (t) => t.shop === "chocolate"],
  ["manger", "boulangerie", (t) => t.shop === "bakery"],
  [
    "manger",
    "vegetarien",
    (t) =>
      /restaurant|cafe|fast_food/.test(t.amenity ?? "") &&
      /^(yes|only)$/.test(t["diet:vegetarian"] ?? t["diet:vegan"] ?? ""),
  ],
  ["etudier", "coworking", (t) => t.amenity === "coworking_space"],
  ["etudier", "cafe-wifi", (t) => t.amenity === "cafe" && oui(t.internet_access)],
  ["shopping", "friperie", (t) => t.shop === "second_hand"],
  ["shopping", "librairie", (t) => t.shop === "books"],
];
const SANS_NOM = {
  basket: "Terrain de basket",
  "ping-pong": "Table de ping-pong",
  petanque: "Terrain de pétanque",
  skatepark: "Skatepark",
  "musculation-plein-air": "Agrès en plein air",
};
const APIDAE_UNIVERS = (p) => {
  const n = sansAccent(p.nom),
    th = p.theme;
  if (/^traboule|traboule/.test(n)) return ["patrimoine", "traboule"];
  if (/mur peint|fresque|mur des/.test(n)) return ["patrimoine", "mur-peint"];
  if (th.includes("Culture & Musées")) return ["culture", "musee"];
  if (th.includes("Lieux de spectacles")) return ["culture", "salle"];
  if (th.includes("Patrimoine - Unesco"))
    return [
      "patrimoine",
      /eglise|basilique|cathedrale|chapelle|temple/.test(n)
        ? "lieu-de-culte"
        : /parc|jardin|berges/.test(n)
          ? "promenade"
          : "monument",
    ];
  if (th.includes("Restaurants & Gastronomie"))
    return ["manger", /bouchon/.test(`${n} ${sansAccent(p.descrcourtfr)}`) ? "bouchon" : "restaurant"];
  if (th.includes("Activités, Loisirs et Bien-être") && p.type !== "HOTELLERIE") return ["loisirs", "activite"];
  return null;
};

const vusO = new Set(pris);
function ajouterJour({ nom, position, o, a, univers, genre, extra = {} }) {
  const t = o?.t ?? {},
    p = a?.p ?? {};
  jour.push({
    id: o?.ref.replace("/", "-") ?? `apidae-${p.idsitra ?? slug(nom)}`,
    nom,
    slug: unique(slug(nom)),
    univers,
    genre,
    ...commun({ nom, position, o, a, adresse: extra.adresse, relue: extra.adresse }),
    description: premiere(p.descrcourtfr),
    gratuit: t.fee === "no" ? true : p.tarifmax === 0 ? true : null,
    tarif_min: p.tarifmin ? +p.tarifmin : null,
    tarif_max: p.tarifmax ? +p.tarifmax : null,
    cuisine: t.cuisine?.split(";").map((c) => c.trim()) ?? [],
    wikidata: t.wikidata ?? null,
    sources: [o && srcOsm(o), a && srcApidae(a)].filter(Boolean),
    date_maj: AUJOURDHUI,
  });
  return jour.at(-1);
}
const candidatsJour = TOUS.filter((o) => !vusO.has(o.ref));
for (const a of APIDAE) {
  const u = APIDAE_UNIVERS(a.p);
  if (!u || a.p.theme.every((t) => t === "Nocturne") || !arrondissement(a.position)) continue;
  if (jour.some((j) => cle(j.nom) === cle(a.nom) && metres(j.coordonnees, a.position) < 120)) continue;
  const o = trouver(
    a.nom,
    a.position,
    candidatsJour.filter((o) => !vusO.has(o.ref))
  );
  if (o) vusO.add(o.ref);
  ajouterJour({ nom: a.nom, position: o?.position ?? a.position, o, a, univers: u[0], genre: u[1] });
}
for (const o of OSM) {
  if (vusO.has(o.ref) || /^(no|private)$/.test(o.t.access ?? "") || !arrondissement(o.position)) continue;
  const u = UNIVERS_OSM.find(([, , test]) => test(o.t));
  if (!u) continue;
  const nom = o.nom || SANS_NOM[u[1]];
  if (!nom || (/^(chocolatier|boulangerie|librairie|friperie|glacier)$/.test(u[1]) && !o.t.opening_hours)) continue;
  if (jour.some((j) => cle(j.nom) === cle(nom) && metres(j.coordonnees, o.position) < 90)) continue;
  vusO.add(o.ref);
  ajouterJour({ nom, position: o.position, o, univers: u[0], genre: u[1] });
}

// Incontournables : rattachés à une fiche existante quand il y en a une.
let rattaches = 0;
const tempsForts = [];
/** Genre d'un incontournable absent des cartes : d'après son nom, sinon le plus courant de son univers. */
const genreVisite = (nom, univers) => {
  const n = nom.toLowerCase();
  for (const [motif, genre] of [
    [/^march[ée]|puces/, "marche"],
    [/chocolat|bouillet|pralus/, "chocolatier"],
    [/les lyonnais/, "bouchon"],
    [/mur des|fresque/, "mur-peint"],
    [/traboule|voraces|passage/, "traboule"],
    [/bar sur le toit|jardin des curiosités/, "vue"],
    [/quartier|place|berges/, "promenade"],
    [/vienne|pérouges|tourette|beaujolais/, "excursion"],
    [/parc|zoo/, "parc"],
  ])
    if (motif.test(n)) return genre;
  return {
    culture: "musee",
    patrimoine: "monument",
    manger: "restaurant",
    sport: "activite",
    loisirs: "activite",
    nature: "parc",
  }[univers];
};
for (const i of INCONTOURNABLES) {
  const position = i.lat && i.lng ? { lat: i.lat, lng: i.lng } : null;
  const visite = Object.fromEntries(
    [
      "priorite",
      "duree_min",
      "moments",
      "interieur",
      "reservation",
      "fermetures",
      "tarif_plein_eur",
      "tarif_etudiant_eur",
      "note_tarif",
      "transport",
      "saison",
      "sources",
    ].map((k) => [k, i[k] ?? null])
  );
  Object.assign(visite, {
    pourquoi: { fr: i.pourquoi_fr, en: i.pourquoi_en },
    conseil: { fr: i.conseil_fr ?? null, en: i.conseil_en ?? null },
  });
  const deja = trouver(
    i.nom,
    position,
    [...jour, ...nuit].map((j) => ({ nom: j.nom, position: j.coordonnees, fiche: j }))
  );
  if (deja && process.env.VERIFIER)
    console.log("  ", i.nom, "→", deja.fiche.nom, `(${Math.round(metres(position, deja.position))} m)`);
  if (deja) {
    deja.fiche.visite = visite;
    if (i.gratuit !== null) deja.fiche.gratuit ??= i.gratuit;
    deja.fiche.horaires_osm ??= i.horaires_osm ?? null;
    rattaches++;
    continue;
  }
  // Festivals et rendez-vous de l'année : ni adresse ni horaires, ils ont leur propre liste.
  if (!position || i.evenement) {
    tempsForts.push({ nom: i.nom, dates: i.dates_2027 ?? null, gratuit: i.gratuit ?? null, ...visite });
    continue;
  }
  const univers = { vue: "nature", marché: "manger", sortir: "loisirs" }[i.univers] ?? i.univers;
  const f = ajouterJour({
    nom: i.nom,
    position,
    univers,
    genre: genreVisite(i.nom, univers),
    extra: { adresse: i.adresse },
  });
  Object.assign(f, {
    visite,
    gratuit: i.gratuit ?? null,
    horaires_osm: i.horaires_osm ?? null,
    sources: (i.sources ?? []).map((url) => ({
      nom: new URL(url).hostname.replace(/^www\./, ""),
      url,
      date: i.verifie_le ?? null,
    })),
  });
}

// ── Une fiche par lieu ─────────────────────────────────────────────────────

const enLigne = new Set(anciens.map((l) => l.slug));
const { redirections, fusions, ...restes } = dedoublonner(nuit, jour, enLigne);
nuit.splice(0, Infinity, ...restes.nuit);
jour.splice(0, Infinity, ...restes.jour);
for (const [l, ref] of doubles) {
  const id = parRef.get(ref),
    slug = redirections[id] ?? nuit.find((n) => n.id === id)?.slug;
  if (slug && slug !== l.slug) Object.assign(redirections, { [l.slug]: slug, [l.id]: slug });
}

// ── Chiffres qui se contredisent : on retire celui qu'aucune source datée ne tranche ──────────────────────

for (const f of [...nuit, ...jour]) {
  const v = f.visite,
    effacer = () => {
      f.tarif_min = null;
      f.tarif_max = null;
    };
  if (f.tarif_min && f.tarif_max && f.tarif_min > f.tarif_max) effacer();
  if (f.gratuit && (f.tarif_min || f.tarif_max)) {
    effacer();
    f.gratuit = v?.tarif_plein_eur === 0 ? true : null;
  }
  const bornes = [f.tarif_min, f.tarif_max].filter(Boolean),
    plein = v?.tarif_plein_eur ?? null;
  if (plein === null || !bornes.length || (plein >= Math.min(...bornes) && plein <= Math.max(...bornes))) continue;
  // La fiche de visite a été relue sur le site du lieu, et sa note explique l'écart (saison, menu du midi…) : elle reste seule.
  const nombres = (v.note_tarif ?? "").match(/\d+(?:,\d+)?/g)?.map((n) => +n.replace(",", ".")) ?? [];
  if (![plein, ...bornes].some((n) => nombres.includes(n)))
    Object.assign(v, { tarif_plein_eur: null, tarif_etudiant_eur: null, note_tarif: null });
  // La note donne deux pleins tarifs selon l'exposition : aucun ne vaut seul.
  else if (nombres.includes(plein) && bornes.every((n) => nombres.includes(n))) v.tarif_plein_eur = null;
  effacer();
}

// Horaires datés de la source officielle (ONLYLYON), plus récents que ceux d'OpenStreetMap, non datés.
const HORAIRES_DATES = {
  "le-sucre-club": { osm: "Fr,Sa 23:00-05:00, Su 18:00-24:00", jusquau: "2027-04-05" },
};

for (const f of [...nuit, ...jour]) {
  const date = HORAIRES_DATES[f.slug];
  if (date) f.horaires_osm = date.jusquau >= AUJOURDHUI ? date.osm : null;
  f.ouvertures = plages(f.horaires_osm);
  for (const s of f.sources) delete s.barOsm;
}

// Positions dont l'adresse reste vague, à demander à la Base Adresse Nationale (geocoder.mjs), puis on relance.
ecrire(
  `${SRC}/a-situer.json`,
  [...nuit, ...jour.filter((j) => !/^(sport|nature)$/.test(j.univers))]
    .filter((l) => !precise(l.adresse))
    .map((l) => clePosition(l.coordonnees))
);
ecrire(`${RACINE}data/lieux.json`, nuit);
ecrire(`${RACINE}data/adresses.json`, jour);
ecrire(`${RACINE}data/redirections.json`, redirections);
ecrire(`${RACINE}data/temps-forts.json`, tempsForts);
ecrire(`${RACINE}data/pratique.json`, brut("pratique.json", []));
const par = (l, k) =>
  Object.fromEntries(
    Object.entries(Object.groupBy(l, k))
      .map(([a, b]) => [a, b.length])
      .sort((a, b) => b[1] - a[1])
  );
console.log(
  "SOIR",
  nuit.length,
  "| horaires",
  nuit.filter((l) => l.horaires_osm).length,
  "dont lisibles",
  nuit.filter((l) => l.ouvertures).length,
  "| cités par un guide",
  nuit.filter((l) => l.guides.length).length,
  "dont par deux au moins",
  nuit.filter((l) => l.guides.length > 1).length,
  "| nouveaux",
  nuit.filter((l) => l.id.startsWith("osm-")).length
);
console.log("DOUBLONS réunis", fusions.length, fusions.join(" ; "));
const seules = [...new Set(CITATIONS.filter((c) => !citees.has(c)).map((c) => c.nom))];
console.log("  cités mais non rattachés", seules.length, seules.slice(0, 60).join(", "));
console.log(
  "  genres",
  par(
    nuit.flatMap((l) => l.genres),
    (g) => g
  )
);
console.log(
  "JOUR",
  jour.length,
  "| horaires",
  jour.filter((l) => l.horaires_osm || l.horaires_texte).length,
  "| incontournables",
  jour.filter((l) => l.visite).length,
  `(rattachés ${rattaches})`
);
console.log(
  "  univers",
  par(jour, (j) => `${j.univers}/${j.genre}`)
);
console.log(
  "ÉCARTÉS",
  ecartes.length,
  par(ecartes, (e) => e.raison.replace(/\(.*/, "").replace(/:.*/, ""))
);
ecrire(`${SRC}/ecartes.json`, ecartes);
