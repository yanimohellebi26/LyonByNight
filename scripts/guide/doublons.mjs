// Fiches en double : le même lieu vu par deux sources, ou une fois le soir et une fois le jour.
// Une règle générale, puis les cas que seule une relecture tranche. L'identifiant vient de la source, il ne change pas.
import { cle, memeAdresse, metres } from "./commun.mjs";

/** Même lieu sous des noms ou des positions trop différents pour la règle. */
export const MEME_LIEU = [
  ["l3-56", "osm-way-372660775"], // Péniche Loupika
  ["l1-lamaisonm", "osm-la-maison-mere-mm"], // La Maison Mère (MM), ex-Maison M
  ["l4-113", "osm-node-2092753900"], // Les Berthom Lyon Opéra
  ["l3-22", "apidae-maison-no-bar-sur-le-toit"], // Maison Nô
  ["l1-bigeasy", "osm-node-8098270240"], // Big Easy
  ["l4-392", "osm-barabaar-brotteaux"], // Barabaar Brotteaux
  ["osm-node-4121087424", "apidae-SITRA2_ACT_6305032"], // Repère(s)
  ["l4-15", "osm-les-assembleurs-prefecture", "apidae-SITRA2_RES_6871280"], // Les Assembleurs, rue Mazenod
  ["osm-node-2322632624", "osm-les-assembleurs-garibaldi", "apidae-SITRA2_RES_6871323"], // Les Assembleurs, cours Gambetta
  ["l4-149", "osm-le-melhor"], // Le Melhor
  ["apidae-sitraRES574773", "apidae-les-lyonnais"], // Les Lyonnais
  ["apidae-sitraRES568009", "node-5081909122"], // Pimprenelle
  ["node-2356827767", "apidae-SITRA2_COS_7155222"], // Joséphine
  ["node-10612932717", "apidae-sitraLOI319151"], // Acte 2
  ["apidae-SITRA2_LOI_6358447", "way-1044263474"], // L'Île Ô
  ["apidae-sitraPCU386370", "apidae-place-des-terreaux-et-fontaine-bartholdi"], // Place des Terreaux
  ["way-22664120", "apidae-sitraPCU117182"], // Parc de la Cerisaie
  ["way-23486517", "apidae-sitraPCU117232"], // Jardin des Chartreux
  ["apidae-sitraPCU838537", "apidae-sitraLOI838534", "way-62336964"], // Auditorium
  ["way-62277297", "apidae-sitraLOI116526"], // Guignol du parc de la Tête d'Or
  ["node-7048681402", "apidae-SITRA2_LOI_6477452"], // Virtual Room
  ["apidae-sitraPCU117164", "node-11263316995"], // Musée des géomètres
  ["way-700244364", "node-1425528572", "apidae-musees-gadagne-histoire-de-lyon-et-marionnettes"], // Gadagne
  ["apidae-sitraPCU117122", "node-3375289052"], // Petit musée de Guignol et sa boutique
  ["apidae-sitraPCU117126", "way-188157107"], // Musée des Tissus
  ["node-26131828", "way-700244374"], // CHRD
  ["node-1328078672", "way-62338306"], // Gymnase Francisque Anselme
  ["node-2911180061", "apidae-marche-saint-antoine-celestins"], // Marché Saint-Antoine
  ["way-439086537", "way-1408122722"], // Lou Tennis
  ["way-40551161", "apidae-jardin-des-curiosites-jardin-de-montreal"], // Jardin des Curiosités
  ["way-129829552", "way-380420801"], // Bibliothèque Annie-Schwartz
  ["apidae-sitraPCU903080", "apidae-cour-des-voraces"], // Cour des Voraces
  ["apidae-sitraPCU117102", "way-62277312"], // macLYON
  ["apidae-sitraPCU250460", "way-88643315"], // Jardin archéologique
  ["node-6423184985", "apidae-sitraRES574843"], // Le Comptoir, Cour des Loges
  ["node-13925953438", "apidae-SITRA2_RES_7849198"], // Hanuri
  ["node-6710239891", "apidae-SITRA2_RES_6139143"], // Breizh Café, place d'Albon
  ["node-7256147086", "apidae-pralus-saint-jean"], // Pralus Saint-Jean
  ["apidae-SITRA2_LOI_708075", "way-1166229284"], // L'Amphithéâtre 3000
  ["way-439376756", "apidae-sitraPCU747129"], // Halle Tony Garnier
  ["apidae-sitraPCU117178", "way-4077207"], // Parc de la Tête d'Or
  ["apidae-SITRA2_PCU_519996", "apidae-berges-du-rhone"], // Berges du Rhône
  ["apidae-SITRA2_ACT_7537446", "node-12193144369"], // Science Expériences
  ["l1-hotclubdelyon", "osm-node-4426476928"], // Hot Club de Lyon
  ["l4-582", "apidae-SITRA2_LOI_607025"], // Improvidence
  ["l4-590", "apidae-sitraLOI761853"], // La Maison de Guignol
  ["l4-589", "apidae-SITRA2_LOI_776730"], // Espace Gerson
  ["osm-heat", "apidae-SITRA2_RES_5616231"], // HEAT
  ["node-6126712437", "apidae-l-antiquaille-eccly"], // L'Antiquaille
  ["apidae-sitraPCU743047", "apidae-lugdunum-musee"], // Lugdunum, le musée (les théâtres ont leur fiche)
  ["node-3139833299", "apidae-SITRA2_LOI_586455"], // Megazone Lyon 6
  ["node-14011479693", "node-1722048772"], // UGC Confluence
  ["apidae-sitraLOI116224", "node-4428037589", "way-1072616291"], // UGC Part-Dieu
  ["way-444795112", "apidae-sitraPCU117226"], // Jardin botanique
  ["apidae-parc-blandan", "way-293179334"], // Parc Blandan
  ["apidae-la-longue-traboule-54-rue-saint-jean-27-rue-du-b-uf", "relation-7850835"], // La Longue Traboule
  ["l2-flanruinpub", "osm-le-flan"], // Le Flan'
  ["apidae-sitraPCU117118", "apidae-sitraPCU892970"], // Le Musée Lumière est dans la villa
  ["node-6921025446", "osm-node-6920874554"], // Zucca, l'ancien Barum
  ["apidae-SITRA2_COS_6378534", "node-8136996119"], // Le Moulin Valmy
  ["apidae-sitraPCU117348", "apidae-SITRA2_ACT_7125945"], // Saint-Bruno, l'église et sa visite
  ["apidae-sitraPCU535994", "way-291674801"], // Le jardin du palais Saint-Pierre est celui du musée
];

/** Deux lieux voisins que la règle confondrait. */
const DISTINCTS = [
  ["l4-529", "way-62278804"], // la brasserie et la salle de la Bourse du Travail
  ["l4-98", "apidae-sitraRES574823"], // le bar et le restaurant du Celest : horaires et prix différents
];

const nomSerre = (f) => cle(f.nom).replace(/ /g, "");
const dans = (listes, a, b) => listes.some((l) => l.includes(a.id) && l.includes(b.id));

/** Même nom, et même adresse ou, d'une fiche du soir à une fiche du jour, le même pâté de maisons. */
export function memeLieu(a, b) {
  if (dans(MEME_LIEU, a, b)) return true;
  if (nomSerre(a) !== nomSerre(b) || dans(DISTINCTS, a, b)) return false;
  const d = metres(a.coordonnees, b.coordonnees);
  if (d < 1000 && memeAdresse(a.adresse, b.adresse)) return true;
  // Un parc en deux morceaux sur la carte reste un parc.
  return (
    d < 150 &&
    (Boolean(a.type) !== Boolean(b.type) || (a.genre === "parc" && b.genre === "parc" && !a.adresse && !b.adresse))
  );
}

const vide = (v) => v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0);
const richesse = (f) =>
  Object.values(f).filter((v) => !vide(v)).length +
  3 * f.sources.length +
  3 * (f.guides?.length ?? 0) +
  (f.visite ? 10 : 0);
const parUrl = (listes) => [
  ...new Map(
    listes
      .flat()
      .filter(Boolean)
      .map((s) => [`${s.nom} ${s.url}`, s])
  ).values(),
];
const genres = (f) => f.genres ?? [f.genre];

/** Une fiche du soir n'en est une que si une source dit ce qu'on y fait le soir. */
const vraimentLeSoir = (f) => f.type && (f.genres.length > 0 || f.sources.some((s) => s.barOsm));

function fusionner(groupe, enLigne) {
  const ordre = [...groupe].sort(
    (a, b) =>
      Boolean(vraimentLeSoir(b)) - Boolean(vraimentLeSoir(a)) ||
      Boolean(a.type) - Boolean(b.type) ||
      (a.genre === "activite") - (b.genre === "activite") ||
      richesse(b) - richesse(a)
  );
  // Sans bar avéré, la fiche du jour l'emporte (un café-théâtre n'est pas un bar) ; sinon la plus complète.
  const garde = vraimentLeSoir(ordre[0]) ? ordre[0] : (ordre.find((f) => !f.type) ?? ordre[0]);
  const autres = ordre.filter((f) => f !== garde);
  // Horaires : ceux qu'on sait lire, et tels que la même source les donne.
  const horaires = [garde, ...autres].find((f) => f.horaires_osm) ?? [garde, ...autres].find((f) => f.horaires_texte);
  for (const f of autres) {
    for (const [k, v] of Object.entries(f)) {
      if (["id", "slug", "type", "genre", "univers", "quartier", "horaires_osm", "horaires_texte", "prix"].includes(k))
        continue;
      if (vide(garde[k]) && !vide(v)) garde[k] = v;
    }
    if (f.prix && !(garde.prix?.pinte || garde.prix?.cocktail)) garde.prix = f.prix;
  }
  garde.horaires_osm = horaires?.horaires_osm ?? null;
  garde.horaires_texte = horaires?.horaires_texte ?? null;
  const tous = [...new Set([garde, ...autres].flatMap(genres))].filter((g, _, l) => g !== "activite" || l.length === 1);
  if (garde.type || tous.length > 1) garde.genres = tous;
  if (garde.type && garde.genres.includes("club")) garde.type = "club";
  garde.guides = parUrl([garde, ...autres].map((f) => f.guides ?? []));
  garde.sources = parUrl([garde, ...autres].map((f) => f.sources));
  const slugs = [garde, ...autres].map((f) => f.slug);
  garde.slug = slugs.find((s) => enLigne.has(s)) ?? slugs.find((s) => !/-\d$/.test(s)) ?? slugs[0];
  return { garde, autres, slugs };
}

/** Réduit chaque groupe à une fiche ; rend aussi { ancien identifiant ou slug → slug gardé }. */
export function dedoublonner(nuit, jour, enLigne) {
  const fiches = [...nuit, ...jour],
    groupes = new Map(fiches.map((f) => [f, [f]]));
  for (let i = 0; i < fiches.length; i++)
    for (let j = i + 1; j < fiches.length; j++) {
      const a = groupes.get(fiches[i]),
        b = groupes.get(fiches[j]);
      if (a === b || !memeLieu(fiches[i], fiches[j])) continue;
      a.push(...b);
      for (const f of b) groupes.set(f, a);
    }
  const perdues = new Set(),
    redirections = {},
    fusions = [];
  for (const groupe of new Set(groupes.values())) {
    if (groupe.length === 1) continue;
    const { garde, autres, slugs } = fusionner(groupe, enLigne);
    for (const f of autres) {
      perdues.add(f);
      redirections[f.id] = garde.slug;
    }
    for (const s of slugs) if (s !== garde.slug) redirections[s] = garde.slug;
    fusions.push(`${garde.slug} ← ${slugs.filter((s) => s !== garde.slug).join(", ")}`);
  }
  const reste = (l) => l.filter((f) => !perdues.has(f));
  return { nuit: reste(nuit), jour: reste(jour), redirections, fusions };
}
