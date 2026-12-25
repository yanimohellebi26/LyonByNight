/**
 * Brings the places up to date from what the sources gave. Reads and writes
 * nothing itself: scripts/scrape-lieux.ts does.
 *
 * Two rules hold everything else: a value changed by a person is never
 * replaced, and a source that did not answer changes nothing.
 */
import { metres, ressemblance } from "../guide/commun.mjs";
import { dateSource } from "../guide/classer.mjs";
import { champs, garderOsm, garderTourisme, horaires } from "./deriver";
import { joursEntre } from "./dates";
import { signalRegistre, verdict } from "./fermetures";
import { ECART_MIN, ecart, joursSpeciaux, normaliserOsm, semaine } from "./horaires";
import { FERMETURE, MOTIFS, domaine } from "./liens";
import { plusMontrees } from "./montrees";
import { creer, dejaLa, nomDe, rangNouveau, rangTourisme } from "./nouveaux";
import type { Polygones } from "./sources";
import type { ARelire, Decisions, ElementOsm, Ferme, Fiche, GenreRelecture, LectureLien, LectureSite, LieuTourisme, Piscine, Suivi, SuiviLieux } from "./types";

export interface Guide {
  readonly soir: readonly Fiche[];
  readonly jour: readonly Fiche[];
  readonly redirections: Readonly<Record<string, string>>;
  readonly fermes: readonly Ferme[];
  readonly aRelire: readonly ARelire[];
  readonly suivi: SuiviLieux;
  readonly decisions?: Decisions;
}

export const SANS_DECISION: Decisions = { domaines: {}, liens: {}, horaires: {}, ouverts: {} };

/** null for a source that did not answer. */
export interface Lectures {
  readonly osm: ReadonlyMap<string, ElementOsm> | null;
  /** Elements of the guide missing from the search, asked one by one; those absent here too were deleted. */
  readonly relus: ReadonlyMap<string, ElementOsm> | null;
  readonly tourisme: ReadonlyMap<string, LieuTourisme> | null;
  readonly piscines: readonly Piscine[] | null;
  readonly polygones: Polygones | null;
  /** By id of record. */
  readonly sites: ReadonlyMap<string, LectureSite>;
  readonly liens?: ReadonlyMap<string, LectureLien>;
  readonly sirene: ReadonlyMap<string, NonNullable<Suivi["sirene"]>>;
}

export interface Bilan {
  readonly avant: number;
  readonly nouveaux: string[];
  readonly fermes: string[];
  readonly modifies: { slug: string; champs: string[] }[];
}

/** A reading repeated without change is only dated again after that many days. */
const RAFRAICHIR = 28;
const egal = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const vide = (v: unknown) => v === null || v === undefined || (Array.isArray(v) && !v.length);

/** Without the empty values: most records know little, and the file is read by people too. */
const compact = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([, v]) => !vide(v)));

/** Refreshes one record in place. Returns the names of the fields that changed. */
export function rafraichir(fiche: Fiche, suivi: Suivi, aujourdhui: string): string[] {
  const changes: string[] = [];
  const ecrit = { ...suivi.ecrit };
  for (const [champ, nouveau] of Object.entries(champs(suivi, fiche, aujourdhui))) {
    if (!egal(fiche[champ], ecrit[champ] ?? (Array.isArray(nouveau) ? [] : null))) continue; // corrected by hand
    if (!egal(fiche[champ], nouveau)) {
      fiche[champ] = nouveau;
      changes.push(champ);
    }
    ecrit[champ] = nouveau;
  }

  const perimes = fiche.horaires_source?.jusquau !== undefined && fiche.horaires_source.jusquau < aujourdhui;
  if (perimes || egal(fiche.horaires_osm, ecrit.horaires_osm)) {
    const choix = horaires(suivi, aujourdhui);
    const osm = choix?.horaires.osm ?? null;
    if (!egal(fiche.horaires_osm, osm)) changes.push("horaires");
    fiche.horaires_osm = osm;
    ecrit.horaires_osm = osm;
    const source = choix?.horaires.source ?? null;
    const ancienne = fiche.horaires_source;
    const { lu_le: _a, ...x } = ancienne ?? { lu_le: "" };
    const { lu_le: _b, ...y } = source ?? { lu_le: "" };
    const memeLecture = ancienne && source && !changes.includes("horaires") && egal(x, y) && joursEntre(ancienne.lu_le, source.lu_le) < RAFRAICHIR;
    fiche.horaires_source = memeLecture ? ancienne : source;
    if (choix?.aVerifier) fiche.horaires_a_verifier = true;
    else delete fiche.horaires_a_verifier;
  }
  suivi.ecrit = compact(ecrit);
  return changes;
}

/** Dates of the sources of a record, when it is the source that moved and not a person. */
function daterSources(fiche: Fiche, suivi: Suivi, avant: Suivi): void {
  fiche.sources = fiche.sources.map((s) => {
    if (s.nom === "ONLYLYON Tourisme" && suivi.tourisme && s.date === avant.tourisme?.p.datemaj.slice(0, 10))
      return { ...s, date: suivi.tourisme.p.datemaj.slice(0, 10) };
    return s;
  });
}

/** A site that fails today said something last month: that stays, for three months. */
function lectureSite(avant: LectureSite | undefined, lu: LectureSite | undefined, aujourdhui: string): LectureSite | undefined {
  if (!lu) return avant;
  const echec = lu.statut === "panne" || lu.statut === "refus";
  return echec && avant?.statut === "horaires" && joursEntre(avant.lu_le, aujourdhui) < 90 ? avant : lu;
}

export function mettreAJour(guide: Guide, lu: Lectures, aujourdhui: string): Omit<Guide, "soir" | "jour"> & { soir: Fiche[]; jour: Fiche[]; bilan: Bilan } {
  const soir = structuredClone(guide.soir) as Fiche[];
  const jour = structuredClone(guide.jour) as Fiche[];
  const suivis: Record<string, Suivi> = structuredClone(guide.suivi.fiches);
  const vus = new Set(guide.suivi.vus);
  const { liens, domaines, horaires: lusParErreur, ouverts } = guide.decisions ?? SANS_DECISION;
  const acceptes = new Set(Object.keys(domaines).map((d) => domaine(`https://${d}`)));
  const redirections = { ...guide.redirections };
  const fermes = [...guide.fermes];
  const relire = new Map<string, ARelire>();
  const bilan: Bilan = { avant: soir.length + jour.length, nouveaux: [], fermes: [], modifies: [] };
  const toutes = () => [...soir, ...jour];
  const signaler = (f: Fiche, genre: GenreRelecture, motif: string, url: string | null) => {
    const connu = guide.aRelire.find((r) => r.slug === f.slug && r.motif === motif);
    relire.set(`${f.slug} ${genre}`, { slug: f.slug, nom: f.nom, genre, motif, url, depuis: connu?.depuis ?? aujourdhui });
  };
  for (const f of toutes()) suivis[f.id] ??= { ecrit: {} };

  // ── New places, and old ones found again under another number ──────────
  const refsFermes = new Set(fermes.flatMap((f) => f.refs));
  const absent = (ref: string) => lu.osm !== null && lu.relus !== null && !lu.osm.has(ref) && !lu.relus.has(ref);
  const pris = new Set([...toutes().map((f) => f.slug), ...Object.keys(redirections), ...fermes.map((f) => f.slug)]);
  const contexte = { polygones: lu.polygones ?? [], pris };
  const lies = new Set(Object.values(suivis).flatMap((s) => [s.osm?.ref, s.tourisme?.id]));

  if (lu.polygones && lu.osm) {
    for (const o of lu.osm.values()) {
      if (vus.has(o.ref) || lies.has(o.ref) || refsFermes.has(o.ref)) continue;
      const rang = rangNouveau(o, lu.polygones, aujourdhui);
      if (!rang) continue;
      vus.add(o.ref);
      const nom = nomDe(o, rang);
      const connue = dejaLa(nom, o.position, toutes());
      if (connue) {
        const s = suivis[connue.id];
        if (s.osm && !absent(s.osm.ref)) continue; // two elements for one place
        const url = `https://www.openstreetmap.org/${o.ref}`;
        const i = connue.sources.findIndex((x) => x.nom === "OpenStreetMap");
        if (i >= 0) connue.sources[i] = { ...connue.sources[i], url };
        else connue.sources.unshift({ nom: "OpenStreetMap", url, date: null });
        s.osm = garderOsm(o);
        continue;
      }
      const f = creer(nom, rang, { o }, contexte);
      (rang.soir ? soir : jour).push(f);
      suivis[f.id] = { osm: garderOsm(o), ecrit: {} };
      bilan.nouveaux.push(f.slug);
    }
  }
  if (lu.polygones && lu.tourisme) {
    for (const a of lu.tourisme.values()) {
      if (vus.has(a.id) || lies.has(a.id) || refsFermes.has(a.id)) continue;
      const connue = dejaLa(a.nom, a.position, toutes());
      if (connue && !suivis[connue.id].tourisme) {
        vus.add(a.id);
        suivis[connue.id].tourisme = garderTourisme(a);
        connue.sources.push({ nom: "ONLYLYON Tourisme", url: "https://data.grandlyon.com", date: a.p.datemaj.slice(0, 10) });
        continue;
      }
      const rang = rangTourisme(a, lu.polygones);
      if (!rang) continue;
      vus.add(a.id);
      if (connue) continue;
      const f = creer(a.nom, rang, { a }, contexte);
      jour.push(f);
      suivis[f.id] = { tourisme: garderTourisme(a), ecrit: {} };
      bilan.nouveaux.push(f.slug);
    }
  }

  // ── Closures, then the fields of what stays ────────────────────────────
  const nouveaux = new Set(bilan.nouveaux);
  const retires = new Set<string>();
  for (const f of toutes()) {
    const s = suivis[f.id];
    const avant = structuredClone(s);
    const ref = s.osm?.ref;
    const element = !ref || !lu.osm ? undefined : (lu.osm.get(ref) ?? (lu.relus ? (lu.relus.get(ref) ?? null) : undefined));
    const lieu = s.tourisme && lu.tourisme?.get(s.tourisme.id);
    if (lu.sirene.has(f.id)) s.sirene = lu.sirene.get(f.id);

    const v = verdict(f, s, { element, lieu: lieu || undefined, vuOuvert: ouverts[f.slug] });
    if (v?.ferme) {
      retires.add(f.id);
      bilan.fermes.push(f.slug);
      const refs = [s.osm?.ref, s.tourisme?.id].filter((r) => r !== undefined);
      fermes.push({ id: f.id, slug: f.slug, nom: f.nom, raison: v.raison, source: v.source, url: v.url, refs, date: aujourdhui });
      continue;
    }
    const registre = signalRegistre(s, ouverts[f.slug]);
    if (v) signaler(f, registre && v.url === registre.url ? "fermeture" : "carte", v.motif, v.url);
    if (registre) f.fermeture_signalee = registre;
    else delete f.fermeture_signalee;

    // An element that became something else no longer describes this place.
    if (element && !(v && /changé de nature|s'appelle/.test(v.motif))) s.osm = garderOsm(element);
    if (lieu) s.tourisme = garderTourisme(lieu);
    if (lu.piscines && (f.genre === "piscine" || f.genre === "parc")) {
      const p = piscineDe(f, lu.piscines);
      if (p) s.piscine = { horaires: normaliserOsm(p.horaires)!, date: p.date };
      else delete s.piscine;
    }
    s.site = lectureSite(s.site, lu.sites.get(f.id), aujourdhui);
    if (!s.site) delete s.site;
    const changes = rafraichir(f, s, aujourdhui);

    if (lu.liens?.has(f.id)) s.lien = lu.liens.get(f.id);
    if (s.lien && s.lien.url !== f.site_web) delete s.lien;
    const accepte = s.lien && (liens[f.slug] === s.lien.url || (s.lien.motif === "ailleurs" && acceptes.has(domaine(`https://${s.lien.detail}`))));
    const lien = accepte ? undefined : s.lien;
    const masque = lien?.masque && lien.motif;
    if (f.site_masque !== masque) changes.push("lien");
    if (masque) f.site_masque = masque;
    else delete f.site_masque;
    if (lien?.motif && masque) signaler(f, "lien", [MOTIFS[lien.motif], lien.motif === "ailleurs" && lien.detail].filter(Boolean).join(" "), f.site_web);
    else if (lien?.doute) signaler(f, lien.doute === FERMETURE ? "carte" : "lien", lien.doute, f.site_web);

    // Hours that a person checked are compared too: they were right that day.
    const officiel = s.site?.statut === "horaires" && !lien?.motif && lusParErreur[f.slug] !== s.site.horaires ? s.site : undefined;
    const differe = officiel ? (ecart(f.horaires_osm, officiel.horaires!, aujourdhui, joursSpeciaux(officiel.lu_le)) ?? 0) >= ECART_MIN : false;
    if (differe !== (f.horaires_site !== undefined)) changes.push("désaccord");
    if (differe) {
      const change = f.horaires_site?.url !== officiel!.url || joursEntre(f.horaires_site!.lu_le, officiel!.lu_le) >= RAFRAICHIR;
      if (change) f.horaires_site = { url: officiel!.url!, lu_le: officiel!.lu_le };
      signaler(f, "horaires", `affiche « ${f.horaires_osm} », son site dit « ${officiel!.horaires} »`, officiel!.url!);
    } else delete f.horaires_site;

    daterSources(f, s, avant);
    f.date_maj = dateSource(f, s.osm?.modifie ?? null);
    f.ouvertures = semaine(f.horaires_osm, aujourdhui);
    if (changes.length && !nouveaux.has(f.slug)) bilan.modifies.push({ slug: f.slug, champs: changes });
  }

  const slugsRetires = new Set(fermes.map((f) => f.slug));
  for (const [ancien, slug] of Object.entries(redirections)) if (slugsRetires.has(slug)) delete redirections[ancien];
  for (const id of Object.keys(suivis)) if (retires.has(id)) delete suivis[id];
  const reste = (l: Fiche[]) => l.filter((f) => !retires.has(f.id));
  const montrees = plusMontrees([...reste(soir), ...reste(jour)]);
  for (const r of relire.values()) if (montrees.has(r.slug)) r.montree = true;
  return {
    soir: reste(soir),
    jour: reste(jour),
    redirections,
    fermes,
    aRelire: [...relire.values()].sort((a, b) => b.depuis.localeCompare(a.depuis) || a.slug.localeCompare(b.slug) || a.genre.localeCompare(b.genre)),
    suivi: { vus: [...vus].sort(), fiches: Object.fromEntries(Object.entries(suivis).sort(([a], [b]) => a.localeCompare(b))) },
    bilan,
  };
}

/** A park by its name, since squares touch each other. A pool by its place, since names vary:  the nearest within 150 m, if no other pool is about as near. */
function piscineDe(f: Fiche, piscines: readonly Piscine[]): Piscine | null {
  if (f.genre === "parc")
    return piscines.find((p) => p.genre === "parc" && metres(f.coordonnees, p.position) < 300 && ressemblance(f.nom, p.nom) > 0.72) ?? null;
  const [a, b] = piscines.filter((p) => p.genre === "piscine").map((p) => ({ p, d: metres(f.coordonnees, p.position) as number })).sort((x, y) => x.d - y.d);
  return a && a.d < 150 && (!b || b.d > a.d + 100) ? a.p : null;
}

export const PART_MAX = 0.05;

/** Why this result must not be written, or null. */
export function refus({ avant, nouveaux, fermes, modifies }: Bilan): string | null {
  const max = Math.floor(avant * PART_MAX);
  // Links have a limit of their own (scrape-lieux.ts): a month of lost domains is no broken source.
  const touchees = modifies.filter((m) => m.champs.join() !== "lien").length + fermes.length;
  if (touchees > max) return `${modifies.length} fiches modifiées et ${fermes.length} retirées sur ${avant} : plus de 5 % (${max}).`;
  if (nouveaux.length > max) return `${nouveaux.length} nouveaux lieux pour ${avant} fiches : plus de 5 % (${max}).`;
  return null;
}

