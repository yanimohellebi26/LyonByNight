/**
 * Does the "Website" button of a place still lead to the place? A domain that
 * is not renewed is bought within weeks, and shows casinos under the old name.
 *
 * What a page shows is judged at once. What may be a bad day (a domain that no
 * longer answers, a missing page, a suspended account) is only believed when a
 * second reading, days later, finds the same. A refusal or an outage says nothing.
 */
import { resolve4, resolve6 } from "node:dns/promises";
import { load } from "cheerio";
import { cle, ressemblance } from "../guide/commun.mjs";
import { Refus, type ClientPages, type Page } from "../agenda/client";
import { simple } from "../agenda/texte";
import { joursEntre } from "./dates";
import { FERME_POUR_DE_BON, PAS_OFFICIELS, lignes, nommeRue } from "./sites";
import type { Fiche, LectureLien, MotifLien } from "./types";

export type CibleLien = Pick<Fiche, "nom" | "adresse" | "telephone" | "genre"> & { readonly site: string };

/** Between two readings that must agree. */
const CONFIRMER_JOURS = 6;
/** A link that works is read again after that many days. */
const RELIRE_JOURS = 28;

export const MOTIFS: Readonly<Record<MotifLien, string>> = {
  ailleurs: "son site renvoie vers",
  jeux: "son site montre des jeux d'argent",
  adulte: "son site montre de la pornographie",
  "a-vendre": "son nom de domaine est à vendre ou en attente",
  suspendu: "l'hébergement de son site est suspendu",
  introuvable: "la page de son site n'existe plus",
  disparu: "son nom de domaine n'existe plus",
};
const A_CONFIRMER: ReadonlySet<MotifLien> = new Set(["suspendu", "introuvable", "disparu"]);

// ── Domains ────────────────────────────────────────────────────────────────

/** Hosts that lend a name to each customer: the customer's part is the one that counts. */
const HEBERGEURS =
  /(?:^|\.)(?:(?:wixsite|wordpress|blogspot|weebly|eatbu|webnode|e-monsite|over-blog|canalblog|squarespace|myshopify|business|webself|site123|jimdo|jimdofree|jimdosite|github|netlify|vercel|webflow|godaddysites|sumupstore|my-free|free|pagesperso-orange|asso|gouv|co|com)\.[a-z]{2,4})$/;

export function domaine(url: string): string {
  const parties = new URL(url).hostname.toLowerCase().replace(/^www\./, "").split(".");
  const n = HEBERGEURS.test(parties.join(".")) && parties.length > 2 ? 3 : 2;
  return parties.slice(-n).join(".");
}

const VENTE_HOTES =
  /(?:^|\.)(?:sedo(?:parking)?\.com|dan\.com|afternic\.com|hugedomains\.com|parkingcrew\.net|bodis\.com|undeveloped\.com|domainmarket\.com|dropcatch\.com|nicsell\.com|dovendi\.com|namebright\.com|godaddy\.com|above\.com|atom\.com|spaceship\.com|domaineasy\.com)$/;
const VENTE =
  /\b(?:the|this|ce|le) (?:domain|domaine|nom de domaine)(?: name)?[^.]{0,60} (?:is|may be|est|sont) (?:for sale|available for purchase|parked|a vendre|en vente|disponible a la vente|expired|expire)\b|\bbuy this domain\b|\b(?:acheter|achetez) ce (?:nom de )?domaine\b|\bdomain (?:is )?for sale\b|\bdomaine a vendre\b|\bdomaine? (?:has )?expired?\b|\bvotre domaine a bien ete cree\b|\bce domaine est (?:reserve|enregistre|parque|en parking)\b|\bparked (?:free|domain)\b|\bdomain ist (?:bereits registriert|zu verkaufen)\b/;
/** The page of a seller is empty until its script runs: the script gives it away. */
const VENTE_SCRIPT = /parking-lander|sedoparking|parkingcrew|bodis\.com|parklogic|window\.location\.(?:href|replace)[=(]\s*["']\/lander/i;
/** Nothing was put there, or nothing is left. */
/** Not a matter of links: the place itself says it is over. */
export const FERMETURE = "son site parle d'une fermeture définitive";
const VIDE = /^\W*(?:welcome to nginx|index of \/|site en construction|under construction|site non installe|coming soon|apache2? .{0,20}default page|it works)/;
const SUSPENDU = /cgi-sys\/suspendedpage|^(?:\W*)(?:account suspended|compte suspendu|site suspendu)\b|\bthis account has been suspended\b|\b(?:ce|votre) (?:compte|site) (?:a ete|est) suspendu\b/;

// ── What the page shows ────────────────────────────────────────────────────

/** Words of gambling sites. A bar with board games, a poker night or a real casino has one or two of them. */
const JEUX: readonly RegExp[] = [
  /\bcasinos? (?:en ligne|online|fiables?|crypto|legal|sans (?:depot|verification|wager|kyc|licence))\b|\bonline casinos?\b|\b(?:meilleurs?|nouveaux?|best) casinos?\b/,
  /\bbonus (?:de bienvenue|sans depot|de depot|casino)\b|\bwelcome bonus\b|\bdeposit bonus\b/,
  /\bfree ?spins?\b|\btours gratuits\b/,
  /\bmachines? a sous\b|\bslots?\b/,
  /\bparis sportifs?\b|\bsports? ?betting\b|\bbookmakers?\b|\bsportsbook\b/,
  /\btogel\b|\btoto (?:macau|togel|4d)\b|\b(?:bandar|situs|agen) (?:toto|judi|slot|togel|resmi)\b/,
  /\bgacor\b|\bmaxwin\b|\bscatter\b/,
  /\bjudi\b|\btaruhan\b/,
  /\bnha cai\b|\bca cuoc\b|\bno hu\b|\bda ga\b|\btai xiu\b|\bsoi keo\b/,
  /\bjackpots?\b/,
  /\bblackjack\b|\bbaccarat\b/,
  /\bcroupiers? en direct\b|\blive dealers?\b|\bjeux? avec croupier\b/,
  /\brtp\b|\bwager(?:ing)?\b|\bpragmatic play\b|\bnetent\b/,
  /카지노|토토|바카라|บาคาร่า|สล็อต|หวย|เว็บตรง|百家乐|娱乐城/,
];
const ADULTE: readonly RegExp[] = [
  /\bporn(?:o|os|hub|ographi\w*)?\b/,
  /\bxvideos?\b|\bxnxx\b|\bxhamster\b|\bredtube\b/,
  /\bphim (?:sex|nguoi lon|18)\b|\bclip sex\b|\bsex (?:viet|viet nam|hay|vn)\b|\bphim xx+x?\b|\bvideos? sex\b/,
  /\bhentai\b|\bjav\b|\bvlxx\b/,
  /\bxxx\b|\b(?:films?|videos?) x\b/,
  /\bsex ?cams?\b|\bmilfs?\b|\bgangbangs?\b|\bcreampie\b/,
];
const trouves = (motifs: readonly RegExp[], texte: string) => motifs.filter((m) => m.test(texte)).length;

/** The guide has two real casinos, and their restaurants. */
const VRAI_CASINO = /casino|poker/;

const COURANTS = new Set(
  "boulangerie patisserie pizzeria sport centre salle studio galerie theatre librairie eglise musee parc hotel maison bistrot bistro cinema villeurbanne grand petit fitness espace atelier compagnie ecole restaurant".split(" ")
);
const motsPropres = (nom: string) => {
  const mots = (cle(nom) as string).split(" ").filter((m) => m.length > 2);
  const rares = mots.filter((m) => !COURANTS.has(m));
  return rares.length ? rares : mots;
};
const colle = (t: string) => simple(t).replace(/[^a-z0-9]+/g, "");

const nommeDans = (nom: string, texte: string) => {
  const mots = motsPropres(nom);
  return mots.length > 0 && mots.every((m) => texte.includes(m));
};
/** The address of the site holds the name of the place. */
export const hoteNomme = (nom: string, url: string): boolean =>
  nommeDans(nom, colle(new URL(url).hostname)) || ressemblance(nom, colle(domaine(url).split(".")[0])) > 0.72;

/** "daniel-et-denise.fr" to "danieletdenise.fr", "novotel.com" to "novotel.accor.com": the same house under two addresses. */
const parente = (ancienne: string, nouvelle: string): boolean => {
  const [a, b] = [ancienne, nouvelle].map((u) => colle(domaine(u).split(".")[0]));
  return (a.length > 4 && colle(new URL(nouvelle).hostname).includes(a)) || (b.length > 4 && a.includes(b));
};

/** Another domain that is the place's all the same: approved, named after it, or its account on a social network. */
const chezLui = ({ nom, site }: CibleLien, url: string, acceptes: ReadonlySet<string>): boolean => {
  const { hostname, pathname } = new URL(url);
  return (
    domaine(url) === domaine(site) || acceptes.has(domaine(url)) || hoteNomme(nom, url) || parente(site, url) ||
    (PAS_OFFICIELS.test(hostname) && nommeDans(nom, colle(pathname)))
  );
};

const chiffres = (telephone: string | null) => (telephone ?? "").split(/[;,/]/)[0].replace(/\D/g, "").slice(-9);

export interface Avis {
  readonly motif: MotifLien | null;
  readonly detail?: string;
  /** Nothing wrong enough to hide the link, but a person should look. */
  readonly doute?: string;
}

/** What a page that answered says of the link. `acceptes`: domains a person approved. */
export function juger({ url, html }: Page, cible: CibleLien, acceptes: ReadonlySet<string>): Avis {
  const $ = load(html);
  const titre = [$("title").first().text(), $("h1").first().text(), $('meta[property="og:site_name"]').attr("content")].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
  const enTete = simple(`${titre} ${$('meta[name="description"]').attr("content") ?? ""}`);
  const corps = lignes($).join(" ");
  const texte = simple(corps);
  const { hostname } = new URL(url);
  const court = texte.length < 2500;
  const extrait = titre.slice(0, 90);

  const ici = nommeRue(corps, cible.adresse);
  const tel = chiffres(cible.telephone);
  const telephone = tel.length === 9 && `${html}`.replace(/[\s.\-()/]|%20|&nbsp;/g, "").includes(tel);
  const titreNomme = nommeDans(cible.nom, colle(titre));

  if (VENTE_HOTES.test(hostname) || (court && (VENTE.test(`${enTete} ${texte}`) || VENTE_SCRIPT.test(html)))) return { motif: "a-vendre", detail: extrait };
  if (court && (SUSPENDU.test(url) || SUSPENDU.test(enTete) || SUSPENDU.test(texte))) return { motif: "suspendu" };

  const adulte = [trouves(ADULTE, enTete), trouves(ADULTE, texte)];
  if (adulte[0] >= 1 && adulte[1] >= 1 && adulte[0] + adulte[1] >= 3) return { motif: "adulte" };
  if (!VRAI_CASINO.test(simple(cible.nom))) {
    const [haut, bas] = [trouves(JEUX, `${enTete} ${titre}`), trouves(JEUX, `${texte} ${corps}`)];
    const annonce = haut >= 1 || /\bcasinos?\b|\bbet\b|\bpoker\b/.test(enTete);
    if ((annonce && bas >= 2) || (haut >= 2)) return { motif: "jeux", detail: extrait };
    // The site of the place, with links to casinos slipped in by someone else.
    if (bas >= 4) return ici || telephone ? { motif: null, doute: "des liens vers des jeux d'argent ont été glissés dans son site" } : { motif: "jeux", detail: extrait };
  }

  // A place that moved is named on its new page. The street is not enough: whoever took over the walls has it too.
  if (!chezLui(cible, url, acceptes) && !titreNomme && !(telephone && ici)) return { motif: "ailleurs", detail: hostname };
  if (court && (VIDE.test(simple(titre)) || VIDE.test(texte))) return { motif: null, doute: `son site est vide : « ${extrait || hostname} »` };
  if (FERME_POUR_DE_BON.test(texte)) return { motif: null, doute: FERMETURE };
  // The address of the site says nothing here: a sold domain keeps it.
  const mots = texte.split(/[^a-z0-9]+/);
  // The site of a chain names the chain, and not its shop in Lyon.
  const enseigne = motsPropres(cible.nom).some((m) => colle(titre).includes(m));
  const oublie = !enseigne && !ici && !telephone && !/\blyon|villeurbanne|\b69\d{3}\b/.test(`${enTete} ${texte}`) && !motsPropres(cible.nom).every((m) => mots.includes(m));
  if (oublie && texte.length > 1200)
    return { motif: null, doute: `son site ne parle plus du lieu : « ${extrait || hostname} »` };
  return { motif: null };
}

// ── The reading ────────────────────────────────────────────────────────────

/** True when the domain has no address at all, asked twice: a name server that is down answers something else. */
export async function domaineAbsent(hote: string): Promise<boolean> {
  for (let essai = 0; essai < 2; essai++) {
    for (const demander of [resolve4, resolve6]) {
      try {
        if ((await demander(hote)).length) return false;
      } catch (erreur) {
        if (!/^(ENOTFOUND|ENODATA)$/.test((erreur as NodeJS.ErrnoException).code ?? "")) return false;
      }
    }
  }
  return true;
}

const REFRESH = /<meta[^>]+http-equiv=["']?refresh["']?[^>]+content=["'][^"']*url=\s*['"]?([^"'>\s]+)/i;

/** What this reading finds; null when it says nothing. */
export async function lireLien(
  client: Pick<ClientPages, "page">,
  cible: CibleLien,
  acceptes: ReadonlySet<string>,
  absent: (hote: string) => Promise<boolean> = domaineAbsent
): Promise<Avis | null> {
  try {
    let page = await client.page(cible.site);
    const suite = page.html.length < 5000 && page.html.match(REFRESH)?.[1];
    if (suite) page = await client.page(new URL(suite.replace(/&amp;/g, "&"), page.url).href);
    return juger(page, cible, acceptes);
  } catch (erreur) {
    // What answers badly may still be somebody else's.
    const { url } = erreur as { url?: string };
    if (url && !chezLui(cible, url, acceptes)) return { motif: "ailleurs", detail: new URL(url).hostname };
    if (erreur instanceof Refus) return /^réponse (404|410)$/.test(erreur.message) ? { motif: "introuvable", detail: erreur.message.slice(-3) } : null;
    const cause = (erreur as { cause?: { code?: string; hostname?: string } }).cause;
    if (cause?.code === "ENOTFOUND" && (await absent(cause.hostname ?? new URL(cible.site).hostname))) return { motif: "disparu", detail: cause.hostname };
    // A browser stops the visitor at a warning.
    if (/^(ERR_TLS_CERT_ALTNAME_INVALID|CERT_HAS_EXPIRED)$/.test(cause?.code ?? "")) return { motif: null, doute: "le certificat de son site n'est pas valable : le navigateur affiche une alerte" };
    return null;
  }
}

/** Whether the link of a record is due for a reading. */
export function aRelire(site: string, avant: LectureLien | undefined, aujourdhui: string): boolean {
  if (!avant || avant.url !== site) return true;
  const attente = avant.motif && !avant.masque ? CONFIRMER_JOURS : RELIRE_JOURS;
  return joursEntre(avant.lu_le, aujourdhui) >= attente;
}

/** A reading added to what was known. A masked link is shown again as soon as one reading finds the place there. */
export function suivre(site: string, avant: LectureLien | undefined, avis: Avis | null, aujourdhui: string): LectureLien {
  const connu = avant?.url === site ? avant : undefined;
  if (!avis) return { ...connu, url: site, lu_le: aujourdhui, muet: (connu?.muet ?? 0) + 1 };
  const { motif, detail, doute } = avis;
  if (!motif) return { url: site, lu_le: aujourdhui, ...(doute && { doute }) };
  const depuis = connu?.motif === motif ? connu.depuis! : aujourdhui;
  const sur = !A_CONFIRMER.has(motif) || connu?.masque || joursEntre(depuis, aujourdhui) >= CONFIRMER_JOURS;
  return { url: site, lu_le: aujourdhui, motif, depuis, ...(detail && { detail }), ...(sur && { masque: true }) };
}

/** Sites that the project decided not to collect: their notices forbid it, or they were not asked. Their links are not checked either. */
const NON_LUS =
  /(?:^|\.)(?:eventbrite\.[a-z.]+|erasmusplace\.com|univ-lyon[13]\.fr|ens-lyon\.fr|museedesconfluences\.fr|mac-lyon\.com|toitoilezinc\.fr|mjcjeanmace\.(?:fr|com)|petit-bulletin\.fr|le-sucre\.eu|transbordeur\.fr|ninkasi\.fr|marchegare\.fr|meetup\.com|lyoncampus\.com|jds\.fr|shotgun\.live)$/;

/** Links that can be read at all: the platforms refuse robots, and an address with "@" is an e-mail. */
export function lisibleParRobot(url: string | null): url is string {
  if (!url) return false;
  try {
    const { protocol, hostname, username } = new URL(url);
    return /^https?:$/.test(protocol) && hostname.includes(".") && !username && !PAS_OFFICIELS.test(hostname) && !NON_LUS.test(hostname);
  } catch {
    return false;
  }
}
