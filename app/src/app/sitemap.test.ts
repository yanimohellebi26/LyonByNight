import { expect, it } from "vitest";
import { getGuide } from "@/lib/data/guide";
import { latestSource } from "@/lib/guide/line";
import sitemap from "./sitemap";

it("dates a place by its sources, never by the day the file was built", () => {
  expect(latestSource({ sources: [{ nom: "a", url: "", date: "2023-07-12" }, { nom: "b", url: "", date: null }] })).toBe("2023-07-12");
  expect(latestSource({ sources: [{ nom: "a", url: "", date: null }] })).toBeNull();
  const pages = new Map(sitemap().map((p) => [new URL(p.url).pathname, p.lastModified]));
  for (const l of getGuide()) expect(pages.get(`/fr/lieu/${l.slug}`)).toBe(latestSource(l) ?? undefined);
});
