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

export interface ClientPages extends Client {
  /** A page of a site nobody chose by hand: robots.txt is read again at each redirection, and a refusal to be mined is respected. */
  readonly page: (url: string) => Promise<Page>;
}

export interface Page {
  /** Address after redirections. */
  readonly url: string;
  readonly html: string;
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

/** Old sites still write in Latin-1, and say so in the header or in the page. */
function decoder(octets: ArrayBuffer, type: string): string {
  const tete = new TextDecoder("latin1").decode(octets.slice(0, 2048));
  const nom = type.match(/charset=["']?([\w-]+)/i)?.[1] ?? tete.match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1] ?? "utf-8";
  try {
    return new TextDecoder(nom).decode(octets);
  } catch {
    return new TextDecoder().decode(octets);
  }
}

interface Options {
  readonly fetch?: typeof fetch;
  readonly attendre?: (ms: number) => Promise<void>;
  readonly delai?: number;
}

const POIDS_MAX = 4_000_000;
/** The text and data mining reservation of the 2019 directive, as a header or in the page. */
const RESERVE = /<meta[^>]+name=["']tdm-reservation["'][^>]+content=["']1["']/i;

export function creerClient({
  fetch: appeler = fetch,
  attendre = (ms) => new Promise((r) => setTimeout(r, ms)),
  delai = TIMEOUT_MS,
}: Options = {}): ClientPages {
  const files = new Map<string, Promise<unknown>>();
  const robots = new Map<string, { regles: Regle[]; pause: number }>();

  const requete = (url: string, options: RequestInit = {}) =>
    appeler(url, {
      ...options,
      headers: { "User-Agent": USER_AGENT, "Accept-Language": "fr" },
      signal: AbortSignal.timeout(delai),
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

  /** One request of a page: its content, or the address it sends to. */
  async function etape(url: string): Promise<Page | string> {
    const { origin, pathname, search } = new URL(url);
    const { regles, pause } = await lireRobots(origin);
    if (!estPermis(regles, pathname + search)) throw new Refus(`robots.txt interdit ${pathname}`);
    const res = await requete(url, { redirect: "manual" });
    try {
      const cible = res.headers.get("location");
      if (res.status >= 300 && res.status < 400 && cible) return new URL(cible, url).href;
      if (!res.ok) throw res.status < 500 ? new Refus(`réponse ${res.status}`) : new Error(`réponse ${res.status}`);
      if (res.headers.get("tdm-reservation") === "1") throw new Refus("fouille de données réservée");
      if (!/html/.test(res.headers.get("content-type") ?? "")) throw new Error("pas une page");
      if (Number(res.headers.get("content-length") ?? 0) > POIDS_MAX) throw new Error("page trop lourde");
      const html = decoder(await res.arrayBuffer(), res.headers.get("content-type") ?? "").slice(0, POIDS_MAX);
      if (RESERVE.test(html)) throw new Refus("fouille de données réservée");
      return { url, html };
    } finally {
      await attendre(Math.max(PAUSE_MS, pause));
    }
  }

  async function page(url: string): Promise<Page> {
    let suivante = url;
    for (let saut = 0; saut < 6; saut++) {
      const { protocol, host } = new URL(suivante);
      if (!/^https?:$/.test(protocol)) throw new Error("adresse illisible");
      const adresse = suivante;
      const lu = await aSonTour(host, () => etape(adresse)).catch((erreur: unknown) => {
        // After redirections, the address that failed is not the one asked for.
        throw erreur instanceof Error ? Object.assign(erreur, { url: adresse }) : erreur;
      });
      if (typeof lu !== "string") return lu;
      suivante = lu;
    }
    throw new Error("trop de redirections");
  }

  /** Requests to one site wait for each other, whichever source they come from. */
  function aSonTour<T>(host: string, faire: () => Promise<T>): Promise<T> {
    const suite = (files.get(host) ?? Promise.resolve()).then(faire, faire);
    files.set(host, suite);
    return suite;
  }

  const texte = (url: string): Promise<string> => aSonTour(new URL(url).host, () => lire(url));

  return { texte, page, json: async <T>(url: string) => JSON.parse(await texte(url)) as T };
}

export class Refus extends Error {}
