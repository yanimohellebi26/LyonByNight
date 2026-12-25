import { afterEach, describe, expect, it, vi } from "vitest";
import { createSupabaseStore } from "./store-supabase";

const [tom, lea] = ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222"];
const person = (id: string, prenom: string) => ({ id, prenom, cle_hash: "h", reponse: "oui", vote_dates: [], vote_lieux: [] });
const line = { nom: "Pain", centimes: 200 };
const saved = (id: string, articles: unknown[]) => ({ id, payeur: tom, libelle: "Courses", centimes: 200, articles });

/** The tables of migration 012, as PostgREST answers. */
describe("expenses in the database", () => {
  afterEach(() => vi.unstubAllGlobals());

  function stub(answer: unknown) {
    const calls: { method: string; url: URL; body: unknown }[] = [];
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init: RequestInit = {}) => {
      calls.push({ method: init.method ?? "GET", url: new URL(String(input)), body: init.body ? JSON.parse(String(init.body)) : null });
      return new Response(JSON.stringify(answer), { status: 200, headers: { "content-type": "application/json" } });
    });
    return { calls, store: createSupabaseStore("https://base.test", "cle") };
  }

  it("writes who shares in a column that exists, and reads it back", async () => {
    const { calls, store } = stub([]);
    const depense = { id: "d1", payeurId: tom, libelle: "Courses", centimes: 200, articles: [line], pour: [tom, lea], hors: [], remboursement: false };
    await store.addDepense("code", depense);
    await store.updateDepense("code", { ...depense, pour: [lea], hors: [tom] });
    await store.updateParticipant("code", tom, { cleHash: "neuf" });
    const [insert, update, key] = calls;
    expect(Object.keys(insert.body as object).sort()).toEqual(["articles", "centimes", "id", "libelle", "payeur", "sortie"]);
    expect(update).toMatchObject({ method: "PATCH", body: { articles: [line, { pour: [lea.slice(0, 12)], hors: [tom.slice(0, 12)] }] } });
    expect(update.url.search).toContain("id=eq.d1");
    expect(key.body).toEqual({ cle_hash: "neuf" });

    const row = {
      code: "code",
      sorties_participants: [person(tom, "Tom"), person(lea, "Léa")],
      sorties_messages: [],
      sorties_apports: [],
      sorties_depenses: [saved("d1", (insert.body as { articles: unknown[] }).articles), saved("ancienne", [line])],
    };
    const read = await stub([row]).store.get("code");
    expect(read?.depenses[0]).toEqual(depense);
    expect(read?.depenses[1]).toMatchObject({ articles: [line], pour: null, remboursement: false });
  });
});
