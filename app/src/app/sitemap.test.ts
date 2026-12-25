import { expect, it } from "vitest";
import { getEvents } from "@/lib/data/events";
import { getGuide } from "@/lib/data/guide";
import { isBare } from "@/lib/guide/kinds";
import { latestSource } from "@/lib/guide/line";
import sitemap from "./sitemap";

const entries = new Map((await sitemap()).map((p) => [new URL(p.url).pathname, p]));

it("dates a place by its sources, never by the day the file was built", () => {
  expect(latestSource({ sources: [{ nom: "a", url: "", date: "2023-07-12" }, { nom: "b", url: "", date: null }] })).toBe("2023-07-12");
  expect(latestSource({ sources: [{ nom: "a", url: "", date: null }] })).toBeNull();
  for (const l of getGuide().filter((l) => !isBare(l)))
    expect(entries.get(`/fr/lieu/${l.slug}`)?.lastModified).toBe(latestSource(l) ?? undefined);
});

it("offers what can be read, in both languages, and leaves the bare records out", async () => {
  const bare = getGuide().filter(isBare);
  expect(bare.length).toBeGreaterThan(0);
  for (const { slug } of bare) expect(entries.has(`/fr/lieu/${slug}`), slug).toBe(false);
  for (const { id } of await getEvents()) expect(entries.has(`/en/evenement/${encodeURIComponent(id)}`), id).toBe(true);
  for (const path of ["/soiree", "/photos", "/guide", "/guide/bouchon", "/guide/cocktails/1er"]) {
    for (const lang of ["fr", "en"]) {
      const { languages } = entries.get(`/${lang}${path}`)!.alternates!;
      expect(Object.keys(languages!)).toEqual(["fr", "en"]);
    }
  }
});
