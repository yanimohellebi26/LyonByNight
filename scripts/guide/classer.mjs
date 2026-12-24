// Règles communes à la reconstruction (construire.mjs) et à la mise à jour automatique (scripts/lieux/) :
// lire les champs d'une source, situer un lieu, le ranger dans un univers et un genre.
import { sansAccent } from "./commun.mjs";

export const contact = (p, champ) => (p.contact ?? []).map((c) => c[champ]).find(Boolean) ?? null;
export const propre = (s) => s?.replace(/\s+/g, " ").trim() || null;
export const lien = (u) => (!u ? null : /^https?:\/\//.test(u) ? u : `https://${u}`);
/** « @bar », « bar » ou une adresse complète → la page Instagram ; null pour une publication, un lieu ou un autre site. */
export const instagram = (v) => {
  const nom = v?.match(/instagram\.com\/([\w.]+)/i)?.[1] ?? v?.trim().match(/^@?([\w.]{2,30})$/)?.[1];
  return nom && !/^(p|reel|reels|explore|stories)$/i.test(nom) ? `https://www.instagram.com/${nom}/` : null;
};
export const oui = (v) =>
  v === undefined ? null : /^(yes|designated|only|wlan|free|limited)$/.test(v) ? true : v === "no" ? false : null;
export const premiere = (texte, max = 220) => {
  const t = propre(texte);
  if (!t || t.length <= max) return t;
  const coupe = t.slice(0, max),
    fin = Math.max(coupe.lastIndexOf(". "), coupe.lastIndexOf("! "), coupe.lastIndexOf("? "));
  return fin > 60 ? coupe.slice(0, fin + 1) : `${coupe.slice(0, coupe.lastIndexOf(" "))}…`;
};
export const ARR = {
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
export function dedans([x, y], anneau) {
  let ok = false;
  for (let i = 0, j = anneau.length - 1; i < anneau.length; j = i++) {
    const [xi, yi] = anneau[i],
      [xj, yj] = anneau[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ok = !ok;
  }
  return ok;
}
/** Arrondissement d'après la position (contours de la Métropole), pas d'après l'adresse saisie. */
export function arrondissementDe(polygones, { lat, lng }) {
  for (const { geometry: g, properties: p } of polygones) {
    const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
    if (polys.some((r) => dedans([lng, lat], r[0]))) return ARR[p.insee] ?? null;
  }
  return null;
}
export const adresseOsm = (t) => {
  const v = (k) => t[`addr:${k}`] ?? t[`contact:${k}`];
  if (!v("street")) return null;
  return [
    `${v("housenumber") ?? ""} ${v("street")}`.trim(),
    [v("postcode"), v("postcode") === "69100" ? "Villeurbanne" : (v("city") ?? "Lyon")].filter(Boolean).join(" "),
  ].join(", ");
};
export const adresseApidae = (p) => {
  const a = p.address ?? {};
  return a.streetAddress
    ? `${propre(a.streetAddress)}, ${a.postalCode} ${a.addressLocality?.replace(/ \d+(er|e|ème)?$/, "")}`
    : null;
};
export const maps = (nom, adresse) =>
  `https://www.google.com/maps/search/?${new URLSearchParams({ api: "1", query: `${nom} ${adresse ?? "Lyon"}` })}`;
export const BAR = /^(bar|pub|nightclub|biergarten|music_venue|hookah_lounge|karaoke_box)$/;
export const GENRES = [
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
export function genresNuit(o, citations, ancien) {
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
export const UNIVERS_OSM = [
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
export const SANS_NOM = {
  basket: "Terrain de basket",
  "ping-pong": "Table de ping-pong",
  petanque: "Terrain de pétanque",
  skatepark: "Skatepark",
  "musculation-plein-air": "Agrès en plein air",
};
export const APIDAE_UNIVERS = (p) => {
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
