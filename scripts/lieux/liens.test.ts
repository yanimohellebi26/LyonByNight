import { describe, expect, it } from "vitest";
import { Refus, type ClientPages } from "../agenda/client";
import { FERMETURE, aRelire, juger, lireLien, lisibleParRobot, suivre, type CibleLien } from "./liens";

const ZINC: CibleLien = { nom: "Le Zinc", adresse: "12 rue Mercière, 69002 Lyon", telephone: "+33 4 78 00 00 01", genre: "bar", site: "https://www.lezinc-lyon.fr/" };
const page = (url: string, titre: string, corps = "") => ({ url, html: `<html><head><title>${titre}</title></head><body><h1>${titre}</h1>${corps}</body></html>` });
const avis = (url: string, titre: string, corps = "", cible = ZINC, acceptes: string[] = []) => juger(page(url, titre, corps), cible, new Set(acceptes));
const long = "Des mots qui ne disent rien de particulier. ".repeat(40);

describe("le lien d'un lieu", () => {
  it("garde le site du lieu, où qu'il ait déménagé", () => {
    for (const [url, titre, corps, site] of [
      ["https://www.lezinc-lyon.fr/", "Accueil", "12 rue Mercière 69002 Lyon"],
      ["https://www.lezinc.com/", "Accueil", ""],
      ["https://groupe-martin.fr/zinc", "Le Zinc, bar à Lyon", ""],
      ["https://groupe-martin.fr/", "Nos adresses", "12 rue Mercière, 69002 Lyon. Tél. 04 78 00 00 01"],
      ["https://www.instagram.com/le_zinc_lyon/", "Instagram", ""],
      ["https://daniel.fr/", "Accueil", "", "https://chez-daniel.fr/"],
    ])
      expect([url, avis(url, titre, corps, site ? { ...ZINC, nom: "La Table", site } : ZINC).motif]).toEqual([url, null]);
  });

  it("masque un renvoi vers un domaine qui n'est pas le sien, sauf s'il a été accepté", () => {
    expect(avis("https://www.autre-brasserie.fr/", "Autre brasserie", "14 rue Mercière 69002 Lyon")).toEqual({ motif: "ailleurs", detail: "www.autre-brasserie.fr" });
    expect(avis("https://messes.info/", "Horaires des messes", "", ZINC, ["messes.info"]).motif).toBeNull();
    expect(avis("https://www.instagram.com/une-autre/", "Instagram").motif).toBe("ailleurs");
  });

  it("reconnaît les jeux d'argent, la pornographie, les domaines à vendre et les comptes suspendus", () => {
    const ici = ZINC.site;
    expect(avis(ici, "Casino en ligne fiable 2026", "bonus de bienvenue, machines à sous, free spins").motif).toBe("jeux");
    expect(avis(ici, "สล็อตเว็บตรง Gacor", "สล็อต maxwin rtp").motif).toBe("jeux");
    expect(avis(ici, "Phim sex hay", "phim sex, xnxx, hentai").motif).toBe("adulte");
    for (const corps of ["This domain is for sale", "Ce nom de domaine est en vente", "Diese Domain ist bereits registriert"]) expect(avis(ici, "lezinc", corps).motif).toBe("a-vendre");
    expect(avis("https://nicsell.com/fr/domain/lezinc-lyon.fr", "Enchérir").motif).toBe("a-vendre");
    expect(avis(`${ici}cgi-sys/suspendedpage.cgi`, "Account Suspended").motif).toBe("suspendu");
  });

  it("ne confond pas un bar à jeux, une soirée poker ou un vrai casino avec un site de paris", () => {
    expect(avis(ZINC.site, "Le Zinc, bar à jeux", "Flipper, jackpot, soirée poker le mardi. 12 rue Mercière").motif).toBeNull();
    expect(avis(ZINC.site, "Le Zinc", "Nous diffusons les matchs. Les paris sportifs sont interdits aux mineurs. 12 rue Mercière").motif).toBeNull();
    const casino = { ...ZINC, nom: "Grand Casino de Lyon", site: "https://casino-lyon.fr/" };
    expect(avis(casino.site, "Casino : machines à sous, blackjack", "jackpot, blackjack, tours gratuits, bonus de bienvenue", casino)).toEqual({ motif: null });
  });

  it("met en relecture, sans masquer, un site piraté, vide, ou qui ne parle plus du lieu", () => {
    const pirate = avis(ZINC.site, "Le Zinc", "12 rue Mercière. casino en ligne, free spins, gacor, blackjack, paris sportifs");
    expect([pirate.motif, pirate.doute]).toEqual([null, expect.stringContaining("jeux d'argent")]);
    expect(avis(ZINC.site, "Welcome to nginx!").doute).toMatch(/vide/);
    expect(avis(ZINC.site, "Le Zinc", "12 rue Mercière. Le Zinc a définitivement fermé ses portes le 31 juillet").doute).toBe(FERMETURE);
    expect(avis(ZINC.site, "Le monde du cheval", long).doute).toMatch(/ne parle plus/);
    expect(avis(ZINC.site, "Zinc, 40 bars en France", long).doute).toBeUndefined();
  });
});

describe("la lecture d'un lien", () => {
  const client = (erreur: Error): Pick<ClientPages, "page"> => ({ page: () => Promise.reject(erreur) });
  const lire = (erreur: Error, absent = true) => lireLien(client(erreur), ZINC, new Set(), async () => absent);
  const reseau = (code: string) => new Error("fetch failed", { cause: { code, hostname: "www.lezinc-lyon.fr" } });

  it("ne tire rien d'un refus ni d'une panne", async () => {
    for (const erreur of [new Refus("réponse 403"), new Refus("réponse 429"), new Refus("robots.txt interdit /"), new Error("réponse 503"), reseau("ECONNREFUSED"), reseau("EAI_AGAIN")]) expect(await lire(erreur)).toBeNull();
    expect(await lire(reseau("ENOTFOUND"), false)).toBeNull();
  });

  it("dit la page introuvable, le domaine disparu, ou l'adresse étrangère qui répond mal", async () => {
    expect((await lire(new Refus("réponse 404")))?.motif).toBe("introuvable");
    expect((await lire(reseau("ENOTFOUND")))?.motif).toBe("disparu");
    expect((await lire(Object.assign(new Error("pas une page"), { url: "https://tafsir.store/" })))?.motif).toBe("ailleurs");
    expect((await lire(reseau("CERT_HAS_EXPIRED")))?.doute).toMatch(/certificat/);
  });

  it("attend une seconde lecture avant de croire une panne, et rend le lien dès qu'il revient", () => {
    const u = ZINC.site;
    const premier = suivre(u, undefined, { motif: "disparu" }, "2027-01-04");
    expect(premier.masque).toBeUndefined();
    expect([aRelire(u, premier, "2027-01-07"), aRelire(u, premier, "2027-01-11")]).toEqual([false, true]);
    expect(suivre(u, premier, { motif: "disparu" }, "2027-01-05").masque).toBeUndefined();
    const second = suivre(u, premier, { motif: "disparu" }, "2027-01-11");
    expect(second).toMatchObject({ masque: true, depuis: "2027-01-04" });
    // A hidden link is read every week too: a site that comes back is shown again without waiting a month.
    expect([aRelire(u, second, "2027-01-14"), aRelire(u, second, "2027-01-18")]).toEqual([false, true]);
    // An outage of the day after neither hides nor shows.
    expect(suivre(u, second, null, "2027-02-08").masque).toBe(true);
    expect(suivre(u, premier, null, "2027-01-11").masque).toBeUndefined();
    expect(suivre(u, second, { motif: null }, "2027-02-08").masque).toBeUndefined();
    expect(suivre(u, undefined, { motif: "jeux" }, "2027-01-04").masque).toBe(true);
    // Another address was written in the record: everything starts again.
    expect([aRelire("https://autre.fr/", second, "2027-01-12"), suivre("https://autre.fr/", second, null, "2027-01-12").masque]).toEqual([true, undefined]);
  });

  it("ne lit ni plateforme, ni adresse électronique, ni site écarté du projet", () => {
    expect([ZINC.site, "https://www.facebook.com/zinc", "https://zinc@gmail.com", "https://www.ninkasi.fr/", "ftp://zinc.fr", null].map(lisibleParRobot)).toEqual([true, false, false, false, false, false]);
  });
});
