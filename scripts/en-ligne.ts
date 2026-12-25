/**
 * Waits until the site serves the data that were just published, and fails if
 * it does not: a push that Vercel does not deploy (limit of the day reached,
 * build refused) changes nothing for the visitors, and nobody sees it.
 *
 *   node scripts/en-ligne.ts [minutes]
 *
 * No import but Node's own: the workflow runs it without installing anything.
 */
import { readFileSync } from "fs";
import { fileURLToPath } from "url";

const SITE = process.env.SITE ?? "https://lyon-inky.vercel.app";
const PAUSE_MS = 30_000;

export type Dates = Readonly<Record<"agenda" | "lieux", string>>;

/** What the site still shows older than what was published; empty once it is up to date. */
export const enRetard = (publie: Dates, enLigne: Partial<Dates> | null): string[] =>
  (Object.keys(publie) as (keyof Dates)[]).filter((k) => !enLigne?.[k] || enLigne[k] < publie[k]);

interface Options {
  readonly essais: number;
  readonly attendre?: () => Promise<unknown>;
  readonly appeler?: typeof fetch;
}

/** Null when the site is up to date, else what is late. */
export async function verifier(publie: Dates, { essais, attendre = () => new Promise((r) => setTimeout(r, PAUSE_MS)), appeler = fetch }: Options): Promise<string | null> {
  let dernier = "";
  for (let i = 0; i < essais; i++) {
    if (i > 0) await attendre();
    try {
      const reponse = await appeler(`${SITE}/api/donnees`, { cache: "no-store", signal: AbortSignal.timeout(15_000) });
      const enLigne = reponse.ok ? ((await reponse.json()) as Partial<Dates>) : null;
      const retard = enRetard(publie, enLigne);
      if (!retard.length) return null;
      dernier = enLigne ? retard.map((k) => `${k} du ${enLigne[k as keyof Dates] ?? "?"} au lieu du ${publie[k as keyof Dates]}`).join(", ") : `réponse ${reponse.status}`;
    } catch (erreur) {
      dernier = erreur instanceof Error ? erreur.message : String(erreur);
    }
  }
  return dernier;
}

async function main() {
  const lu = (nom: string) => (JSON.parse(readFileSync(new URL(`../data/${nom}`, import.meta.url), "utf-8")) as { genere_le: string }).genere_le;
  const minutes = Number(process.argv[2] ?? 20);
  const retard = await verifier({ agenda: lu("etat-agenda.json"), lieux: lu("etat-lieux.json") }, { essais: 1 + (minutes * 60_000) / PAUSE_MS });
  if (!retard) return console.log("Le site sert les données publiées.");
  console.log(`::error::Le site ne sert pas les données publiées : ${retard}. Regarder l'état du déploiement sur Vercel.`);
  process.exit(1);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) void main();
