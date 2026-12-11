# Sources brutes

Premières listes d'établissements saisies à la main, conservées pour l'historique. Aucun script ne les lit.

| Fichier | Contenu |
|---------|---------|
| `liste1.json` | Bars et clubs détaillés (copie identique de `data/liste1.json`) |
| `liste2.json`, `liste3.json` | Brouillons de `data/liste2.json` et `data/liste3.json`, avant mise au format (fragments, pas du JSON valide) |
| `_specs.txt` | Spécificités des lieux, une par ligne |

Le pipeline (`scripts/merge-data.ts`) lit les versions mises au format dans `data/`. `app/scripts/copy-data.mjs` ne copie que `data/*.json` : ce dossier n'est pas embarqué dans l'application.
