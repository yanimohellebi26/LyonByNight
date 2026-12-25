import { describe, expect, it } from "vitest";
import { createGuard, type Ref } from "@/lib/chat/guard";

const refs: Ref[] = [
  { mark: "id:l3-1", name: "Le Fantôme de l'Opéra" },
  { mark: "id:apidae-SITRA2_PCU_1", name: "Musée des Beaux-Arts" },
  { mark: "event:nuit-1", name: "La Nuit du jazz" },
];
const fallback = "Voici ce que le guide propose.";

/** The answer after the guard, whatever the size of the pieces it came in. */
function pass(answer: string, given = refs) {
  const results = [1, 3, 17, answer.length].map((size) => {
    const guard = createGuard({ refs: given, fallback });
    let text = "";
    for (let i = 0; i < answer.length; i += size) text += guard.push(answer.slice(i, i + size));
    text += guard.end();
    return { text: text.replace(/ +(?=\n|$)/g, ""), removed: guard.removed() };
  });
  for (const r of results) expect(r).toEqual(results[0]);
  return results[0];
}

describe("createGuard", () => {
  it("leaves a right answer as it is", () => {
    const answer =
      "Deux idées pour ce soir :\n\n[id:l3-1] **Le Fantôme de l'Opéra** : cocktails [voir la carte], *feutré*.\n\n[event:nuit-1] **The Jazz Night** : 20:30.";
    expect(pass(answer)).toEqual({ text: answer, removed: 0 });
  });

  it("takes out a place with an id that was not given", () => {
    const { text, removed } = pass(
      "Voici :\n\n[id:l3-1] **Le Fantôme de l'Opéra** : cocktails.\n\n[id:aquarium-lyon] **Aquarium de Lyon** : des poissons.\n\nBonne soirée."
    );
    expect(text).toBe("Voici :\n\n[id:l3-1] **Le Fantôme de l'Opéra** : cocktails.\n\nBonne soirée.");
    expect(removed).toBe(1);
  });

  it("puts the id right when the name is one of those given", () => {
    expect(pass("[id:musee-beaux-arts] **Musée des Beaux-Arts** : peintures.").text).toBe(
      "[id:apidae-SITRA2_PCU_1] **Musée des Beaux-Arts** : peintures."
    );
    expect(pass("- **Musée des Beaux-Arts** : peintures.").text).toBe("- [id:apidae-SITRA2_PCU_1] **Musée des Beaux-Arts** : peintures.");
  });

  it("does not let a right id cover another place", () => {
    expect(pass("[id:l3-1] **Bar Chez Bob** : cinq étoiles.").text).toBe(fallback);
  });

  it("falls back on the guide when nothing is left", () => {
    expect(pass("Trois idées :\n\n[id:x] **Aquarium** : poissons.\n\n**Chez Bob** : bières.")).toEqual({
      text: `Trois idées :\n\n${fallback}`,
      removed: 2,
    });
  });

  it("stops a sentence at a mark that was not given", () => {
    expect(pass("Allez au Fantôme ou [id:bob] **Chez Bob** pour finir.").text).toBe(`Allez au Fantôme ou\n\n${fallback}`);
    expect(pass("Le plus calme est [id:l3-1] **Le Fantôme de l'Opéra**, au 1er.").text).toBe(
      "Le plus calme est [id:l3-1] **Le Fantôme de l'Opéra**, au 1er."
    );
  });

  it("keeps the labels of a programme and an answer without any place", () => {
    const answer = "**Étape 1**, 19 h\n\n[id:l3-1] **Le Fantôme de l'Opéra** : cocktails.";
    expect(pass(answer).text).toBe(answer);
    expect(pass("Le guide ne dit rien des taxis.")).toEqual({ text: "Le guide ne dit rien des taxis.", removed: 0 });
  });

  it("shows the first words without waiting for the end of the line", () => {
    const guard = createGuard({ refs, fallback });
    expect(guard.push("Voici deux ")).toBe("Voici deux ");
  });

  it("drops a mark cut short at the end", () => {
    expect(pass("Voici\n\n[id:l3-1] **Le Fantôme de l'Opéra** : bar.\n\nEt [id:l3").text).toBe(
      "Voici\n\n[id:l3-1] **Le Fantôme de l'Opéra** : bar.\n\nEt"
    );
  });
});
