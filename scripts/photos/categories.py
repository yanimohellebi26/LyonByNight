"""Sans passer par le moteur de recherche : images P18 par lots de 50, puis fichiers des catégories Commons.

python3 categories.py p18                    -> p18.json : slug -> image
python3 categories.py <groupe>               -> categories-<groupe>.json : nom -> [images]  (categories.json)
"""
import json, os, sys
from commun import *

groupe = sys.argv[1]
if groupe == "p18":
    W = json.load(open(os.path.join(TRAVAIL, "wikidata.json")))
    par_titre = {}
    for x in fiches():  # ordre de priorité
        r = W.get(x["slug"], {})
        o = (r.get("osm") or {}).get("wikimedia_commons", "")
        for t in (r.get("image"), o[5:] if o.startswith("File:") else None):
            if t:
                par_titre.setdefault("File:" + t.replace("_", " "), []).append(x["slug"])
    T, R = list(par_titre), {}
    print(len(T), "titres")
    for n in range(0, len(T), 50):
        d = api(COMMONS, action="query", titles="|".join(T[n:n + 50]), **INFO)["query"]
        norm = {v["to"]: v["from"] for v in d.get("normalized", [])}
        for p in d["pages"].values():
            i = image_commons(p)
            for s in par_titre.get(norm.get(p["title"], p["title"]), []):
                if i and s not in R:
                    R[s] = i
        json.dump(R, open(os.path.join(TRAVAIL, "p18.json"), "w"), ensure_ascii=False)
        print(n, len(R), flush=True)
else:
    ici = os.path.dirname(os.path.abspath(__file__))
    sortie = os.path.join(TRAVAIL, f"categories-{groupe}.json")
    R = {}
    for nom, cats in json.load(open(os.path.join(ici, "categories.json")))[groupe].items():
        R[nom] = []
        for c in cats:
            try:
                R[nom] += [i for i in categorie_commons(c) if i["titre"] not in {j["titre"] for j in R[nom]}]
                print("  ", c, len(R[nom]), flush=True)
            except Exception as e:
                print("ERREUR", c, str(e)[:150], flush=True)
        print(nom, len(R[nom]), flush=True)
        json.dump(R, open(sortie, "w"), ensure_ascii=False)
