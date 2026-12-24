// Position des adresses citées par les guides et de celles de la première liste, par la Base Adresse Nationale (service public, sans clé).
// Dans l'autre sens, adresse la plus proche des positions sans adresse précise.
// Usage : node scripts/guide/geocoder.mjs   (lit citations.json et a-situer.json, écrit positions.json et inverse.json dans data/sources/)
import { existsSync } from "node:fs";
import { RACINE, lire, ecrire, pause } from "./commun.mjs";

const SRC = `${RACINE}data/sources/`;
const adresses = [...new Set([...lire(`${SRC}citations.json`), ...lire(`${RACINE}data/premiere-liste.json`)].map((c) => c.adresse).filter((a) => /\d+.*[a-z]{4}/i.test(a ?? "")))];
const positions = existsSync(`${SRC}positions.json`) ? lire(`${SRC}positions.json`) : {};
for (const a of adresses.filter((x) => !(x in positions))) {
  const q = /lyon|villeurbanne/i.test(a) ? a : `${a}, Lyon`;
  const r = await fetch(`https://data.geopf.fr/geocodage/search?${new URLSearchParams({ q, limit: "1", lat: "45.76", lon: "4.84" })}`, { signal: AbortSignal.timeout(15000) });
  const f = (await r.json()).features?.[0], p = f?.properties;
  // Au numéro près seulement : une rue entière ne situe pas un bar.
  if (p?.type === "housenumber" && p.score > 0.6 && /^69/.test(p.citycode)) {
    positions[a] = { lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0], adresse: `${p.name}, ${p.postcode} ${p.city}` };
  }
  await pause(60);
}
ecrire(`${SRC}positions.json`, positions);
console.log(`${Object.keys(positions).length} adresses situées sur ${adresses.length}`);

const inverse = existsSync(`${SRC}inverse.json`) ? lire(`${SRC}inverse.json`) : {};
const aSituer = existsSync(`${SRC}a-situer.json`) ? [...new Set(lire(`${SRC}a-situer.json`))].filter((p) => !(p in inverse)) : [];
for (let i = 0; i < aSituer.length; i += 10) {
  await Promise.all(aSituer.slice(i, i + 10).map(async (cle) => {
    const [lat, lon] = cle.split(",");
    const r = await fetch(`https://data.geopf.fr/geocodage/reverse?${new URLSearchParams({ lat, lon, limit: "1", type: "housenumber" })}`, { signal: AbortSignal.timeout(15000) });
    const p = r.ok ? (await r.json()).features?.[0]?.properties : null;
    if (r.ok) inverse[cle] = p && p.distance < 40 ? `${p.name}, ${p.postcode} ${p.city}` : null;
  }));
  // Écrit au fur et à mesure : une interruption ne fait rien perdre.
  ecrire(`${SRC}inverse.json`, inverse);
  await pause(200); // bien en dessous de la limite du service (50 requêtes par seconde)
}
console.log(`${Object.values(inverse).filter(Boolean).length} positions rapprochées d'une adresse`);
