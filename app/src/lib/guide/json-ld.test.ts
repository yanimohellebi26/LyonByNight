import { expect, it } from "vitest";
import { getLieu } from "@/lib/data/guide";
import type { Evenement } from "@/types";
import { eventJsonLd, lieuJsonLd } from "./json-ld";

const event = {
  id: "abc:1",
  titre: "Concert",
  description: "",
  date: "2027-07-02",
  heure_debut: "22:00",
  heure_fin: "03:00",
  adresse: "27 rue Burdeau, 69001 Lyon",
  zone: "1er",
  url: "https://example.org/concert",
} as Evenement;

it("sends an engine to the page of the language it reads", () => {
  const lieu = getLieu("le-sucre-club")!;
  expect(lieuJsonLd(lieu, "en").url).toMatch(/\/en\/lieu\/le-sucre-club$/);
  const data = eventJsonLd(event, null, "en");
  expect(data.url).toMatch(/\/en\/evenement\/abc%3A1$/);
  expect(data.sameAs).toBe(event.url);
});

it("does not tell engines hours that are in doubt", () => {
  const lieu = { ...getLieu("le-sucre-club")!, ouvertures: [[1200, 1380]] as const, horaires_a_verifier: false };
  expect(lieuJsonLd(lieu).openingHoursSpecification).toHaveLength(1);
  expect(lieuJsonLd({ ...lieu, horaires_a_verifier: true }).openingHoursSpecification).toBeUndefined();
});

it("ends an evening the day after, at the time of Paris", () => {
  expect(eventJsonLd(event, null)).toMatchObject({
    startDate: "2027-07-02T22:00:00+02:00",
    endDate: "2027-07-03T03:00:00+02:00",
  });
  const winter = eventJsonLd({ ...event, date: "2027-01-15", heure_fin: null } as unknown as Evenement, null);
  expect(winter.startDate).toBe("2027-01-15T22:00:00+01:00");
  expect(winter.endDate).toBeUndefined();
});

it("gives the address of the event in parts, and none that is not known", () => {
  expect(eventJsonLd(event, null).location).toMatchObject({
    address: { streetAddress: "27 rue Burdeau", postalCode: "69001", addressLocality: "Lyon" },
  });
  const bare = eventJsonLd({ ...event, adresse: null, zone: null } as unknown as Evenement, null);
  expect(JSON.parse(JSON.stringify(bare.location))).toEqual({
    "@type": "Place",
    address: { "@type": "PostalAddress", addressCountry: "FR" },
  });
});
