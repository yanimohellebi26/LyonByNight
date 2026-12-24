"""Éléments Wikidata de l'agglomération avec image (P18) ou catégorie Commons (P373), rapprochés des fiches.

Écrit $PHOTOS_TRAVAIL/wikidata.json : slug -> { q, nom, image, categorie, distance, par }.
"""
import json, os
from commun import *

REQUETE = """SELECT ?q ?nom ?image ?cat ?coord WHERE {
 SERVICE wikibase:box { ?q wdt:P625 ?coord.
  bd:serviceParam wikibase:cornerSouthWest "Point(4.70 45.68)"^^geo:wktLiteral; wikibase:cornerNorthEast "Point(5.02 45.85)"^^geo:wktLiteral. }
 OPTIONAL { ?q wdt:P18 ?image } OPTIONAL { ?q wdt:P373 ?cat }
 FILTER(BOUND(?image) || BOUND(?cat))
 OPTIONAL { ?q rdfs:label ?nom FILTER(LANG(?nom)="fr") } }"""

if __name__ == "__main__":
    E = {}
    for r in api(SPARQL, query=REQUETE)["results"]["bindings"]:
        v = lambda k: (r.get(k) or {}).get("value")
        q = v("q").rsplit("/", 1)[1]
        lng, lat = map(float, v("coord")[6:-1].split())
        E.setdefault(q, dict(q=q, nom=v("nom"), lat=lat, lng=lng, categorie=v("cat"),
                             image=urllib.parse.unquote(v("image").rsplit("/", 1)[1]) if v("image") else None))
    print(len(E), "éléments Wikidata illustrés")
    json.dump(E, open(os.path.join(TRAVAIL, "wikidata-lyon.json"), "w"), ensure_ascii=False)

    # Étiquettes OpenStreetMap, si collecter.mjs a été lancé (data/sources n'est pas versionné).
    osm = []
    for i in (1, 2, 3):
        f = os.path.join(os.environ.get("OSM_SOURCES") or os.path.join(RACINE, "data", "sources"), f"osm{i}.json")
        if os.path.exists(f):
            for e in json.load(open(f))["elements"]:
                t = e.get("tags") or {}
                c = e.get("center") or e
                if t.get("name") and "lat" in c and any(t.get(k) for k in ("wikidata", "wikimedia_commons", "image", "panoramax")):
                    osm.append((simple(t["name"]), c["lat"], c["lon"], t))
    print(len(osm), "objets OSM avec étiquette d'image")

    R = {}
    for x in fiches():
        la, ln, n = x["coordonnees"]["lat"], x["coordonnees"]["lng"], simple(x["nom"])
        r = {}
        for nom, a, b, t in osm:
            if metres(la, ln, a, b) < 150 and (nom == n or (len(nom) > 6 and (nom in n or n in nom))):
                r["osm"] = {k: t[k] for k in ("wikidata", "wikimedia_commons", "image", "panoramax") if k in t}
        q = x.get("wikidata") or (r.get("osm") or {}).get("wikidata")
        e = E.get(q)
        par = "identifiant"
        if not e and not q:
            proches = [(metres(la, ln, y["lat"], y["lng"]), y) for y in E.values() if y["nom"]]
            proches = [(d, y) for d, y in proches if d < 250 and len(simple(y["nom"])) > 5 and
                       (simple(y["nom"]) in n or n in simple(y["nom"]))]
            if proches:
                d, e = min(proches, key=lambda p: p[0])
                par = "nom et position"
        if e:
            r.update({k: e[k] for k in ("q", "nom", "image", "categorie")}, par=par)
        elif q:
            r["q"] = q
        if r:
            R[x["slug"]] = r
    json.dump(R, open(os.path.join(TRAVAIL, "wikidata.json"), "w"), ensure_ascii=False, indent=1)
    print(len(R), "fiches rapprochées")
