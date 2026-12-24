// Demande au registre des entreprises (données publiques, sans clé) si chaque lieu existe encore.
// Usage : node scripts/guide/verifier-sirene.mjs <lieux.json> <sortie.json>
import { ressemblance, memeAdresse, lire, ecrire, pause } from "./commun.mjs";

const [entree, sortie] = process.argv.slice(2);
const lieux = lire(entree);
const resultat = {};
const API = "https://recherche-entreprises.api.gouv.fr/search";

async function chercher(q, cp, essai = 0) {
  const u = `${API}?${new URLSearchParams({ q, ...(cp ? { code_postal: cp } : { departement: "69" }), per_page: "10" })}`;
  const r = await fetch(u, { signal: AbortSignal.timeout(15000) });
  if (r.status === 429 && essai < 5) { await pause(2000 * (essai + 1)); return chercher(q, cp, essai + 1); }
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return (await r.json()).results ?? [];
}

let echecs = 0;
for (const l of lieux) {
  const cp = l.adresse?.match(/\b69\d{3}\b/)?.[0];
  await pause(220);
  try {
    const etabs = (await chercher(l.nom, cp)).flatMap((e) => (e.matching_etablissements ?? []).map((m) => ({
      siret: m.siret, ouvert: m.etat_administratif === "A", fermeture: m.date_fermeture, adresse: m.adresse, activite: m.activite_principale,
      nom: Math.max(ressemblance(l.nom, e.nom_complet), ...(m.liste_enseignes ?? []).map((x) => ressemblance(l.nom, x)), ressemblance(l.nom, m.nom_commercial ?? "")),
      meme: memeAdresse(l.adresse, m.adresse),
    }))).filter((m) => m.meme && m.nom > 0.6);
    const ouvert = etabs.find((m) => m.ouvert), ferme = etabs.find((m) => !m.ouvert);
    resultat[l.slug] = ouvert ? { etat: "ouvert", ...ouvert } : ferme ? { etat: "ferme", ...ferme } : { etat: "introuvable" };
  } catch (e) { echecs++; resultat[l.slug] = { etat: "erreur", raison: e.message }; }
}
ecrire(sortie, resultat);
const compte = {};
for (const r of Object.values(resultat)) compte[r.etat] = (compte[r.etat] ?? 0) + 1;
console.log(compte, "échecs", echecs);
