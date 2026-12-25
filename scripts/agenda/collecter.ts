import type { Client } from "./client";
import { daysBetween } from "./dates";
import { fusionner } from "./fusion";
import type { LieuGuide } from "./lieux";
import { normaliser, prochaine, titreRefuse, type Candidat } from "./normaliser";
import { simple } from "./texte";
import type { EtatAgenda, EtatSource, Evenement, LienEvenement, Source } from "./types";
import { valider } from "./valider";

interface Entree {
  readonly sources: readonly Source[];
  readonly client: Client;
  readonly precedents: readonly Evenement[];
  readonly etatPrecedent: EtatAgenda | null;
  readonly guide: readonly LieuGuide[];
  readonly aujourdhui: string;
  readonly maintenant: Date;
  /** Pages of single events that may be opened during this run */
  readonly fichesMax: number;
}

export interface Resultat {
  readonly evenements: Evenement[];
  readonly etat: EtatAgenda;
}

/** A source that had that many events and suddenly shows none has changed, not emptied. */
const VIDE_SUSPECT = 5;
/** The same goes for one that loses a good part of what was still to come: half a list was read, or the page was redone. */
const CHUTE = { min: 20, part: 0.7 };
/** When it gives as few that many times in a row, the source is right: what it no longer announces goes. */
const CHUTE_ADMISE = 3;
/** One title for that many pages, or for most of a list, is the title of the site and not of its events. */
const TITRE_REPETE = { pages: 5, liste: 10 };
/** Answers of a page that no longer exists, as opposed to a site that is down or says no. */
const DISPARUE = /^réponse 4(04|10)$/;
/** Failures in a row before the pages of the events are looked at one by one, */
const PANNES_AVANT_VERIFICATION = 3;
/** and days after which what a source no longer confirms is dropped. */
const JOURS_SANS_SOURCE = 30;

/** Stored events of a source still to come, as if it had just announced them. */
function repris(precedents: readonly Evenement[], source: Source, aujourdhui: string): Candidat[] {
  return precedents.flatMap((e) => {
    const lien = e.liens?.find((l) => l.source === source.id);
    const date = prochaine(e.du || e.seances ? e : { seances: [e] }, aujourdhui);
    if (!lien || !date || titreRefuse(e.titre)) return [];
    const { id: _id, heure_fin: _fin, seances, ...reste } = e;
    const restantes = seances?.filter((s) => s.date >= aujourdhui);
    return [
      {
        ...reste,
        date: date.date,
        heure_debut: date.heure_debut,
        ...(date.heure_fin && { heure_fin: date.heure_fin }),
        ...(restantes && restantes.length > 1 && { seances: restantes }),
        categories: e.categories ?? [],
        source: source.id,
        url: lien.url,
        liens: [lien],
      },
    ];
  });
}

/** What is wrong with a whole list, or null. */
function listeSuspecte(candidats: readonly Candidat[], anciens: readonly Candidat[], avant: EtatSource | undefined, aujourdhui: string): string | null {
  if (candidats.length === 0) return anciens.length >= VIDE_SUSPECT ? "aucun événement lu" : null;
  const parTitre = new Map<string, Set<string>>();
  for (const { titre, url } of candidats) parTitre.set(simple(titre), (parTitre.get(simple(titre)) ?? new Set()).add(url!));
  const pages = new Set(candidats.map((c) => c.url)).size;
  for (const [titre, siennes] of parTitre) if (pages >= TITRE_REPETE.liste && siennes.size * 2 > pages) return `un même titre pour ${siennes.size} pages : ${titre}`;

  const [lus, attendus] = [candidats, anciens].map((c) => fusionner(c, aujourdhui).length);
  if (attendus < CHUTE.min || lus >= attendus * CHUTE.part) return null;
  const chute = `chute : ${lus} événements lus`;
  const confirmee = avant?.erreur?.startsWith("chute") && (avant.pannes_de_suite ?? 0) >= CHUTE_ADMISE;
  return confirmee ? null : `${chute}, ${attendus} encore à venir`;
}

/** Events of one title on several pages, none of which names a place: the title of an empty page. */
function sansTitresRepetes(candidats: readonly Candidat[]): Candidat[] {
  const pages = new Map<string, Set<string>>();
  for (const { titre, url, lieu_nom, adresse } of candidats)
    if (!lieu_nom && !adresse) pages.set(simple(titre), (pages.get(simple(titre)) ?? new Set()).add(url!));
  return candidats.filter((c) => c.lieu_nom || c.adresse || pages.get(simple(c.titre))!.size < TITRE_REPETE.pages);
}

/** A source that is gone: its events stay for a while, without the links that lead nowhere. */
async function sansSource(anciens: readonly Candidat[], client: Client, avant: EtatSource | undefined, aujourdhui: string): Promise<Candidat[]> {
  if (avant?.lu_le && daysBetween(avant.lu_le, aujourdhui) > JOURS_SANS_SOURCE) return [];
  const mortes = new Map<string, boolean>();
  for (const { liens } of anciens) {
    for (const { url, disparu } of liens) {
      if (!mortes.has(url)) mortes.set(url, disparu ?? (await client.texte(url).then(() => false, (e: unknown) => e instanceof Error && DISPARUE.test(e.message))));
    }
  }
  return anciens.map((c) => ({ ...c, liens: c.liens.map((l) => (mortes.get(l.url) ? { ...l, disparu: true } : l)) }));
}

/** Reads every source, keeps what a broken one gave last time, merges, checks. Writes nothing. */
export async function collecter(entree: Entree): Promise<Resultat> {
  const { sources, client, precedents, etatPrecedent, guide, aujourdhui, maintenant, fichesMax } = entree;
  const parLien = new Map<string, Evenement>();
  for (const e of precedents) for (const l of e.liens ?? []) if (l.lu_le) parLien.set(`${l.source}|${l.url}`, e);
  const fiches = { restantes: fichesMax };

  // One site each, so they run together; the client spaces the requests to one site.
  const lectures = await Promise.all(
    sources.map(async (source) => {
      const anciens = repris(precedents, source, aujourdhui);
      const avant = etatPrecedent?.sources.find((s) => s.id === source.id);
      try {
        const lus = await source.lire({ client, aujourdhui, fiches, connu: (url) => parLien.get(`${source.id}|${url}`) });
        const candidats = sansTitresRepetes(lus.flatMap((lu) => normaliser(lu, source, { aujourdhui, guide }) ?? []));
        const suspecte = listeSuspecte(candidats, anciens, avant, aujourdhui);
        if (suspecte) throw new Error(suspecte);
        return { source, candidats, erreur: null, disparue: false };
      } catch (e) {
        const erreur = e instanceof Error ? e.message : String(e);
        const disparue = DISPARUE.test(erreur) && (avant?.pannes_de_suite ?? 0) + 1 >= PANNES_AVANT_VERIFICATION;
        return { source, candidats: disparue ? await sansSource(anciens, client, avant, aujourdhui) : anciens, erreur, disparue };
      }
    })
  );

  const evenements = fusionner(lectures.flatMap((l) => l.candidats), aujourdhui);
  const connues = new Set(sources.map((s) => s.id));
  valider(evenements, {
    sources: connues,
    aujourdhui,
    precedents: precedents.filter((e) => connues.has(e.source ?? "") && (e.au ?? e.seances?.at(-1)?.date ?? e.date) >= aujourdhui).length,
  });

  return {
    evenements,
    etat: {
      genere_le: maintenant.toISOString(),
      total: evenements.length,
      sources: lectures.map(({ source, erreur, disparue }): EtatSource => {
        const { id, nom, page, condition } = source;
        const avant = etatPrecedent?.sources.find((s) => s.id === id);
        return {
          id,
          nom,
          page,
          condition,
          statut: erreur ? "panne" : "ok",
          nombre: evenements.filter((e) => e.liens?.some((l: LienEvenement) => l.source === id)).length,
          lu_le: erreur ? (avant?.lu_le ?? null) : aujourdhui,
          erreur,
          pannes_de_suite: erreur ? (avant?.pannes_de_suite ?? 0) + 1 : 0,
          ...(disparue && { disparue }),
        };
      }),
    },
  };
}

/** Half of the sites down is not bad luck: the network or the collector is at fault. */
export function tropDePannes(etat: EtatAgenda, sources: readonly Source[]): boolean {
  const hotes = new Set(sources.map((s) => s.hote).filter((h) => h !== "local"));
  const enPanne = new Set(
    sources.filter((s) => etat.sources.find((e) => e.id === s.id)?.statut === "panne").map((s) => s.hote)
  );
  return enPanne.size * 2 >= hotes.size;
}

/** Report for the summary of the workflow. */
export function compteRendu(etat: EtatAgenda): string {
  const cellule = (texte: string) => texte.replace(/\|/g, "/").replace(/\s+/g, " ");
  return [
    `## Agenda : ${etat.total} événements`,
    "",
    "| Source | État | Événements | Dernière lecture | Erreur |",
    "|---|---|---:|---|---|",
    ...etat.sources.map(
      (s) => `| [${cellule(s.nom)}](${s.page}) | ${s.statut} | ${s.nombre} | ${s.lu_le ?? "jamais"} | ${cellule(s.erreur ?? "")} |`
    ),
    "",
  ].join("\n");
}
