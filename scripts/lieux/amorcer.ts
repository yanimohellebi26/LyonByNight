/**
 * First run only: rebuilds what the sources said on the day the files were
 * made, from the raw downloads of scripts/guide/construire.mjs. Whatever
 * differs in a record was put there by hand, and will never be replaced.
 */
import { existsSync, readFileSync, readdirSync } from "fs";
import { join } from "path";
import { ressemblance, metres } from "../guide/commun.mjs";
import { champs, garderOsm, garderTourisme } from "./deriver";
import { rangOsm, rangTourisme } from "./nouveaux";
import { elements, tourisme, type Polygones } from "./sources";
import type { Fiche, Suivi, SuiviLieux } from "./types";

/** Checked on the official programme, which contradicts the map, until the end of the season. */
const JUSQUAU: Record<string, string> = { "le-sucre-club": "2027-04-05" };

export function amorcer(dossier: string, fiches: readonly Fiche[], aujourdhui: string): { suivi: SuiviLieux; fiches: Fiche[]; mains: string[] } {
  const lire = <T>(f: string): T => JSON.parse(readFileSync(join(dossier, f), "utf-8")) as T;
  const osm = new Map(
    readdirSync(dossier)
      .filter((f) => /^osm\d\.json$/.test(f))
      .flatMap((f) => elements(lire(f)).map((e) => [e.ref, e] as const))
  );
  const offices = tourisme(lire<{ features: never[] }>("lieux.json").features);
  const polygones = lire<{ features: Polygones }>("arrondissements.json").features;
  const vues = existsSync(join(dossier, "incontournables.json"))
    ? lire<{ sources?: string[]; verifie_le?: string }[]>("incontournables.json")
    : [];

  const suivis: Record<string, Suivi> = {};
  const mains: string[] = [];
  const copie = structuredClone(fiches) as Fiche[];
  for (const f of copie) {
    const s: Suivi = { ecrit: {} };
    const ref = f.sources.find((x) => x.nom === "OpenStreetMap")?.url.match(/(node|way|relation)\/\d+$/)?.[0];
    const element = ref && osm.get(ref);
    if (element) s.osm = garderOsm(element);
    const source = f.sources.find((x) => x.nom === "ONLYLYON Tourisme" && x.url === "https://data.grandlyon.com");
    if (source) {
      const [proche] = [...offices.values()]
        .filter((a) => a.p.datemaj.slice(0, 10) === source.date && metres(a.position, f.coordonnees) <= 300 && (a.id === f.id || ressemblance(a.nom, f.nom) >= 0.72))
        .sort((a, b) => Number(b.id === f.id) - Number(a.id === f.id) || ressemblance(b.nom, f.nom) - ressemblance(a.nom, f.nom));
      if (proche) s.tourisme = garderTourisme(proche);
    }
    const brut = { ...champs(s, f, aujourdhui), horaires_osm: s.osm?.t.opening_hours ?? null };
    s.ecrit = Object.fromEntries(Object.entries(brut).filter(([, v]) => v !== null && !(Array.isArray(v) && !v.length)));
    for (const [champ, v] of Object.entries(brut)) if (JSON.stringify(f[champ] ?? null) !== JSON.stringify(v)) mains.push(`${f.slug}.${champ}`);

    if (f.horaires_osm && f.horaires_osm !== brut.horaires_osm) {
      const url = f.visite?.sources?.[0] ?? f.sources[0].url;
      const vue = vues.find((v) => f.visite?.sources && JSON.stringify(v.sources) === JSON.stringify(f.visite.sources));
      const officiel = JUSQUAU[f.slug] && f.sources.find((x) => x.nom === "ONLYLYON Tourisme");
      f.horaires_source = {
        nom: officiel ? officiel.nom : new URL(url).hostname.replace(/^www\./, ""),
        url: officiel ? officiel.url : url,
        date: officiel ? officiel.date : (vue?.verifie_le ?? null),
        lu_le: vue?.verifie_le ?? f.date_maj,
        ...(JUSQUAU[f.slug] && { jusquau: JUSQUAU[f.slug] }),
      };
    }
    suivis[f.id] = s;
  }
  const vus = [
    ...[...osm.values()].filter((o) => rangOsm(o, polygones)).map((o) => o.ref),
    ...[...offices.values()].filter((a) => rangTourisme(a, polygones)).map((a) => a.id),
    ...Object.values(suivis).flatMap((s) => (s.tourisme ? [s.tourisme.id] : [])),
  ];
  return { suivi: { vus: [...new Set(vus)].sort(), fiches: suivis }, fiches: copie, mains };
}
