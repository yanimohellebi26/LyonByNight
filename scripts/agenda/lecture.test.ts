import { readFileSync } from "fs";
import { join } from "path";
import { describe, expect, it } from "vitest";
import { creerClient, estPermis, reglesRobots, USER_AGENT, type Client } from "./client";
import { estFerie, parseFrDate, parseFrPeriod, parseTime, zonedToLyon } from "./dates";
import { lireIcs } from "./lecteurs/ics";
import { lireJsonLd } from "./lecteurs/json-ld";
import { lireOpenAgenda } from "./lecteurs/openagenda";
import { lireOuvertures } from "./lecteurs/ouvertures";
import { datesRegulieres, lireAssociations } from "./sources/associations";
import { crous } from "./sources/crous";
import * as lyonFr from "./sources/lyon-fr";
import { clefDeVoute, liensPaddy, lireRayonne, petitSalon } from "./sources/soirees";
import * as visiterLyon from "./sources/visiter-lyon";
import type { Contexte } from "./types";

/** Saved answers of the sources: no test goes out to the network. */
const echantillon = (nom: string) => readFileSync(join(__dirname, "echantillons", nom), "utf-8");
const clientLocal = (nom: string): Client => ({
  texte: async () => echantillon(nom),
  json: async <T>() => JSON.parse(echantillon(nom)) as T,
});
const contexte = (client: Client): Contexte => ({
  client,
  aujourdhui: "2026-12-24",
  connu: () => undefined,
  fiches: { restantes: 0 },
});

describe("dates", () => {
  it("reads written and numeric dates, and refuses impossible ones", () => {
    expect(parseFrDate("Le vendredi 16 janvier 2027")).toBe("2027-01-16");
    expect(parseFrDate("1er février 2027")).toBe("2027-02-01");
    expect(parseFrDate("22/12/2026")).toBe("2026-12-22");
    expect(parseFrDate("31/02/2027")).toBeNull();
    expect(parseFrDate("bientôt")).toBeNull();
  });

  it("reads both ends of a period, across the new year too", () => {
    expect(parseFrPeriod("Du 22 au 31 décembre 2026")).toEqual({ du: "2026-12-22", au: "2026-12-31" });
    expect(parseFrPeriod("Du 30 décembre 2026 au 2 janvier 2027")).toEqual({ du: "2026-12-30", au: "2027-01-02" });
    expect(parseFrPeriod("Du 03/12/2026 au 24/12/2026")).toEqual({ du: "2026-12-03", au: "2026-12-24" });
    expect(parseFrPeriod("Le 16/01/2027")).toEqual({ du: "2027-01-16", au: "2027-01-16" });
  });

  it("reads start times, not durations nor nonsense", () => {
    expect(parseTime("20h30 - 23h")).toBe("20:30");
    expect(parseTime("9:15")).toBe("09:15");
    expect(parseTime("Durée : 1h30")).toBeNull();
    expect(parseTime("semaine de 35h")).toBeNull();
  });

  it("turns another time zone into Lyon time", () => {
    expect(zonedToLyon("2027-01-10T18:00:00", "Europe/London")).toEqual({ date: "2027-01-10", time: "19:00" });
    // New York changes its clocks two weeks before Lyon.
    expect(zonedToLyon("2027-03-20T18:30:00", "America/New_York")).toEqual({ date: "2027-03-20", time: "23:30" });
  });
});

describe("ICS", () => {
  const lus = lireIcs(echantillon("recurrences.ics"), { du: "2027-03-16", au: "2027-04-30" });

  it("unfolds a weekly rule in Lyon time over the clock change, without the excluded date", () => {
    expect(lus.filter((e) => /mardi/.test(e.titre)).map((e) => [e.date, e.debut, e.fin])).toEqual([
      ["2027-03-16", "19:00", "21:00"],
      ["2027-03-30", "19:00", "21:00"],
      ["2027-04-07", "18:30", "20:00"], // moved to the Wednesday
      ["2027-04-13", "19:00", "21:00"],
    ]);
  });

  it("reads escaped commas, folded lines and positions", () => {
    expect(lus[0]).toMatchObject({
      titre: "Atelier du mardi, ouvert à tous",
      lieu: "Maison pour tous / Salle des Rancy, 249 rue Vendôme, LYON, 69003, France",
      coordonnees: { lat: 45.755975, lng: 4.847774 },
    });
  });

  it("converts universal time and other zones, and gives no time to a whole day", () => {
    const quand = (titre: RegExp) => lus.filter((e) => titre.test(e.titre)).map((e) => [e.date, e.debut]);
    expect(quand(/universel/)).toEqual([["2027-04-01", "19:00"]]);
    expect(quand(/Nuit/)).toEqual([["2027-04-02", "00:30"]]);
    expect(quand(/entière/)).toEqual([["2027-04-02", ""]]);
    expect(quand(/Londres/)).toEqual([["2027-04-03", "19:00"]]);
  });

  it("drops what is cancelled or past, and refuses a page that is no calendar", () => {
    expect(lus.some((e) => /Annulé|passé/.test(e.titre))).toBe(false);
    expect(() => lireIcs("<html>Maintenance</html>", { du: "2027-01-01", au: "2027-12-31" })).toThrow();
  });
});

describe("OpenAgenda", () => {
  it("reads sessions, joins those cut at midnight, and turns opening hours into a period", async () => {
    const lus = await lireOpenAgenda(clientLocal("openagenda.json"), 1, "2026-12-24");
    expect(lus.map((e) => [e.titre, e.seances ?? [e.du, e.au]])).toEqual([
      [
        "Les cabarets utopiques et fantasques du theatrum mundi",
        [
          { date: "2026-12-31", heure_debut: "17:00", heure_fin: "18:30" },
          { date: "2026-12-31", heure_debut: "21:00", heure_fin: "22:30" },
        ],
      ],
      ["PITCH TA THÈSE", [{ date: "2027-02-10", heure_debut: "12:12", heure_fin: "13:30" }]],
      ["! Soirée Panique !!", [{ date: "2027-01-15", heure_debut: "20:30", heure_fin: "00:30" }]],
      ["Play Time, la soirée jeux des 12-17 ans : Soirée Loup-Garou", [{ date: "2027-02-26", heure_debut: "18:00", heure_fin: "20:00" }]],
      [expect.stringContaining("Bérénice Nouvel"), ["2027-02-12", expect.stringMatching(/^2027-0[34]/)]],
    ]);
    expect(lus[1].mots).toContain("conférence");
  });

  it("leaves out what is not under the open licence, cancelled or online", async () => {
    const { events } = JSON.parse(echantillon("openagenda.json"));
    const change = (over: object): Client => ({ texte: async () => "", json: async <T>() => ({ events: [{ ...events[0], ...over }] }) as T });
    for (const over of [{ rights: null }, { status: 6 }, { attendanceMode: 2 }]) {
      expect(await lireOpenAgenda(change(over), 1, "2026-12-24")).toEqual([]);
    }
  });
});

describe("WordPress", () => {
  it("reads the Crous agenda: the series address, the free classes, no text kept", async () => {
    const lus = await crous.lire(contexte(clientLocal("crous.json")));
    expect(lus[0]).toEqual({
      titre: "Freesport Yoga",
      url: "https://www.crous-lyon.fr/evenement/freesport-yoga/",
      seances: [{ date: "2026-12-26", heure_debut: "10:30", heure_fin: "12:30" }],
      lieu_nom: "Résidence Françoise Barré-Sinoussi",
      adresse: "15 rue Guillaume Paradin",
      code_postal: "69008",
      ville: "Lyon",
      prix: "Gratuit",
      mots: ["Activités sportives"],
    });
  });
});

describe("pages", () => {
  it("lyon.fr: card without a date ignored, label taken off the hall", () => {
    expect(lyonFr.lireListe(echantillon("lyon-fr-liste.html"))).toEqual([
      {
        titre: "Nouvel An à Prague",
        url: "https://www.lyon.fr/evenement/concert/nouvel-prague",
        du: "2026-12-30",
        au: "2027-01-02",
        lieu_nom: "Auditorium - Orchestre national de Lyon",
        mots: ["Concert"],
      },
    ]);
  });

  it("lyon.fr: address and price of an event's page", () => {
    const fiche = lyonFr.lireFiche(echantillon("lyon-fr-fiche.html"));
    expect(fiche).toMatchObject({ adresse: "4 rue Charles Dullin", code_postal: "69002", ville: "Lyon" });
    expect(fiche.prix).toContain("de 8 € à 42 €");
  });

  it("visiterlyon.com: list, year-round market left out, then the page of one event", () => {
    const [debargue, muse, ...reste] = visiterLyon.lireListe(echantillon("visiter-lyon-liste.html"));
    expect(reste).toEqual([]);
    expect(muse).toMatchObject({ titre: "Muse", du: "2027-01-16", au: "2027-01-17", code_postal: "69150" });
    expect(debargue).toMatchObject({ code_postal: "69003", ville: "Lyon", seances: [{ date: "2027-01-22", heure_debut: "" }] });
    expect(visiterLyon.lireFiche(echantillon("visiter-lyon-fiche.html"), debargue)).toMatchObject({
      lieu_nom: "Auditorium de Lyon - Orchestre national de Lyon (ONL)",
      prix: "De 10 à 44 €.",
      seances: [{ date: "2027-01-22", heure_debut: "20:00" }],
    });
  });

  it("schema.org: an event inside a list, with its offer; a broken block is skipped", () => {
    const html = `<script type="application/ld+json">{oups</script>
      <script type="application/ld+json">{"@type":"ItemList","itemListElement":[{"item":{"@type":"MusicEvent","name":"Jam",
      "startDate":"2027-01-05T19:00","location":{"name":"Le Rhizome","address":"Lyon"},"offers":{"price":5}}}]}</script>`;
    expect(lireJsonLd(html)).toEqual([
      { titre: "Jam", debut: "2027-01-05T19:00", fin: "", url: "", lieu_nom: "Le Rhizome", adresse: "Lyon", code_postal: "", ville: "", prix: "5 €" },
    ]);
  });
});

describe("associations", () => {
  it("gives the agenda the announced dates, and the regular ones whose rhythm is stated", () => {
    const quoi = { fr: "Concert de printemps", en: "" };
    const base = {
      id: "x", nom: "Chœur Test", theme: "culture", description: quoi, ouvert_a_tous: true, site: null, instagram: null,
      source: "https://exemple.org", verifie_le: "2026-12-24",
    } as const;
    const lus = lireAssociations([
      { ...base, rendez_vous: [{ quoi, dates: ["2027-04-02"], gratuit: true }, { quoi, jours: [2] }] },
    ], "2027-01-28");
    expect(lus.map((e) => [e.titre, e.seances, e.prix])).toEqual([
      ["Concert de printemps, Chœur Test", [{ date: "2027-04-02", heure_debut: "", heure_fin: undefined }], "Gratuit"],
    ]);

    // Every Tuesday, until the holidays of February 13th; none in between, then it starts again.
    const mardi = { quoi: { fr: "Répétition", en: "" }, jours: [2], frequence: "semaine" } as const;
    const [regulier] = lireAssociations([{ ...base, rendez_vous: [mardi] }], "2027-01-28");
    expect(regulier).toMatchObject({ titre: "Répétition, Chœur Test", url: "https://exemple.org", regulier: { frequence: "semaine", jours: [2] } });
    expect(regulier.seances?.map((x) => x.date)).toEqual(["2027-02-02", "2027-02-09", "2027-03-02", "2027-03-09", "2027-03-16", "2027-03-23"]);
    expect(datesRegulieres({ ...mardi, frequence: "mois", semaines: [1] }, "2027-01-28")).toEqual(["2027-02-02", "2027-03-02"]);
    // A site that asks for an agreement is not relayed.
    expect(lireAssociations([{ ...base, source: "https://www.mjcjeanmace.com/", rendez_vous: [mardi] }], "2027-01-28")).toEqual([]);
  });
});

describe("nights out", () => {
  const pages = (parUrl: Record<string, string>): Client => ({
    texte: async (url) => parUrl[url] ?? Promise.reject(new Error(url)),
    json: async () => Promise.reject(new Error("json")),
  });
  const ld = (o: object) => `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", ...o })}</script>`;
  const nuit = "https://www.lpslyon.fr/programmation/une-nuit/";
  const club = pages({
    "https://www.lpslyon.fr/programmation/": ld({ "@type": "ItemList", itemListElement: [{ "@type": "ListItem", position: 1, url: nuit, name: "UNE NUIT" }] }),
    [nuit]: ld({
      "@type": "MusicEvent", name: "UNE NUIT", startDate: "2026-12-26T23:30:00+01:00", endDate: "2026-12-27T06:30:00+01:00",
      location: { name: "Le Petit Salon", address: { streetAddress: "3 rue de Cronstadt", postalCode: "69007", addressLocality: "Lyon" } },
    }),
  });

  it("reads the club's own programme, a page per night, within the budget", async () => {
    const [lu] = await petitSalon.lire({ ...contexte(club), fiches: { restantes: 5 } });
    expect(lu).toMatchObject({ titre: "UNE NUIT", type: "dj_set", url: nuit, lu_le: "2026-12-24", seances: [{ date: "2026-12-26", heure_debut: "23:30", heure_fin: "06:30" }] });
    expect(await petitSalon.lire(contexte(club))).toEqual([]);
  });

  it("takes the time out of the titles of the jazz club", async () => {
    const page = ld({ "@type": "Event", name: "17h30 – THE SESSION", url: "https://www.laclefdevoute.fr/x/", startDate: "2027-01-08T17:30:00+01:00" });
    const lus = await clefDeVoute.lire(contexte(pages({ "https://www.laclefdevoute.fr/concerts-de-jazz-a-lyon/": page })));
    expect(lus).toMatchObject([{ titre: "THE SESSION", type: "concert", seances: [{ date: "2027-01-08", heure_debut: "17:30" }] }]);
  });

  it("finds the year the hall never writes, and tells a club night from a concert and a market", () => {
    const carte = (titre: string, jour: string, heures: string) =>
      `<div class="evenement-card"><div class="evenement-card-tax"><a>Musique</a></div><a href="https://larayonne.org/e/" class="evenement-card-title">${titre}</a><div class="evenement-card-date">${jour}</div><div class="evenement-card-horaire">${heures}</div></div>`;
    const html =
      carte("[NIGHT CLUB] NYE", "jeu. 31 décembre", "22h > 10h") +
      carte("[NIGHT CLUB] 23:59", "du ven. 19 février au sam. 20 février", "23h30 > 05h") +
      carte("ORDEN OGAN", "mer. 20 janvier", "à partir de 18h") +
      carte("VINYL POP MARKET #9", "dim. 31 janvier", "10h > 18h");
    expect(lireRayonne(html, "2026-12-24").map((e) => [e.titre, e.type, e.seances?.[0]])).toEqual([
      ["NYE", "dj_set", { date: "2026-12-31", heure_debut: "22:00", heure_fin: "10:00" }],
      ["23:59", "dj_set", { date: "2027-02-19", heure_debut: "23:30", heure_fin: "05:00" }],
      ["ORDEN OGAN", "concert", { date: "2027-01-20", heure_debut: "18:00" }],
      ["VINYL POP MARKET #9", undefined, { date: "2027-01-31", heure_debut: "10:00", heure_fin: "18:00" }],
    ]);
  });

  it("leaves out the matches a pub shows on its screens", () => {
    const html = `<ul><li class="match-feed-item"><a href="/fr/events/lou">LOU</a></li></ul><article class="event-card"><a href="/fr/events/quiz">Quiz</a></article>`;
    expect(liensPaddy(html)).toEqual(["https://paddyscorner.com/fr/events/quiz"]);
  });
});

describe("network", () => {
  const reponses = (parChemin: Record<string, () => Response>) => {
    const appels: { url: string; agent: string }[] = [];
    const appeler = (async (url: string, init: RequestInit) => {
      appels.push({ url, agent: (init.headers as Record<string, string>)["User-Agent"] });
      return parChemin[new URL(url).pathname]?.() ?? new Response("", { status: 404 });
    }) as unknown as typeof fetch;
    return { appels, client: creerClient({ fetch: appeler, attendre: async () => {} }) };
  };

  it("reads robots.txt first, once, under a name that identifies nobody", async () => {
    const { appels, client } = reponses({ "/a": () => new Response("A"), "/b": () => new Response("B") });
    expect(await Promise.all([client.texte("https://x.fr/a"), client.texte("https://x.fr/b")])).toEqual(["A", "B"]);
    expect(appels.map((a) => a.url)).toEqual(["https://x.fr/robots.txt", "https://x.fr/a", "https://x.fr/b"]);
    expect(new Set(appels.map((a) => a.agent))).toEqual(new Set([USER_AGENT]));
    expect(USER_AGENT).not.toMatch(/@|mozilla/i);
  });

  it("does not ask for a page robots.txt closes, nor when its rules cannot be read", async () => {
    const ferme = reponses({ "/robots.txt": () => new Response("User-agent: *\nDisallow: /a") });
    await expect(ferme.client.texte("https://x.fr/a")).rejects.toThrow(/robots/);
    const muet = reponses({ "/robots.txt": () => new Response("", { status: 503 }) });
    await expect(muet.client.texte("https://x.fr/a")).rejects.toThrow(/robots/);
    expect([...ferme.appels, ...muet.appels].some((a) => a.url.endsWith("/a"))).toBe(false);
  });

  it("takes a refusal as an answer, and tries a breakdown once more", async () => {
    const refus = reponses({ "/a": () => new Response("", { status: 403 }) });
    await expect(refus.client.texte("https://x.fr/a")).rejects.toThrow("403");
    expect(refus.appels).toHaveLength(2);
    let essais = 0;
    const panne = reponses({ "/a": () => (essais++ === 0 ? new Response("", { status: 502 }) : new Response("ok")) });
    expect(await panne.client.texte("https://x.fr/a")).toBe("ok");
  });

  it("follows the longest rule of the group written for every robot", () => {
    const { regles, pause } = reglesRobots(
      "User-agent: GPTBot\nDisallow: /\n\nUser-agent: Autre\nUser-agent: *\nCrawl-delay: 4\nDisallow: /agenda/*.pdf$\nDisallow: /prive\nAllow: /prive/public"
    );
    expect(pause).toBe(4000);
    expect(["/agenda", "/agenda/x.pdf", "/agenda/x.pdf?a", "/prive/x", "/prive/public/x"].map((c) => estPermis(regles, c))).toEqual([
      true, false, true, false, true,
    ]);
  });
});

describe("opening times in words", () => {
  const lire = (texte: string) => lireOuvertures(texte)?.map((s) => `${s.date} ${s.heure_debut}`.trim()) ?? null;

  it("turns a period with days and times into sessions", () => {
    expect(lire("Du 21/01 au 27/01/2027 le mardi et jeudi de 19h30 à 20h30. Le samedi de 17h à 18h.")).toEqual([
      "2027-01-21 19:30", "2027-01-26 19:30", "2027-01-23 17:00",
    ]);
    expect(lire("Du vendredi 15 au samedi 16 janvier 2027 Horaires de représentation de 15h à 16h et de 20h à 21h.")).toEqual([
      "2027-01-15 15:00", "2027-01-15 20:00", "2027-01-16 15:00", "2027-01-16 20:00",
    ]);
    expect(lire("Du 28/12/2026 au 02/01/2027 du lundi au mercredi à partir de 20h, sauf le 29/12/2026.")).toEqual(["2026-12-28 20:00", "2026-12-30 20:00"]);
    expect(lire("Jeudi 21 janvier 2027, de 20h à 21h40. Ouverture des portes à 19h. Samedi 23 janvier 2027 à partir de 18h.")).toEqual([
      "2027-01-21 20:00", "2027-01-23 18:00",
    ]);
  });

  it("takes a start written twice for one", () => {
    expect(lire("Mardi 2 février 2027 Horaires de représentation de 19h30 à 22h. 19h30.")).toEqual(["2027-02-02 19:30"]);
    expect(lire("Mardi 2 février 2027 de 19h30 à 22h. 20h30.")).toBeNull();
  });

  it("reads the exceptions, and gives no time to a day that has two", () => {
    const [soir, ...autres] = [
      "Du 02/12/2026 au 02/01/2027, le mercredi, jeudi, vendredi et samedi de 21h à 22h25. sauf les jours fériés. Jeudi 31 décembre de 22h à 23h25.",
      "Du 12/12/2026 au 16/01/2027, le samedi de 20h à 21h. Séances supplémentaires : jeudi 31 décembre 2026 à 20h; vendredi 8 et vendredi 15 janvier 2027 à 20h.",
    ].map(lire);
    expect(soir).toContain("2026-12-30 21:00");
    expect(soir?.filter((s) => /12-31|12-25|01-01/.test(s))).toEqual(["2026-12-31"]);
    expect(autres[0]?.slice(-3)).toEqual(["2026-12-31 20:00", "2027-01-08 20:00", "2027-01-15 20:00"]);
    expect(autres[0]).toHaveLength(9);
    expect(["2027-03-29", "2027-05-06", "2027-05-17", "2026-12-25", "2027-03-28"].map(estFerie)).toEqual([true, true, true, true, false]);
  });

  it("gives up rather than guess", () => {
    for (const texte of [
      "Du 05/01 au 16/01/2027 le mardi de 20h à 21h45. Relâche le 12/01.",
      "Du 06/01 au 27/01/2027, tous les jours de 15h à 15h55. Les mercredis.",
      "Du 11/09/2026 au 14/03/2027 le lundi et mercredi de 10h30 à 18h.",
      "Du jeudi 14 au dimanche 17 janvier 2027.",
      "Dates à confirmer.",
      "Jeudi 31 décembre de 22h à 23h25.",
      "Du 02/12/2026 au 12/12/2026, le samedi à 21h. Jeudi 31 décembre à 22h.",
      "",
    ]) {
      expect(lire(texte)).toBeNull();
    }
  });
});
