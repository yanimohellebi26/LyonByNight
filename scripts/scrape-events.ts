/**
 * Collects the agenda: data/events.json and data/etat-agenda.json.
 *
 *   npm run scrape-events             reads every source, twice a week in the workflow
 *   npm run scrape-events -- --essai  reads them and writes nothing
 *
 * What each source is and why it may be read: scripts/agenda/sources/.
 */
import { appendFileSync, readFileSync, renameSync, writeFileSync } from "fs";
import { creerClient } from "./agenda/client";
import { collecter, compteRendu, tropDePannes } from "./agenda/collecter";
import { lyonDateTime } from "./agenda/dates";
import type { LieuGuide } from "./agenda/lieux";
import { SOURCES } from "./agenda/sources";
import type { EtatAgenda, Evenement } from "./agenda/types";

const donnees = (nom: string) => new URL(`../data/${nom}`, import.meta.url);

function lire<T>(nom: string, defaut: T): T {
  try {
    return JSON.parse(readFileSync(donnees(nom), "utf-8")) as T;
  } catch (erreur) {
    // A missing file is a first run; an unreadable one is a problem to look at.
    if ((erreur as NodeJS.ErrnoException).code === "ENOENT") return defaut;
    throw erreur;
  }
}

/** Written beside, then put in place: an interrupted run leaves the old file whole. */
function ecrire(nom: string, contenu: unknown): void {
  const provisoire = donnees(`${nom}.tmp`);
  writeFileSync(provisoire, `${JSON.stringify(contenu, null, 1)}\n`);
  renameSync(provisoire, donnees(nom));
}

async function main() {
  const maintenant = new Date();
  const precedents = lire<Evenement[]>("events.json", []);
  const { evenements, etat } = await collecter({
    sources: SOURCES,
    client: creerClient(),
    precedents,
    etatPrecedent: lire<EtatAgenda | null>("etat-agenda.json", null),
    guide: [...lire<LieuGuide[]>("lieux.json", []), ...lire<LieuGuide[]>("adresses.json", [])],
    aujourdhui: lyonDateTime(maintenant).date,
    maintenant,
    fichesMax: Number(process.env.FICHES_MAX ?? 200),
  });

  const rapport = compteRendu(etat);
  console.log(rapport);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, rapport);

  if (process.argv.includes("--essai")) return;
  if (tropDePannes(etat, SOURCES)) {
    // The state is written all the same: it counts the failures in a row.
    ecrire("etat-agenda.json", { ...etat, total: precedents.length });
    throw new Error("Trop de sources en panne : l'agenda reste tel quel.");
  }
  ecrire("events.json", evenements);
  ecrire("etat-agenda.json", etat);
}

main().catch((erreur) => {
  console.error(erreur instanceof Error ? erreur.message : erreur);
  process.exit(1);
});
