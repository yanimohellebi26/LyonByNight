"""Planche de contact. python3 planche.py sortie.jpg fichier[=légende]..."""
import os, sys
from PIL import Image, ImageDraw, ImageFont

def planche(sortie, items, colonnes=6, l=300, h=200):
    try:
        police = ImageFont.truetype("DejaVuSans.ttf", 12)
    except OSError:
        police = ImageFont.load_default()
    lignes = (len(items) + colonnes - 1) // colonnes
    P = Image.new("RGB", (colonnes * (l + 4), lignes * (h + 20)), "white")
    d = ImageDraw.Draw(P)
    for n, (f, nom) in enumerate(items):
        x, y = n % colonnes * (l + 4), n // colonnes * (h + 20)
        d.text((x + 2, y + 2), nom[:46], fill="black", font=police)
        try:
            i = Image.open(f).convert("RGB")
            i.thumbnail((l, h))
            P.paste(i, (x, y + 18))
        except Exception as e:
            d.text((x + 2, y + 30), "illisible", fill="red", font=police)
    P.save(sortie, quality=85)

if __name__ == "__main__":
    planche(sys.argv[1], [(a.split("=")[0], a.split("=")[1] if "=" in a else os.path.basename(a)) for a in sys.argv[2:]])
