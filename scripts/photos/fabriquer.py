"""Fabrique les images webp et les crédits à partir de choix.json (sélection faite à l'œil).

python3 fabriquer.py            ne refait que les images absentes
python3 fabriquer.py slug ...   refait ces images

Une entrée « commons » donne le titre du fichier ; `cadre` = [x, y] place le recadrage (0 à 1, 0.5 = centre),
`zoom` (>= 1) resserre. Une entrée « panoramax » donne l'image 360° et l'orientation de la vue.
Une fiche absente de choix.json n'a pas de photo : c'est voulu.
"""
import io, json, os, sys
from PIL import Image, ImageOps
from commun import *
from panoramax import eclaircir, vue

ICI = os.path.dirname(os.path.abspath(__file__))
PUBLIC = os.path.join(RACINE, "app", "public")
Image.MAX_IMAGE_PIXELS = 250_000_000


def source_commons(info, largeur):
    """Vignette Commons à une taille standard, ou l'original s'il est plus petit."""
    f = os.path.join(TRAVAIL, "grand", hashlib.sha1(f"{info['url']}{largeur}".encode()).hexdigest() + ".img")
    if not os.path.exists(f):
        os.makedirs(os.path.dirname(f), exist_ok=True)
        t = next((t for t in (1280, 1920, 3840) if t >= largeur), 3840)
        u = info["url"]
        if info["l"] > t:
            u = info["mini"].rsplit("/", 1)
            u = u[0] + "/" + re.sub(r"\d+px-", f"{t}px-", u[1], count=1)
        d = telecharger(u, "fichiers", 3)
        open(f, "wb").write(d)
    return ImageOps.exif_transpose(Image.open(f)).convert("RGB")


def recadrer(im, rapport, cadre=(.5, .5), zoom=1):
    l, h = im.size
    lc, hc = (l, l / rapport) if l / h < rapport else (h * rapport, h)
    lc, hc = lc / zoom, hc / zoom
    x, y = (l - lc) * cadre[0], (h - hc) * cadre[1]
    return im.crop((round(x), round(y), round(x + lc), round(y + hc)))


def enregistrer(im, chemin, max_ko):
    os.makedirs(os.path.dirname(chemin), exist_ok=True)
    while True:
        for q in (80, 74, 68, 62, 56, 50, 44, 38):
            im.save(chemin, "WEBP", quality=q, method=6)
            if os.path.getsize(chemin) <= max_ko * 1024:
                return
        # Feuillages très détaillés : mieux vaut un peu moins de pixels qu'une image abîmée.
        im = im.resize((round(im.width * .85), round(im.height * .85)), Image.LANCZOS)


def nom_auteur(a):
    """Garde le nom : certains auteurs ajoutent un texte entier dans ce champ."""
    if "Xavier Caré" in a:
        return "Xavier Caré / Wikimedia Commons"  # crédit demandé par l'auteur
    a = re.sub(r"^(This picture belongs to|User:)\s*", "", a)
    return re.split(r" \. | Please | from [A-Z]", a)[0].strip(" .") or a


def main():
    C = json.load(open(os.path.join(ICI, "choix.json")))
    refaire = set(sys.argv[1:])
    connues = {x["slug"] for x in fiches()}
    attente = [s for s in C["lieux"] if s not in connues]  # fiches d'une autre branche : faites après la fusion
    for s in attente:
        del C["lieux"][s]
    if attente:
        print("sans fiche ici, à refaire après la fusion :", *attente)
    titres = sorted({"File:" + c["commons"] for g in C.values() for c in g.values() if "commons" in c})
    infos = {}
    for n in range(0, len(titres), 50):
        q = api(COMMONS, action="query", titles="|".join(titres[n:n + 50]), **INFO)["query"]
        for p in q["pages"].values():
            i = image_commons(p)
            if i:
                infos[i["titre"]] = i
    for groupe, dossier, sortie in (("lieux", "lieux", "photos.json"), ("ambiance", "ambiance", "ambiance.json")):
        R = {}
        for cle, c in C[groupe].items():
            grand = cle.startswith("hero-")
            L, H = (2400, c.get("hauteur", 1200)) if grand else (1200, 800)
            chemin = os.path.join(PUBLIC, "images", dossier, cle + ".webp")
            faire = not os.path.exists(chemin) or cle in refaire
            try:
                if "commons" in c:
                    i = infos.get(c["commons"])
                    if not i:
                        print("INTROUVABLE ou licence refusée :", cle, c["commons"])
                        continue
                    if faire:
                        im = recadrer(source_commons(i, L * c.get("zoom", 1)), L / H, c.get("cadre", (.5, .5)), c.get("zoom", 1))
                        if im.width > L:
                            im = im.resize((L, H), Image.LANCZOS)
                    credit = dict(titre=re.sub(r"\.\w{3,4}$", "", i["titre"]), auteur=nom_auteur(i["auteur"]), licence=i["licence"],
                                  licence_url=i["licence_url"] or "https://creativecommons.org/publicdomain/mark/1.0/",
                                  source=i["source"], origine="commons")
                else:
                    p = c["panoramax"]
                    if faire:
                        f = os.path.join(TRAVAIL, "panoramax", "hd", p["id"] + ".jpg")
                        if not os.path.exists(f):
                            os.makedirs(os.path.dirname(f), exist_ok=True)
                            open(f, "wb").write(telecharger(p["hd"], "panoramax", 1))
                        im = eclaircir(vue(Image.open(f).convert("RGB"), p["cible"], p["azimut"], p["champ"], p["haut"], p["roulis"]))
                    credit = dict(titre=f"Vue de rue du {p['date']}, redressée", auteur=p["auteur"], licence=p["licence"],
                                  licence_url=p["licence_url"], source=p["source"], origine="panoramax")
                if faire:
                    enregistrer(im, chemin, 345 if grand else 140)
                l, h = Image.open(chemin).size
            except Exception as e:
                print("ERREUR", cle, str(e)[:150], flush=True)
                continue
            R[cle] = dict(fichier=f"/images/{dossier}/{cle}.webp", largeur=l, hauteur=h, titre=credit["titre"], auteur=credit["auteur"],
                          licence=credit["licence"], licence_url=credit["licence_url"], source=credit["source"],
                          alt_fr=c["alt_fr"], alt_en=c["alt_en"], origine=credit["origine"])
        for d in ("data", os.path.join("app", "data")):
            os.makedirs(os.path.join(RACINE, d), exist_ok=True)
            with open(os.path.join(RACINE, d, sortie), "w") as f:
                json.dump(R, f, ensure_ascii=False, indent=1)
                f.write("\n")
        print(groupe, len(R), "images")
    t = sum(os.path.getsize(os.path.join(PUBLIC, "images", d, f)) for d in ("lieux", "ambiance") if os.path.isdir(os.path.join(PUBLIC, "images", d))
            for f in os.listdir(os.path.join(PUBLIC, "images", d)))
    print(f"poids total {t / 1e6:.1f} Mo")


if __name__ == "__main__":
    main()
