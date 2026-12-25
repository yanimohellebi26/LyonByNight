import { describe, expect, it } from "vitest";
import { hasRefusedLink, morceaux, shortenMaps } from "./liens";
import { creationSchema, messageSchema } from "./schema";

const links = (text: string) => morceaux(text).flatMap((p) => (p.href ? [p.href] : []));

describe("links in a message", () => {
  it("lets a map, music and a shared pot through, with the site's name", () => {
    for (const address of [
      "https://maps.app.goo.gl/AbC123xyz",
      "https://www.google.com/maps/place/Parc+de+la+T%C3%AAte+d'Or/@45.7,4.8,15z",
      "https://open.spotify.com/playlist/37i9dQZF1DX?si=abc",
      "https://youtu.be/dQw4w9WgXcQ",
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      "https://www.leetchi.com/fr/c/anniversaire-lea",
    ]) {
      expect(hasRefusedLink(`On se retrouve là : ${address}.`), address).toBe(false);
      expect(links(`On se retrouve là : ${address}.`), address).toEqual([new URL(address).href]);
    }
    expect(morceaux("Ici (https://youtu.be/abc), à 20 h").map((p) => p.texte)).toEqual(["Ici (", "https://youtu.be/abc", "), à 20 h"]);
    expect(morceaux("Sans lien")).toEqual([{ texte: "Sans lien" }]);
  });

  it("refuses everything else, disguises included", () => {
    for (const address of [
      "https://mal.test/x",
      "http://open.spotify.com/x",
      "javascript:alert(1)",
      "https://open.spotify.com.mal.test/x",
      "https://xopen.spotify.com/x",
      "https://open.spotify.com@mal.test/x",
      "https://user:pass@open.spotify.com/x",
      "https://open.spotify.com:8443/x",
      "https://оpen.spotify.com/x", // a Cyrillic o
      "https://www.google.com/url?q=https://mal.test",
      "https://www.google.com/mapsx/url?q=https://mal.test",
      "https://www.google.com/maps/../url?q=https://mal.test",
      "https://www.youtube.com/redirect?q=https://mal.test",
      "https://constructor/x",
      "data:text/html,<script>",
      "www.mal.test",
      "mal.com",
    ]) {
      expect(hasRefusedLink(`Regarde ${address}`), address).toBe(true);
      expect(links(address), address).toEqual([]);
    }
    expect(hasRefusedLink("https://youtu.be/a https://youtu.be/b https://youtu.be/c https://youtu.be/d")).toBe(true);
    expect(hasRefusedLink("https://youtu.be/a et mal.com")).toBe(true);
  });

  it("keeps a map pasted from the address bar short enough to be sent whole", () => {
    const long = `https://www.google.com/maps/place/Parc+Blandan/@45.744,4.853,17z/data=!3m1!4b1${"!4m6!3m5!1s0x47f4".repeat(20)}?entry=ttu`;
    const auteur = crypto.randomUUID();
    expect(shortenMaps(`Là ${long} !`)).toBe("Là https://www.google.com/maps/place/Parc+Blandan/@45.744,4.853,17z !");
    expect(messageSchema.parse({ auteur, texte: long }).texte.length).toBeLessThan(100);
  });

  it("never lets one in a title, a name or a place", () => {
    const address = "https://youtu.be/abc";
    const base = { titre: "Soirée", prenom: "Inès", heure: null, dates: ["2027-01-02"], lieux: [] };
    expect(creationSchema.safeParse({ ...base, mot: address }).success).toBe(true);
    for (const over of [{ titre: address }, { prenom: "youtu.be/a" }, { lieux: [{ nom: address }] }]) {
      expect(creationSchema.safeParse({ ...base, ...over }).success, JSON.stringify(over)).toBe(false);
    }
  });
});
