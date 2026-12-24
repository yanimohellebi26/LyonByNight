"""Interroge Commons pour chaque requête de requetes.json et range les candidats par slug.

python3 candidats.py visite|ambiance     -> $PHOTOS_TRAVAIL/candidats-<groupe>.json
Les variantes d'une requête sont séparées par « | ». Le résultat est réécrit après chaque appel.
"""
import json, os, sys
from commun import *

groupe = sys.argv[1]
ici = os.path.dirname(os.path.abspath(__file__))
sortie = os.path.join(TRAVAIL, f"candidats-{groupe}.json")
R = {}
for slug, requetes in json.load(open(os.path.join(ici, "requetes.json")))[groupe].items():
    vus = {}
    for q in requetes.split("|"):
        try:
            cat = re.fullmatch(r'deepcat:"([^"]+)"', q)
            L = categorie_commons(cat[1]) if cat else []
            if len(L) < 4:
                L += chercher_commons(f"{q} filew:>1199")
            for i in L:
                vus.setdefault(i["titre"], i)
        except Exception as e:
            print("ERREUR", slug, q, str(e)[:200], flush=True)
    R[slug] = list(vus.values())
    print(slug, len(R[slug]), flush=True)
    json.dump(R, open(sortie, "w"), ensure_ascii=False)
