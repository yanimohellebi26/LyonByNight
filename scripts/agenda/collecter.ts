import type { Client } from "./client";
import { fusionner } from "./fusion";
import type { LieuGuide } from "./lieux";
import { normaliser, prochaine, type Candidat } from "./normaliser";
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

/** Stored events of a source still to come, as if it had just announced them. */
function repris(precedents: readonly Evenement[], source: Source, aujourdhui: string): Candidat[] {
  return precedents.flatMap((e) => {
    const lien = e.liens?.find((l) => l.source === source.id);
    const date = prochaine(e.du || e.seances ? e : { seances: [e] }, aujourdhui);
    if (!lien || !date) return [];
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
      try {
        const lus = await source.lire({ client, aujourdhui, fiches, connu: (url) => parLien.get(`${source.id}|${url}`) });
        const candidats = lus.flatMap((lu) => normaliser(lu, source, { aujourdhui, guide }) ?? []);
        if (candidats.length === 0 && anciens.length >= VIDE_SUSPECT) throw new Error("aucun événement lu");
        return { source, candidats, erreur: null };
      } catch (erreur) {
        return { source, candidats: anciens, erreur: erreur instanceof Error ? erreur.message : String(erreur) };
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
      sources: lectures.map(({ source, erreur }): EtatSource => {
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
