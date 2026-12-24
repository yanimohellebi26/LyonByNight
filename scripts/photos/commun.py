"""Outils communs aux scripts de photos : requêtes lentes et mises en cache, lecture des fiches.

Le cache et les vignettes vont dans $PHOTOS_TRAVAIL (hors dépôt), .travail/photos par défaut.
"""
import fcntl, hashlib, html, json, os, re, time, unicodedata, urllib.error, urllib.parse, urllib.request

RACINE = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
TRAVAIL = os.environ.get("PHOTOS_TRAVAIL") or os.path.join(RACINE, ".travail", "photos")
CACHE = os.path.join(TRAVAIL, "cache")
os.makedirs(CACHE, exist_ok=True)

ENTETES = {"User-Agent": "lyon-guide-build/1.0"}
ECART_API = int(os.environ.get("ECART_API", 7))  # secondes entre deux appels aux API Wikimedia (limite : 10 par minute)
COMMONS = "https://commons.wikimedia.org/w/api.php"
WIKIDATA = "https://www.wikidata.org/w/api.php"
SPARQL = "https://query.wikidata.org/sparql"
LICENCES = re.compile(r"^(cc0|public domain|pd|cc[ -]by([ -]sa)?[ -]\d|cc[ -]by([ -]sa)?$|licence ouverte|etalab)", re.I)


def _attendre(nom, ecart):
    """Espace les appels, même si deux scripts tournent en même temps."""
    with open(os.path.join(TRAVAIL, f"rythme-{nom}"), "a+") as f:
        fcntl.flock(f, fcntl.LOCK_EX)
        f.seek(0)
        dernier = float(f.read() or 0)
        reste = dernier + ecart - time.time()
        if reste > 0:
            time.sleep(reste)
        f.seek(0)
        f.truncate()
        f.write(str(time.time()))


def telecharger(url, rythme="fichiers", ecart=1.0, essais=4):
    for n in range(essais):
        _attendre(rythme, ecart)
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=ENTETES), timeout=90) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code not in (429, 503):
                raise
            pause = e.headers.get("Retry-After") or ""
            pause = int(pause) if pause.isdigit() else 60 * (n + 1)
            print(f"  {e.code}, pause de {pause} s", flush=True)
            time.sleep(min(pause, 900) + 1)
    raise RuntimeError(f"abandon après {essais} essais : {url[:120]}")


def api(base, **params):
    """Appel d'API Wikimedia, gardé en cache sur disque."""
    params.setdefault("format", "json")
    url = base + "?" + urllib.parse.urlencode(params)
    chemin = os.path.join(CACHE, hashlib.sha1(url.encode()).hexdigest() + ".json")
    if os.path.exists(chemin):
        return json.load(open(chemin))
    for pause in (30, 60, 120, 0):
        d = json.loads(telecharger(url, "wikimedia", ECART_API))
        if "error" not in d:
            break
        if "too-busy" not in d["error"].get("code", "") or not pause:
            raise RuntimeError(d["error"]["code"])
        time.sleep(pause)  # moteur de recherche surchargé : on lui laisse du temps
    json.dump(d, open(chemin, "w"), ensure_ascii=False)
    return d


def fiches():
    """Toutes les fiches : d'abord celles de la visite, puis les plus citées, puis le reste."""
    L, vus = [], set()
    for f in ("lieux.json", "adresses.json"):
        for x in json.load(open(os.path.join(RACINE, "data", f))):
            if x["slug"] not in vus:
                vus.add(x["slug"])
                L.append(x)
    return sorted(L, key=lambda x: (not x.get("visite"), (x.get("visite") or {}).get("priorite") or 9, -len(x.get("guides") or [])))


def simple(s):
    s = unicodedata.normalize("NFD", (s or "").lower().replace("œ", "oe"))
    return re.sub(r"[^a-z0-9]+", " ", "".join(c for c in s if unicodedata.category(c) != "Mn")).strip()


def metres(a, b, c, d):
    from math import cos, hypot, radians
    return hypot((a - c) * 111320, (b - d) * 111320 * cos(radians(a)))


def texte(h):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", h or ""))).strip()


def image_commons(page):
    """Résumé d'une page de fichier Commons, ou None si la licence ou le format ne convient pas."""
    if not page.get("imageinfo"):
        return None
    m = page["imageinfo"][0]
    e = m.get("extmetadata") or {}
    g = lambda k: str((e.get(k) or {}).get("value") or "")
    lic = texte(g("LicenseShortName"))
    if not LICENCES.match(lic) or m.get("mime") not in ("image/jpeg", "image/png", "image/webp", "image/tiff"):
        return None
    return {
        "titre": page["title"].split(":", 1)[1], "auteur": texte(g("Artist")) or texte(g("Credit")),
        "licence": lic, "licence_url": g("LicenseUrl"), "source": m["descriptionurl"],
        "url": m["url"].split("?")[0], "mini": m.get("thumburl", m["url"]).split("?")[0],
        "l": m["width"], "h": m["height"], "date": texte(g("DateTimeOriginal"))[:10],
        "desc": texte(g("ImageDescription"))[:200], "lat": g("GPSLatitude"), "lng": g("GPSLongitude"),
    }


INFO = dict(prop="imageinfo", iiprop="url|size|mime|extmetadata", iiurlwidth=500,
            iiextmetadatafilter="LicenseShortName|LicenseUrl|Artist|Credit|DateTimeOriginal|ImageDescription|GPSLatitude|GPSLongitude")


def chercher_commons(requete, limite=50):
    d = api(COMMONS, action="query", generator="search", gsrsearch=requete + " filetype:bitmap",
            gsrnamespace=6, gsrlimit=limite, **INFO)
    pages = sorted((d.get("query") or {}).get("pages", {}).values(), key=lambda p: p.get("index", 0))
    return [i for i in map(image_commons, pages) if i]


def categorie_commons(nom, limite=50):
    """Fichiers rangés directement dans une catégorie (plus léger qu'une recherche)."""
    d = api(COMMONS, action="query", generator="categorymembers", gcmtitle="Category:" + nom,
            gcmtype="file", gcmlimit=limite, **INFO)
    return [i for i in map(image_commons, (d.get("query") or {}).get("pages", {}).values()) if i and i["l"] >= 1200]
