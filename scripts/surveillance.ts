/**
 * Opens, updates or closes one GitHub issue from the state files of the two
 * collectors: a source that failed twice in a row needs a person.
 *
 *   npm run surveillance            uses `gh` and the token of the workflow
 *   npm run surveillance -- --essai prints what it would do
 */
import { execFileSync } from "child_process";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import type { EtatSource } from "../app/src/types/agenda";

export const TITRE = "Collecte automatique : sources en panne";
const SEUIL = 2;

export interface Etat {
  readonly fichier: string;
  readonly sources: readonly EtatSource[];
}

export interface Issue {
  readonly number: number;
  readonly title: string;
  readonly body: string;
}

export type Action =
  | { readonly faire: "rien" }
  | { readonly faire: "ouvrir"; readonly corps: string }
  | { readonly faire: "mettre à jour"; readonly numero: number; readonly corps: string; readonly commentaire: string | null }
  | { readonly faire: "fermer"; readonly numero: number; readonly commentaire: string };

/** The message of a failing site is not ours: it must not mention anyone nor break the table. */
const sur = (texte: string) => texte.replace(/[`|@<>\r\n]/g, " ").replace(/\s+/g, " ").trim().slice(0, 160);
const marque = (cles: readonly string[]) => `<!-- pannes: ${cles.join(" ")} -->`;

export function decider(etats: readonly Etat[], issue: Issue | null, execution: string | null): Action {
  const pannes = etats.flatMap(({ fichier, sources }) =>
    sources.filter((s) => (s.pannes_de_suite ?? 0) >= SEUIL).map((s) => ({ ...s, cle: `${fichier}/${s.id}`, fichier }))
  );
  if (!pannes.length) return issue ? { faire: "fermer", numero: issue.number, commentaire: "Toutes les sources répondent de nouveau." } : { faire: "rien" };

  const cles = pannes.map((p) => p.cle).sort();
  const corps = [
    `Ces sources ont échoué au moins ${SEUIL} fois de suite. Leurs dernières données sont gardées telles quelles, rien n'a été retiré du site.`,
    "",
    "| Source | Collecte | Échecs de suite | Dernier succès | Erreur |",
    "|---|---|---:|---|---|",
    ...pannes.map((p) => `| [${sur(p.nom)}](${p.page}) | ${p.fichier} | ${p.pannes_de_suite} | ${p.lu_le ?? "jamais"} | \`${sur(p.erreur ?? "")}\` |`),
    "",
    ...(execution ? [`Dernière exécution : ${execution}`, ""] : []),
    "Cette issue se met à jour et se ferme toute seule.",
    marque(cles),
  ].join("\n");
  if (!issue) return { faire: "ouvrir", corps };
  // Nobody wants a message twice a week for the same failure.
  const meme = issue.body.includes(marque(cles));
  return { faire: "mettre à jour", numero: issue.number, corps, commentaire: meme ? null : `Sources en panne : ${pannes.map((p) => sur(p.nom)).join(", ")}.` };
}

function main() {
  const lire = (fichier: string, nom: string): Etat[] => {
    try {
      const { sources } = JSON.parse(readFileSync(new URL(`../data/${nom}`, import.meta.url), "utf-8")) as { sources: EtatSource[] };
      return [{ fichier, sources }];
    } catch (erreur) {
      if ((erreur as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw erreur;
    }
  };
  const etats = [...lire("agenda", "etat-agenda.json"), ...lire("lieux", "etat-lieux.json")];
  const { GITHUB_SERVER_URL, GITHUB_REPOSITORY, GITHUB_RUN_ID } = process.env;
  const execution = GITHUB_RUN_ID ? `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}` : null;
  if (process.argv.includes("--essai")) return console.log(decider(etats, null, execution));

  const gh = (...args: string[]) => execFileSync("gh", args, { encoding: "utf-8" });
  const ouvertes = JSON.parse(gh("issue", "list", "--state", "open", "--author", "app/github-actions", "--limit", "50", "--json", "number,title,body")) as Issue[];
  const action = decider(etats, ouvertes.find((i) => i.title === TITRE) ?? null, execution);
  console.log(action.faire);
  if (action.faire === "ouvrir") gh("issue", "create", "--title", TITRE, "--body", action.corps);
  if (action.faire === "mettre à jour") {
    gh("issue", "edit", `${action.numero}`, "--body", action.corps);
    if (action.commentaire) gh("issue", "comment", `${action.numero}`, "--body", action.commentaire);
  }
  if (action.faire === "fermer") gh("issue", "close", `${action.numero}`, "--comment", action.commentaire);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
