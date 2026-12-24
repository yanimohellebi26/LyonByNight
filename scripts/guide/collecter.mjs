// Télécharge les sources ouvertes du guide dans data/sources/ (non versionné).
// À lancer à la main, une fois par mois au plus : l'instance publique d'Overpass n'est pas faite pour des appels automatiques.
import { mkdirSync, writeFileSync } from "node:fs";
import { RACINE, pause } from "./commun.mjs";

const SRC = `${RACINE}data/sources/`;
mkdirSync(SRC, { recursive: true });
const ENTETES = { "User-Agent": "lyon-city-guide/1.0 (monthly manual refresh)" };
const WFS = (espace, couche) => `https://data.grandlyon.com/geoserver/${espace}/ows?${new URLSearchParams({ SERVICE: "WFS", VERSION: "2.0.0", request: "GetFeature", outputFormat: "application/json", SRSNAME: "EPSG:4326", typename: `${espace}:${couche}` })}`;

const ZONE = 'area["ref:INSEE"~"^(69123|69266)$"]["boundary"="administrative"]->.l;'; // Lyon et Villeurbanne
const REQUETES = {
  "osm1.json": `nwr["amenity"~"^(bar|pub|nightclub|biergarten|restaurant|cafe|fast_food|ice_cream|music_venue|theatre|arts_centre|casino|events_venue|community_centre|hookah_lounge|karaoke_box)$"]["name"](area.l);
nwr["disused:amenity"](area.l);nwr["tourism"="hotel"]["name"](area.l);nwr["leisure"~"^(dance|bowling_alley|amusement_arcade|escape_game)$"]["name"](area.l);`,
  "osm2.json": `nwr["tourism"~"^(museum|gallery|viewpoint|attraction|theme_park)$"]["name"](area.l);nwr["amenity"~"^(cinema|marketplace|library|coworking_space|university)$"]["name"](area.l);
nwr["leisure"~"^(park|garden|sports_centre|fitness_centre|sports_hall|stadium|swimming_pool|swimming_area)$"]["name"](area.l);nwr["historic"]["name"]["wikidata"](area.l);nwr["club"]["name"](area.l);`,
  "osm3.json": `nwr["leisure"~"^(pitch|track|fitness_station)$"](area.l);nwr["sport"~"climbing|table_tennis|skateboard|basketball|petanque|boules"](area.l);
nwr["shop"~"^(bakery|cheese|chocolate|books|games|second_hand|wine|beverages|alcohol)$"]["name"](area.l);`,
};

async function telecharger(nom, url, options = {}, essai = 1) {
  if (process.argv.length > 2 && !process.argv.includes(nom)) return; // ex. node collecter.mjs osm2.json
  const r = await fetch(url, { headers: ENTETES, signal: AbortSignal.timeout(90000), ...options });
  const texte = await r.text();
  if (!r.ok || !texte.startsWith("{")) {
    if (essai < 4 && r.status >= 429) { await pause(15000 * essai); return telecharger(nom, url, options, essai + 1); }
    throw new Error(`${nom} : HTTP ${r.status} ${texte.slice(0, 120)}`);
  }
  writeFileSync(SRC + nom, texte);
  console.log(nom, Math.round(texte.length / 1024), "Ko");
}

// Office du tourisme (Licence Ouverte 2.0) et contours des arrondissements (Métropole de Lyon).
await telecharger("lieux.json", WFS("onlylyon-tourisme-et-congres", "apd_apidae.apdlieutourisme_latest"));
await telecharger("arrondissements.json", WFS("metropole-de-lyon", "adr_voie_lieu.adrarrond"));
// OpenStreetMap (ODbL), une requête à la fois.
for (const [nom, corps] of Object.entries(REQUETES)) {
  await telecharger(nom, "https://overpass-api.de/api/interpreter", { method: "POST", body: new URLSearchParams({ data: `[out:json][timeout:80];${ZONE}(${corps});out center tags;` }) });
  await pause(8000);
}
