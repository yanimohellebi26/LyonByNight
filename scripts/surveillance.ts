/**
 * Opens, updates or closes two GitHub issues, never more than one of each:
 *   - the sources that failed twice in a row, and data that did not go online;
 *   - the records a person should read again (data/suivi/a-relire.json) and the
 *     information kept by hand whose time has come (data/suivi/echeances.json).
 *
 *   npm run surveillance            uses `gh` and the token of the workflow
 *   npm run surveillance -- --essai prints what it would do
 */
import { execFileSync } from "child_process";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import type { EtatSource } from "../app/src/types/agenda";
import type { ARelire, GenreRelecture } from "./lieux/types";

export const TITRE = "Collecte automatique : sources en panne";
export const RELECTURE = "Guide : fiches à relire";
const SEUIL = 2;
const SITE = "https://lyon-inky.vercel.app/fr/lieu";

/** The step of the workflow after which nothing went online. */
const ARRETS: Readonly<Record<string, string>> = {
  collecter: "La collecte, les tests ou la construction du site ont échoué : aucune donnée n'a été publiée.",
  publier: "Les données n'ont pas pu être poussées sur master : elles ne sont pas en ligne.",
  verifier: "Les données sont sur master, mais le site ne les sert pas vingt minutes plus tard. Le plus souvent, la limite de déploiements du jour est atteinte sur Vercel : relancer le déploiement le lendemain.",
};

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
const sur = (texte: string, max = 160) => texte.replace(/[`|@<>\r\n]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
/** An address inside a Markdown link. */
const adresse = (url: string) => url.replace(/[()<>\s]/g, (c) => `%${c.charCodeAt(0).toString(16)}`);
const marque = (cles: readonly string[]) => `<!-- pannes: ${cles.join(" ")} -->`;

const piedDePage = (execution: string | null) => [...(execution ? [`Dernière exécution : ${execution}`, ""] : []), "Cette issue se met à jour et se ferme toute seule."];

export function decider(etats: readonly Etat[], issue: Issue | null, execution: string | null, arret = ""): Action {
  const pannes = etats.flatMap(({ fichier, sources }) =>
    sources.filter((s) => (s.pannes_de_suite ?? 0) >= SEUIL).map((s) => ({ ...s, cle: `${fichier}/${s.id}`, fichier }))
  );
  const alerte = ARRETS[arret];
  if (!pannes.length && !alerte) return issue ? { faire: "fermer", numero: issue.number, commentaire: "Toutes les sources répondent de nouveau." } : { faire: "rien" };

  const cles = [...pannes.map((p) => p.cle), ...(alerte ? [`arret/${arret}`] : [])].sort();
  const tableau = [
    `Ces sources ont échoué au moins ${SEUIL} fois de suite. Leurs dernières données sont gardées telles quelles, rien n'a été retiré du site.`,
    "",
    "| Source | Collecte | Échecs de suite | Dernier succès | Erreur |",
    "|---|---|---:|---|---|",
    ...pannes.map((p) => `| [${sur(p.nom)}](${p.page}) | ${p.fichier} | ${p.pannes_de_suite} | ${p.lu_le ?? "jamais"} | \`${sur(p.erreur ?? "")}\` |`),
    "",
  ];
  const corps = [...(alerte ? [`**${alerte}**`, ""] : []), ...(pannes.length ? tableau : []), ...piedDePage(execution), marque(cles)].join("\n");
  if (!issue) return { faire: "ouvrir", corps };
  // Nobody wants a message twice a week for the same failure.
  const meme = issue.body.includes(marque(cles));
  return { faire: "mettre à jour", numero: issue.number, corps, commentaire: meme ? null : [alerte, pannes.length && `Sources en panne : ${pannes.map((p) => sur(p.nom)).join(", ")}.`].filter(Boolean).join(" ") };
}

// ── What a person should read again ────────────────────────────────────────

/** Information kept by hand (data/suivi/echeances.json): due on given days of each year, or once. */
export interface Echeance {
  readonly nom: string;
  readonly source: string | null;
  /** File of data/ whose records say when they were checked, and which of them; all when left out. */
  readonly fichier?: string;
  readonly ids?: readonly string[];
  /** MM-DD: what was checked before the last of these days has to be checked again. */
  readonly chaque_annee?: readonly string[];
  /** YYYY-MM-DD: due from that day, until a person changes the date here. */
  readonly le?: string;
}
export interface Verifiee {
  readonly id?: string;
  readonly verifie_le?: string;
  readonly releve_le?: string;
}

/** What is due, with the day it became so. */
export function echues(echeances: readonly Echeance[], fiches: (fichier: string) => readonly Verifiee[], aujourdhui: string): { cle: string; nom: string; source: string | null; depuis: string }[] {
  const an = Number(aujourdhui.slice(0, 4));
  return echeances.flatMap(({ nom, source, fichier, ids, chaque_annee, le }) => {
    const cle = `echeance:${nom.replace(/\W+/g, "-")}`;
    if (le) return le <= aujourdhui ? [{ cle, nom, source, depuis: le }] : [];
    const depuis = (chaque_annee ?? []).flatMap((jour) => [`${an - 1}-${jour}`, `${an}-${jour}`]).filter((d) => d <= aujourdhui).sort().at(-1);
    const suivies = fiches(fichier!).filter((f) => !ids || ids.includes(f.id ?? ""));
    const vieilles = suivies.filter((f) => (f.verifie_le ?? f.releve_le ?? "") < depuis!).length;
    return vieilles ? [{ cle, nom: suivies.length > 1 ? `${nom} (${vieilles} sur ${suivies.length})` : nom, source, depuis: depuis! }] : [];
  });
}

const PARTIES: readonly (readonly [GenreRelecture, string, string])[] = [
  ["horaires", "Horaires que le site du lieu contredit", "La fiche dit « horaires à confirmer ». Si le site a raison, corriger la fiche. S'il a été mal lu, copier son horaire dans `horaires`."],
  ["fermeture", "Fermetures signalées par le registre des entreprises", "La fiche le dit comme un signal. Si le lieu est fermé, le retirer. S'il est ouvert, écrire dans `ouverts` le jour où il a été vu ouvert."],
  ["carte", "Changements à confirmer", "Une source dit le lieu fermé, renommé ou parti, et cela ne suffit pas pour le retirer."],
  ["lien", "Liens masqués ou douteux", "Un lien masqué n'est plus montré, et revient seul si le site revient. Pour l'accepter : son domaine dans `domaines`, ou son adresse dans `liens`. Si le lieu a un nouveau site, l'écrire dans la fiche."],
];
/** GitHub refuses a text of more than 65,536 characters. */
const LIGNES_MAX = 120;

export function deciderRelecture(relire: readonly ARelire[], dues: ReturnType<typeof echues>, issue: Issue | null, execution: string | null): Action {
  if (!relire.length && !dues.length) return issue ? { faire: "fermer", numero: issue.number, commentaire: "Plus rien à relire." } : { faire: "rien" };

  const ligne = (r: ARelire) => `- [${sur(r.nom)}](${SITE}/${r.slug}) \`${r.slug}\` : ${sur(r.motif, 320)}${r.url ? ` ([source](${adresse(r.url)}))` : ""}, depuis le ${r.depuis}${r.montree ? " **(très montré)**" : ""}`;
  const parts = PARTIES.flatMap(([genre, titre, consigne]) => {
    const liste = relire.filter((r) => (r.genre ?? "carte") === genre).sort((a, b) => Number(b.montree ?? false) - Number(a.montree ?? false));
    if (!liste.length) return [];
    const reste = liste.length - LIGNES_MAX;
    return [`<details${genre === "lien" ? "" : " open"}><summary><b>${titre} : ${liste.length}</b></summary>`, "", consigne, "", ...liste.slice(0, LIGNES_MAX).map(ligne), ...(reste > 0 ? [`- et ${reste} autres dans \`data/suivi/a-relire.json\``] : []), "", "</details>", ""];
  });
  const cles = [...relire.map((r) => `${r.slug}:${r.genre}`), ...dues.map((d) => d.cle)].sort();
  const corps = [
    "Ce que la collecte ne peut pas décider seule. Les décisions s'écrivent dans `data/suivi/decisions.json`, par le nom court de la fiche ; la ligne disparaît à la collecte suivante.",
    "",
    ...(dues.length
      ? [`**Informations tenues à la main, à vérifier de nouveau : ${dues.length}**`, "", "Mettre à jour le fichier et sa date de vérification, ou la date dans `data/suivi/echeances.json`.", "", ...dues.map((d) => `- ${sur(d.nom)}, depuis le ${d.depuis}${d.source ? ` : ${d.source}` : ""}`), ""]
      : []),
    ...parts,
    ...piedDePage(execution),
    `<!-- relire: ${cles.join(" ")} -->`,
  ].join("\n");
  if (!issue) return { faire: "ouvrir", corps };
  // A message only for what is new, and seen by many: the rest is in the text above, kept up to date in silence.
  const connues = new Set(issue.body.match(/<!-- relire: (.*) -->/)?.[1].split(" "));
  const nouvelles = [
    ...relire.filter((r) => r.montree && !connues.has(`${r.slug}:${r.genre}`)).map((r) => sur(r.nom)),
    ...dues.filter((d) => !connues.has(d.cle)).map((d) => sur(d.nom)),
  ];
  const suite = nouvelles.length > 10 ? ` et ${nouvelles.length - 10} autres` : "";
  return { faire: "mettre à jour", numero: issue.number, corps, commentaire: nouvelles.length ? `Nouveau à relire : ${nouvelles.slice(0, 10).join(", ")}${suite}.` : null };
}

function main() {
  const lire = <T>(nom: string, defaut: T): T => {
    try {
      return JSON.parse(readFileSync(new URL(`../data/${nom}`, import.meta.url), "utf-8")) as T;
    } catch (erreur) {
      if ((erreur as NodeJS.ErrnoException).code === "ENOENT") return defaut;
      throw erreur;
    }
  };
  const etats = ["agenda", "lieux"].map((fichier) => ({ fichier, sources: lire<{ sources: EtatSource[] }>(`etat-${fichier}.json`, { sources: [] }).sources }));
  const aujourdhui = new Date().toISOString().slice(0, 10);
  const dues = echues(lire("suivi/echeances.json", []), (fichier) => lire(fichier, []), aujourdhui);
  const relire = lire<ARelire[]>("suivi/a-relire.json", []);
  const { GITHUB_SERVER_URL, GITHUB_REPOSITORY, GITHUB_RUN_ID, ARRET } = process.env;
  const execution = GITHUB_RUN_ID ? `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}` : null;

  const essai = process.argv.includes("--essai");
  const gh = (...args: string[]) => execFileSync("gh", args, { encoding: "utf-8" });
  const ouvertes = essai ? [] : (JSON.parse(gh("issue", "list", "--state", "open", "--author", "app/github-actions", "--limit", "50", "--json", "number,title,body")) as Issue[]);
  const issue = (titre: string) => ouvertes.find((i) => i.title === titre) ?? null;
  const actions: [string, Action][] = [
    [TITRE, decider(etats, issue(TITRE), execution, ARRET)],
    [RELECTURE, deciderRelecture(relire, dues, issue(RELECTURE), execution)],
  ];
  for (const [titre, action] of actions) {
    console.log(`${titre} : ${action.faire}`);
    if (essai) {
      if ("corps" in action) console.log(action.corps);
      continue;
    }
    if (action.faire === "ouvrir") gh("issue", "create", "--title", titre, "--body", action.corps);
    if (action.faire === "mettre à jour") {
      gh("issue", "edit", `${action.numero}`, "--body", action.corps);
      if (action.commentaire) gh("issue", "comment", `${action.numero}`, "--body", action.commentaire);
    }
    if (action.faire === "fermer") gh("issue", "close", `${action.numero}`, "--comment", action.commentaire);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
