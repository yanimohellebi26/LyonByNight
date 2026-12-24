"""Planches de contact des candidats Commons, numérotés.

python3 vignettes.py p18 [visite|tout]            planches p18-*.jpg
python3 vignettes.py categories-<groupe> [nom..]  une planche par nom, numéros = rang dans la liste
"""
import json, os, sys
from commun import *
from planche import planche

MINI = os.path.join(TRAVAIL, "mini")
os.makedirs(MINI, exist_ok=True)


def mini(i):
    f = os.path.join(MINI, hashlib.sha1(i["mini"].encode()).hexdigest() + ".jpg")
    if not os.path.exists(f):
        try:
            open(f, "wb").write(telecharger(i["mini"], "fichiers", 1.5))
        except Exception as e:
            print("raté", i["titre"], str(e)[:80], flush=True)
            if os.path.exists(f):
                os.remove(f)
    return f


if __name__ == "__main__":
    nom, choix = sys.argv[1], sys.argv[2:]
    R = json.load(open(os.path.join(TRAVAIL, nom + ".json")))
    if nom == "p18":
        L = [(mini(R[x["slug"]]), x["slug"]) for x in fiches() if x["slug"] in R and (bool(x.get("visite")) or "tout" in choix)]
        for n in range(0, len(L), 42):
            planche(os.path.join(TRAVAIL, f"p18-{n // 42}.jpg"), L[n:n + 42])
    else:
        for k in choix or R:
            # Format paysage seulement : tout est recadré en 3:2.
            L = [(mini(i), f"{n} {i['l']}x{i['h']} {i['date'][:4]} {i['titre'][:28]}") for n, i in enumerate(R[k]) if i["l"] >= i["h"] * 1.1]
            for p in range(0, len(L), 42):
                planche(os.path.join(TRAVAIL, f"cat-{k}-{p // 42}.jpg"), L[p:p + 42])
            print(k, len(L), flush=True)
