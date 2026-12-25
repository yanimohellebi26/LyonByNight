import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/avis-google/route";
import { getGuide } from "@/lib/data/guide";
import { fetchGoogleRating, sameName } from "./rating";

const lieu = getGuide().find((l) => l.slug === "le-sucre-club")!;
const place = {
  displayName: { text: "Le Sucre" },
  location: { latitude: lieu.coordonnees.lat, longitude: lieu.coordonnees.lng },
  rating: 4.2,
  userRatingCount: 1234,
  googleMapsUri: "https://maps.google.com/?cid=1",
};
const google = (...places: unknown[]) => vi.fn<typeof fetch>(async () => Response.json({ places }));
const ask = (ip: string) =>
  GET(new NextRequest(`http://localhost/api/avis-google?lieu=${lieu.slug}`, { headers: { "x-real-ip": ip } }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("the rating of Google Maps", () => {
  it("asks for the few fields shown, without cache", async () => {
    const request = google(place);
    expect(await fetchGoogleRating(lieu, "key", request)).toEqual({ note: 4.2, avis: 1234, url: place.googleMapsUri });
    const [url, init] = request.mock.calls[0];
    expect(url).toBe("https://places.googleapis.com/v1/places:searchText");
    expect(init?.cache).toBe("no-store");
    expect(new Headers(init?.headers).get("X-Goog-FieldMask")).toBe(
      "places.displayName,places.location,places.rating,places.userRatingCount,places.googleMapsUri"
    );
  });

  it("shows nothing rather than the rating of another place", async () => {
    expect(await fetchGoogleRating(lieu, "key", google())).toBeNull();
    expect(await fetchGoogleRating(lieu, "key", google({ ...place, rating: undefined }))).toBeNull();
    expect(
      await fetchGoogleRating(lieu, "key", google({ ...place, displayName: { text: "Le Petit Bar" } }))
    ).toBeNull();
    const away = { latitude: lieu.coordonnees.lat + 0.01, longitude: lieu.coordonnees.lng };
    expect(await fetchGoogleRating(lieu, "key", google({ ...place, location: away }))).toBeNull();
    expect(sameName("Musée des Confluences", "Confluences")).toBe(true);
    expect(sameName("Bar du Musée", "Musée de Lyon")).toBe(false);
  });
});

describe("GET /api/avis-google", () => {
  it("calls nobody without a key", async () => {
    vi.stubEnv("GOOGLE_PLACES_API_KEY", "");
    const request = google(place);
    vi.stubGlobal("fetch", request);
    expect(await (await ask("1")).json()).toEqual({ success: true, data: null });
    expect(request).not.toHaveBeenCalled();
  });

  it("is never kept on the way, and does not pass on the sixth call of a minute", async () => {
    vi.stubEnv("GOOGLE_PLACES_API_KEY", "key\r");
    const request = google(place);
    vi.stubGlobal("fetch", request);
    const first = await ask("2");
    expect(first.headers.get("Cache-Control")).toBe("no-store");
    expect((await first.json()).data.note).toBe(4.2);
    expect(new Headers(request.mock.calls[0][1]?.headers).get("X-Goog-Api-Key")).toBe("key");
    for (let i = 0; i < 4; i++) expect((await ask("2")).status).toBe(200);
    const sixth = await ask("2");
    expect([sixth.status, await sixth.json()]).toEqual([200, { success: true, data: null }]);
    expect(request).toHaveBeenCalledTimes(5);
    expect((await (await ask("3")).json()).data.note).toBe(4.2);
  });

  it("shows no rating when the quota of the key is reached, and leaves Google alone for an hour", async () => {
    vi.useFakeTimers({ now: new Date("2027-02-01T10:00:00Z"), toFake: ["Date"] });
    vi.stubEnv("GOOGLE_PLACES_API_KEY", "key");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const full = vi.fn<typeof fetch>(async () => Response.json({ error: { status: "RESOURCE_EXHAUSTED" } }, { status: 429 }));
    vi.stubGlobal("fetch", full);
    for (const ip of ["4", "5"]) {
      const response = await ask(ip);
      expect([response.status, await response.json()]).toEqual([200, { success: true, data: null }]);
    }
    expect(full).toHaveBeenCalledTimes(1);

    vi.stubGlobal("fetch", google(place));
    vi.setSystemTime(new Date("2027-02-01T11:00:01Z"));
    expect((await (await ask("6")).json()).data.note).toBe(4.2);
  });
});
