import { describe, expect, it } from "vitest";
import { faultsOf, promptVersion, shown, takes, type Fault, type Recording } from "@/lib/chat/eval/redaction";

const all = takes();
const current = all.find((t) => t.consigne === promptVersion());

describe("checks on a written answer", () => {
  const base: Recording = {
    demande: "un bar",
    langue: "fr",
    refs: [
      { mark: "id:a", name: "Le Sucre" },
      { mark: "id:b", name: "Le Bar", closed: true },
      { mark: "id:c", name: "Chez Nous", unknown: ["prix"] },
    ],
    unread: [],
    etapes: [],
    fallback: "",
    reponse: "",
  };
  it.each<[string, Partial<Recording>, Fault[]]>([
    ["Voici un bar pour ce soir.\n\n[id:a] **Le Sucre** : une salle au bord de la Saône.", {}, []],
    ["Voici un bar.\n\n[id:x] **Chez Bob** : des bières.", {}, ["identifiant inventé"]],
    ["Here is a bar for you tonight, and it is close to the river.", {}, ["autre langue"]],
    ["Voici un bar.\n\n[id:b] **Le Bar** : ouvert jusqu'à 1 h.", {}, ["lieu fermé dit ouvert"]],
    ["Voici un bar.\n\n[id:b] **Le Bar** : fermé ce soir, ouvert demain.", {}, []],
    ["Voici un bar.\n\n[id:c] **Chez Nous** : des prix bas.", {}, ["critère inconnu passé sous silence"]],
    ["Voici un bar.\n\n[id:c] **Chez Nous** : son prix est à vérifier.", {}, []],
    ["Voici un bar.\n\n[id:a] **Le Sucre** : une salle.", { unread: ["aquarium"] }, ["critère inconnu passé sous silence"]],
    ["Voici la soirée.\n\n[id:a] **Le Sucre** : une salle.", { etapes: ["id:a", "id:b"] }, ["étape oubliée"]],
    ["Ce bar a 4,5/5 dans le contexte.", {}, ["note ou avis donné", "parle de sa consigne"]],
  ])("%s", (answer, more, faults) => {
    expect(faultsOf({ ...base, ...more }, answer)).toEqual(faults);
  });
});

describe("recorded answers", () => {
  it("are free of invented places once shown, whatever the model wrote", () => {
    const recordings = all.flatMap((t) => t.reponses);
    const count = (read: (r: Recording) => string) => recordings.filter((r) => faultsOf(r, read(r)).includes("identifiant inventé")).length;
    expect(count((r) => r.reponse)).toBeGreaterThan(0);
    expect(count(shown)).toBe(0);
  });

  it("keep the answers that were right as they are", () => {
    for (const r of all.flatMap((t) => t.reponses)) {
      if (!faultsOf(r, r.reponse).includes("identifiant inventé")) expect(shown(r).replace(/\s+/g, " "), r.demande).toBe(r.reponse.trim().replace(/\s+/g, " "));
    }
  });

  // Skipped until answers are recorded with the rules of today: npm run eval:redaction (billed).
  it.skipIf(!current)("have no fault with the rules of today", () => {
    const faulty = current!.reponses.map((r) => [r.demande, faultsOf(r, shown(r))] as const).filter(([, faults]) => faults.length > 0);
    expect(faulty).toEqual([]);
  });
});
