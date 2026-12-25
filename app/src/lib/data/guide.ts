import { readFileSync } from "fs";
import { getDataFilePath } from "@/lib/utils/data-path";
import { implausible } from "@/lib/guide/hours";
import { photoForList } from "./photos";
import { visible } from "./visible";
import type { Lieu, Tarif } from "@/types/guide";

type Raw = Partial<Lieu> &
  Pick<Lieu, "id" | "nom" | "slug" | "coordonnees" | "google_maps" | "sources" | "date_maj"> & {
    readonly type?: "bar" | "club";
    readonly genre?: string;
    /** Has dishes without meat, says OpenStreetMap. */
    readonly vegetarien?: boolean | null;
  };

let tarifs: ReadonlyMap<string, Tarif> | null = null;
/** Drinks prices read on a cited page (data/tarifs-verifies.json). */
function tarifDe(slug: string): Tarif | undefined {
  tarifs ??= new Map(
    (JSON.parse(readFileSync(getDataFilePath("tarifs-verifies.json"), "utf-8")) as (Tarif & { slug: string })[]).map(
      ({ slug: s, ...tarif }) => [s, tarif] as const,
    ),
  );
  return tarifs.get(slug);
}

/** The two files say the same things in slightly different ways; the site sees one kind of place. */
export function toLieu(stored: Raw): Lieu {
  const raw = visible(stored);
  const evening = raw.univers === undefined;
  // "Vegetarian options" says something of a restaurant, it is not a kind of restaurant: it comes after the kind.
  const genres = raw.genres ?? [...(raw.genre ? [raw.genre] : []), ...(raw.vegetarien ? ["vegetarien"] : [])];
  const plainBar = evening && !genres.some((g) => /^(pub|club|strip-club)$/.test(g));
  const photo = photoForList(raw.slug);
  const tarif = tarifDe(raw.slug);
  const univers = raw.univers ?? "sortir";
  // Better no hours than wrong ones: the page says they are to be checked.
  const wrong = implausible(univers, raw.ouvertures ?? null);
  return {
    id: raw.id,
    nom: raw.nom,
    slug: raw.slug,
    ...(photo && { photo }),
    univers,
    genres: plainBar ? ["bar", ...genres] : genres,
    adresse: raw.adresse ?? null,
    arrondissement: raw.arrondissement ?? null,
    commune: raw.commune ?? null,
    quartier: raw.quartier ?? null,
    coordonnees: raw.coordonnees,
    ouvertures: wrong ? null : (raw.ouvertures ?? null),
    horaires_osm: raw.horaires_osm ?? null,
    horaires_texte: raw.horaires_texte ?? null,
    horaires_source: raw.horaires_source ?? null,
    horaires_a_verifier: wrong || (raw.horaires_a_verifier ?? false),
    ...(raw.horaires_site && { horaires_site: raw.horaires_site }),
    ...(raw.fermeture_signalee && { fermeture_signalee: raw.fermeture_signalee }),
    site_web: raw.site_web ?? null,
    instagram: raw.instagram ?? null,
    telephone: raw.telephone ?? null,
    google_maps: raw.google_maps,
    terrasse: raw.terrasse ?? null,
    wifi: raw.wifi ?? null,
    manger: raw.manger ?? null,
    acces_fauteuil: raw.acces_fauteuil ?? null,
    gratuit: raw.gratuit ?? null,
    tarif_min: raw.tarif_min ?? null,
    tarif_max: raw.tarif_max ?? null,
    // The prices of the first list have no source and no date: they are not shown any more.
    prix: { pinte: tarif?.pinte ?? null, cocktail: null },
    ...(tarif && { tarif }),
    happy_hours_osm: raw.happy_hours_osm ?? null,
    cuisine: raw.cuisine ?? [],
    musique: raw.musique ?? [],
    ambiance: raw.ambiance ?? [],
    description: raw.description ?? null,
    wikidata: raw.wikidata ?? null,
    non_verifie: (raw.non_verifie ?? []).filter((field) => field !== "prix"),
    guides: raw.guides ?? [],
    sources: raw.sources,
    visite: raw.visite ?? null,
    date_maj: raw.date_maj,
  };
}

let cache: { readonly all: readonly Lieu[]; readonly byKey: ReadonlyMap<string, Lieu> } | null = null;

function load() {
  if (cache) return cache;
  const read = (file: string) => (JSON.parse(readFileSync(getDataFilePath(file), "utf-8")) as Raw[]).map(toLieu);
  const all = [...read("lieux.json"), ...read("adresses.json")];
  const byKey = new Map(all.flatMap((l) => [[l.id, l] as const, [l.slug, l] as const]));
  const merged = JSON.parse(readFileSync(getDataFilePath("redirections.json"), "utf-8")) as Record<string, string>;
  for (const [old, slug] of Object.entries(merged)) {
    const lieu = byKey.get(slug);
    if (lieu && !byKey.has(old)) byKey.set(old, lieu);
  }
  cache = { all, byKey };
  return cache;
}

/** Every place of the guide, evening and day. Server only: the browser goes through /api/guide. */
export const getGuide = (): readonly Lieu[] => load().all;

/** By id or slug, those of a record merged into another included (data/redirections.json). */
export const getLieu = (key: string): Lieu | null => load().byKey.get(key) ?? null;
