/**
 * The only way out to the network: one request at a time per site, a pause
 * between two, robots.txt respected, and a refusal taken as an answer.
 */

export const USER_AGENT = "agenda-collector/1.0";
const PAUSE_MS = 1500;
const TIMEOUT_MS = 40_000;

export interface Client {
  readonly texte: (url: string) => Promise<string>;
  readonly json: <T>(url: string) => Promise<T>;
}

interface Regle {
  readonly permis: boolean;
  readonly motif: string;
}

/** Rules that apply to a robot without a group of its own. */
export function reglesRobots(texte: string): { regles: Regle[]; pause: number } {
  const regles: Regle[] = [];
  let pause = 0;
  let agents: string[] = [];
  let enTete = false;
  for (const ligne of texte.split(/\r?\n/)) {
    const m = ligne.replace(/#.*/, "").match(/^\s*([a-z-]+)\s*:\s*(.*?)\s*$/i);
    if (!m) continue;
    const [cle, valeur] = [m[1].toLowerCase(), m[2]];
    if (cle === "user-agent") {
      agents = enTete ? [...agents, valeur] : [valeur];
      enTete = true;
      continue;
    }
    if (cle !== "allow" && cle !== "disallow" && cle !== "crawl-delay") continue;
    enTete = false;
    if (!agents.includes("*")) continue;
    if (cle === "crawl-delay") pause = Number(valeur) * 1000 || 0;
    else if (valeur) regles.push({ permis: cle === "allow", motif: valeur });
  }
  return { regles, pause };
}

/** The longest matching rule wins; at equal length, the permission does. */
export function estPermis(regles: readonly Regle[], chemin: string): boolean {
  const poids = (motif: string) => {
    const source = motif
      .replace(/[.+?^{}()|[\]\\]/g, "\\$&")
      .replace(/\*/g, ".*")
      .replace(/\$(?!$)/g, "\\$");
    return new RegExp(`^${source}`).test(chemin) ? motif.length : -1;
  };
  let meilleur = { longueur: -1, permis: true };
  for (const { motif, permis } of regles) {
    const longueur = poids(motif);
    if (longueur > meilleur.longueur || (longueur === meilleur.longueur && permis)) meilleur = { longueur, permis };
  }
  return meilleur.permis;
}

interface Options {
  readonly fetch?: typeof fetch;
  readonly attendre?: (ms: number) => Promise<void>;
}

export function creerClient({
  fetch: appeler = fetch,
  attendre = (ms) => new Promise((r) => setTimeout(r, ms)),
}: Options = {}): Client {
  const files = new Map<string, Promise<unknown>>();
  const robots = new Map<string, { regles: Regle[]; pause: number }>();

  const requete = (url: string) =>
    appeler(url, {
      headers: { "User-Agent": USER_AGENT, "Accept-Language": "fr" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

  async function lireRobots(origine: string) {
    const connu = robots.get(origine);
    if (connu) return connu;
    const res = await requete(`${origine}/robots.txt`);
    // No file means no rule; a server error means the rules are unknown, so nothing is read.
    if (res.status >= 500) throw new Error(`robots.txt illisible (${res.status})`);
    const lu = res.ok ? reglesRobots(await res.text()) : { regles: [], pause: 0 };
    robots.set(origine, lu);
    await attendre(PAUSE_MS);
    return lu;
  }

  async function lire(url: string): Promise<string> {
    const { origin, pathname, search } = new URL(url);
    const { regles, pause } = await lireRobots(origin);
    if (!estPermis(regles, pathname + search)) throw new Error(`robots.txt interdit ${pathname}`);

    for (let essai = 0; ; essai++) {
      let raison: string;
      try {
        const res = await requete(url);
        if (res.ok) {
          const texte = await res.text();
          await attendre(Math.max(PAUSE_MS, pause));
          return texte;
        }
        raison = `réponse ${res.status}`;
        // The site says no, or asks to slow down: not insisting.
        if (res.status < 500) throw new Refus(raison);
      } catch (erreur) {
        if (erreur instanceof Refus) throw erreur;
        raison = erreur instanceof Error ? erreur.message : String(erreur);
      }
      if (essai === 1) throw new Error(raison);
      await attendre(5000);
    }
  }

  /** Requests to one site wait for each other, whichever source they come from. */
  function texte(url: string): Promise<string> {
    const { host } = new URL(url);
    const suite = (files.get(host) ?? Promise.resolve()).then(
      () => lire(url),
      () => lire(url)
    );
    files.set(host, suite);
    return suite;
  }

  return { texte, json: async <T>(url: string) => JSON.parse(await texte(url)) as T };
}

export class Refus extends Error {}
