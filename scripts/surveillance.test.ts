import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import type { EtatSource } from "../app/src/types/agenda";
import { verifier } from "./en-ligne";
import { RELECTURE, TITRE, decider, deciderRelecture, echues, type Echeance } from "./surveillance";

describe("surveillance", () => {
  const s = (pannes_de_suite: number, erreur = "réponse 500"): EtatSource => ({ id: "osm", nom: "OpenStreetMap", page: "https://x", condition: "", statut: "panne", nombre: 1, lu_le: "2027-03-01", erreur, pannes_de_suite });
  const etat = (n: number, erreur?: string) => [{ fichier: "lieux", sources: [s(n, erreur)] }];

  it("attend le deuxième échec de suite", () => {
    expect(decider(etat(1), null, null)).toEqual({ faire: "rien" });
    expect(decider(etat(2), null, null)).toMatchObject({ faire: "ouvrir" });
  });
  it("met à jour la même issue sans répéter le message, puis la ferme", () => {
    const ouverte = decider(etat(2), null, null) as { corps: string };
    const issue = { number: 4, title: TITRE, body: ouverte.corps };
    expect(decider(etat(3), issue, null)).toMatchObject({ faire: "mettre à jour", numero: 4, commentaire: null });
    expect(decider(etat(0), issue, null)).toMatchObject({ faire: "fermer", numero: 4 });
  });
  it("le dit quand les données ne sont pas en ligne, même si toutes les sources répondent", () => {
    const { corps } = decider(etat(0), null, null, "verifier") as { corps: string };
    expect(corps).toMatch(/le site ne les sert pas/);
    const issue = { number: 4, title: TITRE, body: corps };
    expect(decider(etat(0), issue, null, "verifier")).toMatchObject({ faire: "mettre à jour", commentaire: null });
    expect(decider(etat(0), issue, null, "")).toMatchObject({ faire: "fermer" });
  });

  it("attend que le site serve ce qui a été publié", async () => {
    const [avant, apres] = ["2027-03-08T05:20:00Z", "2027-03-11T05:20:00Z"].map((d) => ({ agenda: d, lieux: d }));
    const site = (...reponses: (object | null)[]) => vi.fn<typeof fetch>(async () => { const r = reponses.length > 1 ? reponses.shift() : reponses[0]; return r ? Response.json(r) : new Response("", { status: 404 }); });
    const attendre = vi.fn(async () => {});
    expect(await verifier(apres, { essais: 5, attendre, appeler: site(null, avant, apres) })).toBeNull();
    expect(attendre).toHaveBeenCalledTimes(2);
    expect(await verifier(apres, { essais: 3, attendre, appeler: site(avant) })).toContain("au lieu du 2027-03-11");
    expect(await verifier(avant, { essais: 1, appeler: site(apres) })).toBeNull();
  });

  it("tient une seule liste des fiches à relire, et n'écrit que pour le nouveau", () => {
    const r = (slug: string, montree?: true) => ({ slug, nom: slug, genre: "horaires" as const, motif: "affiche « a », son site dit « b »", url: "https://x.fr/é", depuis: "2027-03-08", ...(montree && { montree }) });
    const { corps } = deciderRelecture([r("un"), r("deux", true)], [], null, null) as { corps: string };
    expect(corps.indexOf("lieu/deux")).toBeLessThan(corps.indexOf("lieu/un"));
    const issue = { number: 9, title: RELECTURE, body: corps };
    expect(deciderRelecture([r("un"), r("deux", true)], [], issue, null)).toMatchObject({ faire: "mettre à jour", numero: 9, commentaire: null });
    expect(deciderRelecture([r("trois")], [], issue, null)).toMatchObject({ commentaire: null });
    expect(deciderRelecture([r("quatre", true)], [], issue, null)).toMatchObject({ commentaire: "Nouveau à relire : quatre." });
    expect(deciderRelecture([], [], issue, null)).toMatchObject({ faire: "fermer", numero: 9 });
    const beaucoup = Array.from({ length: 900 }, (_, i) => r(`un-lieu-au-nom-assez-long-${i}`));
    expect((deciderRelecture(beaucoup, [], null, null) as { corps: string }).corps.length).toBeLessThan(65_536);
  });

  it("rappelle à son échéance ce qui est tenu à la main", () => {
    const e: Echeance[] = [
      { nom: "TCL", source: null, fichier: "p", ids: ["tcl"], chaque_annee: ["01-01", "09-01"] },
      { nom: "Fourvière", source: null, le: "2027-03-01" },
    ];
    const noms = (jour: string, verifie_le = "2026-12-24") => echues(e, () => [{ id: "tcl", verifie_le }, { id: "autre", verifie_le: "2020-01-01" }], jour).map((x) => [x.nom, x.depuis]);
    expect(noms("2026-12-31")).toEqual([]);
    expect(noms("2027-01-04")).toEqual([["TCL", "2027-01-01"]]);
    expect(noms("2027-08-31", "2027-01-05")).toEqual([["Fourvière", "2027-03-01"]]);
    expect(noms("2027-09-01", "2027-01-05")).toContainEqual(["TCL", "2027-09-01"]);
    const reel = JSON.parse(readFileSync(new URL("../data/suivi/echeances.json", import.meta.url), "utf-8")) as Echeance[];
    const lireFiches = (nom: string) => JSON.parse(readFileSync(new URL(`../data/${nom}`, import.meta.url), "utf-8")) as { id: string }[];
    for (const { nom, fichier, ids, chaque_annee, le } of reel) {
      expect([nom, Boolean(le) !== Boolean(fichier && chaque_annee?.length)]).toEqual([nom, true]);
      if (fichier) expect([nom, (ids ?? []).filter((id) => !lireFiches(fichier).some((f) => f.id === id))]).toEqual([nom, []]);
    }
  });

  it("neutralise le texte d'erreur d'un site", () => {
    const { corps } = decider(etat(2, "@quelquun `x` | <script>"), null, null) as { corps: string };
    expect(corps).not.toMatch(/@quelquun|<script>/);
  });
});

// The weekly collection (COLLECTE=1) must not be stopped by a new pair: it is for the next person who edits the code.
