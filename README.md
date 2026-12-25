# Lyon Night Guide

Un guide de Lyon, de jour comme de nuit : 3 239 lieux, une carte, l'agenda de la semaine, des sorties à organiser entre amis et un assistant qui répond à partir du guide. En français et en anglais, sans compte.

**[Ouvrir le guide](https://lyon-inky.vercel.app)**

Ce qui le distingue :

- **Une recherche mesurée.** Sur 31 questions gardées de côté, 92 % des lieux trouvés par l'assistant respectent tous les critères demandés, contre 17 % pour le champ de recherche du site. [Méthode et limites](#la-recherche-mesurée)
- **Des données vérifiées.** Chaque fiche garde ses sources et leur date. Deux fois par semaine, un robot relit les sources, et un lieu dont on ignore les horaires est présenté comme tel. [D'où elles viennent](#les-données)
- **Un taux d'erreur publié.** Contrôle du 25 décembre 2026 sur 150 lieux tirés au sort : environ 11 % envoyaient le visiteur au mauvais endroit ou au mauvais moment. [Le détail](#le-contrôle-du-25-décembre-2026)

> **In English.** A guide to Lyon by day and by night: 3,239 places, a map, the week's events, and outings to plan with friends without an account. The assistant answers only with places from the guide: on 31 held-out questions, 92% of the places its search returns meet every criterion, against 17% for the site's search field. An audit of 150 randomly drawn places on 25 December 2026 found a serious error in about 11% of them; the errors found have since been corrected. [Open the guide](https://lyon-inky.vercel.app/en).

![Page d'accueil](docs/screenshots/accueil.jpg)

| Carte | Explorer |
|---|---|
| ![Carte de Lyon avec regroupement des adresses](docs/screenshots/carte.jpg) | ![Liste des lieux avec filtres](docs/screenshots/explorer.jpg) |
| **Fiche d'un lieu** | **Agenda** |
| ![Fiche d'un établissement](docs/screenshots/fiche-lieu.jpg) | ![Agenda des événements de la semaine](docs/screenshots/evenements.jpg) |

Next.js 16, React 19, TypeScript, Tailwind v4, MapLibre, Vercel AI SDK (Gemini, repli sur OpenAI), Supabase pour les sorties. Fond blanc et photos, framboise (`#C4124A`) pour agir, jaune (`#FFC93C`) pour « ici », « maintenant » et « choisi ».

## La recherche, mesurée

Avant de répondre, l'assistant lit les critères de la conversation (type de lieu, cuisine, quartier ou métro, budget, accès en fauteuil, jour et heure…) et s'en sert comme filtres sur tout le guide. Le modèle n'écrit qu'à partir des lieux trouvés, et une adresse qu'il inventerait est retirée avant l'affichage. Quand une fiche ne dit rien d'un critère, la réponse doit le dire.

65 questions annotées, dont 31 gardées de côté pour un passage final :

| Recherche | Mise au point : contraintes respectées | Mise au point : rappel à 10 | Test : contraintes respectées | Test : rappel à 10 |
|---|---|---|---|---|
| Lieux les plus cités (référence) | 7 % | 8 % | 2 % | 5 % |
| Champ de recherche d'Explorer (référence) | 22 % | 10 % | 17 % | 14 % |
| **Assistant** | **96 %** | **100 %** | **92 %** | **100 %** |

*Contraintes respectées* : part des lieux renvoyés, 10 au plus, qui remplissent tous les critères de la question. *Rappel à 10* : lieux pertinents renvoyés, rapportés au nombre qu'il était possible de renvoyer.

32 autres questions portent sur un jour ou une heure (« lundi midi », « tomorrow at 9 ») : sur 295 lieux donnés comme convenant, aucun n'était fermé à ce moment d'après les horaires du guide. Avant la lecture du jour et de l'heure, il y en avait 89 sur 308.

154 demandes, enfin, sont écrites comme on les tape, avec argot et fautes (« resto halal dans le 7e », « comment rentrer à 3 h »). Une demande est juste si les trois premières propositions remplissent toutes l'attente.

| Demandes | Nombre | Justes | En partie | Ratées | Lieux donnés à tort |
|---|---|---|---|---|---|
| Mise au point, avant | 110 | 31 | 35 | 44 | 131 |
| **Mise au point, aujourd'hui** | 111 | 107 | 4 | 0 | 1 |
| Gardées de côté, avant | 44 | 6 | 10 | 28 | 40 |
| **Gardées de côté, premier passage** | 44 | 42 | 1 | 1 | 1 |
| Gardées de côté, aujourd'hui | 43 | 42 | 1 | 0 | 1 |

Les questions ont été écrites par l'auteur de la recherche ou pendant son audit, pas par de vrais utilisateurs : un bon score sur elles ne promet pas le même sur les vôtres. Le détail est dans [docs/evaluation.md](docs/evaluation.md). Les chiffres des tableaux sont comparés au code à chaque test, et se recalculent sans clé d'API :

```bash
cd app && npm run eval:rag -- --all
```

## Les données

Le guide réunit OpenStreetMap, ONLYLYON Tourisme, la Métropole de Lyon et le répertoire SIRENE. Un lieu décrit par plusieurs sources n'a qu'une fiche, et ses anciennes adresses de page y mènent.

- **Mise à jour** : l'agenda le lundi et le jeudi, les lieux le lundi, par une GitHub Action qui ne publie qu'après les tests. Si plus de 5 % des lieux changent d'un coup, rien n'est écrit.
- **Horaires** : comparés à ceux du site officiel quand il est lisible. En cas de désaccord, la fiche dit « horaires à confirmer ».
- **Liens** : un site disparu, à vendre ou repris par un autre n'est plus proposé.
- **Corrections à la main** : la collecte suivante ne les remplace pas, un test le vérifie.
- **Photos** : 344 lieux en ont une, sous licence libre, avec son auteur.
- **Rien d'emprunté** : ni note ni avis enregistrés. La note Google, si une clé est fournie, est demandée en direct et jamais gardée.

Le fonctionnement complet, source par source, est dans [docs/collecte.md](docs/collecte.md).

### Le contrôle du 25 décembre 2026

100 lieux tirés parmi les 478 les plus montrés, 50 parmi les autres, et 45 événements à venir, comparés au site du lieu, à l'office de tourisme ou au registre des entreprises. Une erreur est grave si le visiteur se déplace pour rien ou arrive ailleurs : lieu fermé, mauvaise adresse, mauvais jour, une heure d'écart ou plus, lien qui mène à autre chose.

| Mesure | Résultat | Intervalle à 95 % |
|---|---|---|
| Lieux les plus montrés, erreur grave | 15 sur 100 | 9 à 23 % |
| Autres lieux, erreur grave | 5 sur 50 | 4 à 21 % |
| Ensemble du guide, pondéré | environ 11 % | 4 à 18 % |
| Horaires faux, quand une source officielle permet de comparer | 15 sur 37 | 26 à 57 % |
| Photos du bon lieu | 50 sur 50 | 93 à 100 % |
| Événements : date, heure ou salle fausse | 0 sur 40 | 0 à 9 % |

Une fiche impossible à vérifier compte comme juste : le vrai taux peut être plus haut. Les erreurs trouvées ont été corrigées ou l'information retirée, et la comparaison des horaires et des liens est devenue automatique. Le taux n'a pas encore été mesuré de nouveau.

Il reste des trous : 1 854 lieux sur 3 239 ont des horaires exploitables, et peu donnent un prix.

## Ce qu'on peut y faire

- **Explorer** neuf rubriques avec des filtres (ouvert maintenant, terrasse, gratuit, accès fauteuil, arrondissement…), en liste ou sur la carte. Tout est dans l'adresse de la page, donc partageable.
- **Lire une fiche** : horaires de la semaine, itinéraire, sources et leur date, lieux à deux pas, « signaler une erreur ».
- **Suivre l'agenda** par jour et par heure, et s'y abonner depuis son calendrier.
- **Préparer une soirée** en trois étapes ouvertes ce soir-là, ou **un séjour** d'un jour à une semaine.
- **Organiser une sortie** par un simple lien : les invités votent avec leur prénom, partagent les courses et les dépenses, et tout s'efface 30 jours après la date.
- **Rencontrer du monde** : 107 associations, échanges de langues et clubs, avec leurs rendez-vous réguliers.
- **Demander à l'assistant**, y compris une soirée en plusieurs étapes ou un retour de nuit.

Thème de jour et de nuit, mise en page mobile, contrastes vérifiés par un test.

## Lancer le projet

Node.js 22. Sans aucune clé, le guide, l'agenda et la carte fonctionnent.

```bash
cd app
npm ci
npm run dev                  # http://localhost:3000
```

Pour l'assistant, copier `app/.env.example` vers `app/.env.local` et y mettre une clé Vertex AI ou OpenAI. Chaque variable y est expliquée. `SORTIES_STOCKAGE=memoire` permet d'essayer les sorties sans base ; en ligne, elles demandent Supabase et les migrations de `supabase/migrations/`, lancées dans l'ordre. Lire l'en-tête de `013_fin_des_comptes.sql` avant de la lancer : elle supprime les anciens comptes. `014_plafond_appels.sql`, qui compte les appels payants de tous les serveurs ensemble, peut être lancée sans elle.

```bash
npm ci --prefix ..           # une fois : les tests des scripts de collecte
npm test                     # tests unitaires et tests des données
npx playwright install chromium --only-shell
npm run build && npm run test:e2e
npm run test:live            # parcourt le site en ligne
npm run screenshots          # refait les captures de ce README
```

| Dossier | Contenu |
|---|---|
| `app/src/app` | Pages et routes d'API |
| `app/src/lib/rag` | Recherche de l'assistant, et son évaluation dans `eval/` |
| `app/src/lib/guide`, `visite`, `soiree`, `sorties` | Filtres et horaires, séjours, soirées, sorties par lien |
| `app/messages` | Textes en français et en anglais |
| `data` | Le guide et l'agenda, en JSON |
| `scripts` | Collecte, mise à jour des lieux, photos |
| `docs/archives` | Premiers documents du projet, gardés pour mémoire |

Vercel construit le site depuis la branche `master`, avec `app/` pour racine.

## Contribuer, licence

Pour corriger un lieu ou demander son retrait, « Signaler une erreur » au bas de sa fiche ouvre une issue déjà remplie.

Code sous licence [MIT](LICENSE). `data/lieux.json`, `data/adresses.json` et `data/redirections.json` dérivent en partie d'OpenStreetMap et sont sous licence [ODbL](https://opendatacommons.org/licenses/odbl/) : © les contributeurs d'OpenStreetMap ; ONLYLYON Tourisme et Congrès, Licence Ouverte 2.0 ; Insee, base SIRENE, Licence Ouverte 2.0. Les événements restent soumis aux conditions de leurs sources, et chaque photo à la licence indiquée dans `data/photos.json`.
