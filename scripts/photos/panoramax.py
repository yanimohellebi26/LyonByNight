"""Vues de rue Panoramax redressées vers la façade d'un lieu.

python3 panoramax.py slug [slug...]        propose 5 vues par lieu dans $PHOTOS_TRAVAIL/panoramax/
Les images 360° sont reprojetées en perspective, axées sur les coordonnées de la fiche.
"""
import io, json, math, os, sys
import numpy as np
from PIL import Image
from commun import *

DOSSIER = os.path.join(TRAVAIL, "panoramax")
os.makedirs(DOSSIER, exist_ok=True)
LICENCES_PX = {
    "etalab-2.0": ("Licence Ouverte 2.0", "https://www.etalab.gouv.fr/licence-ouverte-open-licence/"),
    "CC-BY-SA-4.0": ("CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0/"),
    "CC-BY-4.0": ("CC BY 4.0", "https://creativecommons.org/licenses/by/4.0/"),
}


def cap(la1, ln1, la2, ln2):
    return math.degrees(math.atan2((ln2 - ln1) * math.cos(math.radians(la1)), la2 - la1)) % 360


def vue(im, cible, azimut, champ=75, haut=4, roulis=0, largeur=1200, hauteur=800):
    """Perspective tirée d'une image équirectangulaire dont le centre regarde vers `azimut`."""
    a = np.asarray(im)
    H, L = a.shape[:2]
    f = largeur / 2 / math.tan(math.radians(champ) / 2)
    x, y = np.meshgrid(np.arange(largeur) - largeur / 2 + .5, np.arange(hauteur) - hauteur / 2 + .5)
    r = math.radians(roulis)
    x, y = x * math.cos(r) - y * math.sin(r), x * math.sin(r) + y * math.cos(r)
    t = math.radians(haut)
    Y, Z = y * math.cos(t) - f * math.sin(t), y * math.sin(t) + f * math.cos(t)
    lon = np.arctan2(x, Z) + math.radians(cible - azimut)
    lat = np.arctan2(-Y, np.hypot(x, Z))
    u = (lon / (2 * math.pi) + .5) % 1 * L - .5
    v = np.clip((.5 - lat / math.pi) * H - .5, 0, H - 1.001)
    u0, v0 = np.floor(u).astype(int), v.astype(int)
    fu, fv = (u - u0)[..., None], (v - v0)[..., None]
    g = lambda i, j: a[np.minimum(j, H - 1), i % L].astype(np.float32)
    r = (g(u0, v0) * (1 - fu) + g(u0 + 1, v0) * fu) * (1 - fv) + (g(u0, v0 + 1) * (1 - fu) + g(u0 + 1, v0 + 1) * fu) * fv
    return Image.fromarray(r.clip(0, 255).astype(np.uint8))


def eclaircir(im, cible=112):
    """Relève les façades à l'ombre : niveaux et courbe gamma sur toute l'image, sans retouche locale."""
    a = np.asarray(im).astype(np.float32) / 255
    bas, haut = np.percentile(a, .5), np.percentile(a, 99.5)
    a = ((a - bas) / max(haut - bas, .3)).clip(0, 1)
    m = float(np.median(a.mean(axis=2)))
    g = min(1.0, max(.5, math.log(cible / 255) / math.log(max(m, .02))))
    a = a ** g
    a = a + .35 * (a * a * (3 - 2 * a) - a)  # un peu de contraste
    return Image.fromarray((a * 255).clip(0, 255).astype(np.uint8))


def vues_proches(lat, lng, rayon=25, combien=int(os.environ.get("VUES", 5))):
    dla, dln = rayon / 111320, rayon / 111320 / math.cos(math.radians(lat))
    url = f"https://api.panoramax.xyz/api/search?bbox={lng-dln:.6f},{lat-dla:.6f},{lng+dln:.6f},{lat+dla:.6f}&limit=200"
    cle = os.path.join(CACHE, "px-" + hashlib.sha1(url.encode()).hexdigest() + ".json")
    if not os.path.exists(cle):
        open(cle, "wb").write(telecharger(url, "panoramax", 1.5))
    L = []
    for f in json.load(open(cle))["features"]:
        p = f["properties"]
        ln, la = f["geometry"]["coordinates"]
        o = p.get("pers:interior_orientation") or {}
        d = metres(lat, lng, la, ln)
        if p.get("license") not in LICENCES_PX or o.get("field_of_view") != 360 or p.get("view:azimuth") is None or d < 3:
            continue
        lic = LICENCES_PX[p["license"]]
        L.append(dict(id=f["id"], d=round(d, 1), date=p["datetime"][:10], azimut=p["view:azimuth"], cible=round(cap(la, ln, lat, lng), 1),
                      auteur=p.get("geovisio:producer") or f["providers"][0]["name"], licence=lic[0], licence_url=lic[1],
                      hd=f["assets"]["hd"]["href"], sd=f["assets"]["sd"]["href"], titre=p.get("original_file:name") or f["id"],
                      source=f"https://api.panoramax.xyz/?pic={f['id']}&focus=pic"))
    # Les plus proches d'abord, avec un malus d'âge, en variant les campagnes de prise de vue.
    L.sort(key=lambda v: abs(v["d"] - 8) + (2026 - int(v["date"][:4])) * 1.5)
    R, camp = [], {}
    for v in L:
        c = (v["auteur"], v["date"])
        if camp.get(c, 0) < 1:
            camp[c] = 1
            R.append(v)
    R += [v for v in L if v not in R]
    return R[:combien]


if __name__ == "__main__":
    F = {x["slug"]: x for x in fiches()}
    index = os.path.join(DOSSIER, "index.json")
    I = json.load(open(index)) if os.path.exists(index) else {}
    for s in sys.argv[1:]:
        c = F[s]["coordonnees"]
        try:
            I[s] = vues_proches(c["lat"], c["lng"])
            for n, v in enumerate(I[s]):
                im = Image.open(io.BytesIO(telecharger(v["hd"], "panoramax", 1))).convert("RGB")
                vue(im, v["cible"], v["azimut"]).save(os.path.join(DOSSIER, f"{s}-{n}.jpg"), quality=88)
            print(s, [(v["d"], v["date"], v["auteur"]) for v in I[s]], flush=True)
        except Exception as e:
            print("ERREUR", s, str(e)[:150], flush=True)
        json.dump(I, open(index, "w"), ensure_ascii=False, indent=1)
