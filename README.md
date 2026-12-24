# Lyon Night Guide

Bars et clubs de Lyon avec leurs prix, leur musique et leur adresse, l'agenda de la ville et un assistant qui répond aux questions. L'interface reprend le programme de quartier imprimé en deux encres : bleu pour lire, rouge pour « ici », « maintenant » et « choisi ».

**Démo en ligne : [lyon-inky.vercel.app](https://lyon-inky.vercel.app)** (aucune installation, aucun compte requis)

> **Stack** : Next.js 16 · React 19 · TypeScript · Tailwind v4 · shadcn/ui · Mapbox GL · Vercel AI SDK (Gemini / OpenAI) · Supabase

![Page d'accueil](docs/screenshots/accueil.jpg)

| Carte des lieux | Explorateur et filtres |
|---|---|
| ![Carte Mapbox avec regroupement des lieux](docs/screenshots/carte.jpg) | ![Liste des lieux avec filtres](docs/screenshots/explorer.jpg) |
| **Fiche d'un lieu** | **Agenda des événements** |
| ![Fiche d'un établissement](docs/screenshots/fiche-lieu.jpg) | ![Agenda des événements de la semaine](docs/screenshots/evenements.jpg) |

<p align="center"><img src="docs/screenshots/mobile-accueil.jpg" alt="Accueil sur mobile" width="260"></p>

---

## ✨ Fonctionnalités

| Fonctionnalité | Détail |
|---------|--------|
| 🧭 Plan de Lyon | Accueil : plan dessiné des neuf arrondissements, un point par lieu ; chaque arrondissement ouvre sa liste. Il revient partout : filtre par arrondissement dans l'explorateur, position sur chaque fiche, trajet d'une soirée |
| 🗺️ Carte interactive | Mapbox GL JS, regroupement des marqueurs (supercluster), géolocalisation ; `/carte?lieu=<slug>` ouvre un lieu. Le plan dessiné tient la place pendant le chargement, ou sans jeton Mapbox ni WebGL |
| 🕕 Horaires | Quand ils sont connus, montrés sur une frise de 18 h à 6 h |
| 🔍 Filtres | Type, musique, prix, arrondissement, note minimale, « ouvert ce soir », favoris |
| 🎉 Événements | Agenda par jour et par heure, filtres dans l'adresse, abonnement calendrier (`/api/events/agenda.ics`), collecté deux fois par semaine par une GitHub Action |
| 🎓 Trouver son groupe | Associations, ESN, échanges de langues et clubs, avec leurs rendez-vous réguliers (`/vie-etudiante`) |
| 🤖 Assistant IA | `/api/chat` : recherche des lieux locaux selon les critères de la conversation (type, secteur, prix, thème), puis réponse en streaming de Gemini 3.5 Flash (repli sur GPT-4o-mini) limitée à ces lieux. 8 questions par minute et 60 par jour et par adresse IP, réponse plafonnée à 900 jetons |
| ⚖️ Comparateur | Jusqu'à 4 établissements face à face, avec le plan et la distance ; la sélection est dans l'adresse |
| 🥂 Préparer une soirée | Plan de soirée en trois étapes : date et ambiance, suggestions, trajet numéroté avec les distances à vol d'oiseau, à partager |
| 👥 Groupes | Groupes avec code d'invitation et votes (comptes Supabase) |
| 🌍 i18n | Français (défaut) et anglais via next-intl |
| 🌙 Thème | Jour (par défaut) et nuit, contrastes vérifiés par un test |
| 📱 PWA | Manifeste, barre de navigation mobile, responsive |

Les données de base (791 lieux, dont 776 avec coordonnées, dans `data/merged-geocoded.json`) sont lues depuis des fichiers JSON : la démo et les tests tournent sans base de données. Supabase sert aux comptes et aux groupes, ou à la place des fichiers avec `DATA_SOURCE=supabase`.

---

## 🎯 Recherche de l'assistant : évaluation

Avant de répondre, l'assistant lit les critères dans toute la conversation (type de lieu, arrondissement ou quartier, prix, thème) et s'en sert comme filtres. Si moins de 3 lieux conviennent, il complète avec les plus proches, chacun étiqueté avec le critère qu'il ne respecte pas, et la consigne donnée au modèle est de le dire.

La recherche est mesurée sur 50 questions annotées (`app/src/lib/rag/eval/questions.json`), écrites avant le correctif : 28 ont servi à la mise au point, 22 ont été gardées de côté pour un passage final unique.

| Recherche | Mise au point : contraintes respectées | Mise au point : rappel à 10 | Test : contraintes respectées | Test : rappel à 10 |
|---|---|---|---|---|
| Tri par note (référence) | 8 % | 8 % | 5 % | 5 % |
| Avant correctif | 46 % | 51 % | 17 % | 22 % |
| **Après correctif** | **99 %** | **99 %** | **98 %** | **98 %** |

- *Contraintes respectées* : part des lieux renvoyés (10 au plus) qui respectent tous les critères annotés de la question.
- *Rappel à 10* : lieux pertinents renvoyés, rapportés au nombre qu'il était possible de renvoyer.

```bash
cd app
npm run eval:rag              # questions de mise au point, sans clé d'API
npm run eval:rag -- --all     # avec les questions de test
```

Limites : les questions ont été écrites par l'auteur du correctif, pas par de vrais utilisateurs, et portent sur des critères présents dans les données ; un score proche de 100 % ne dit donc rien des demandes plus vagues (« un bar romantique »). La pertinence est déduite des champs des fiches (type, arrondissement, prix, mots du thème), pas d'un avis humain sur chaque lieu. Seule la recherche est évaluée, pas le texte rédigé par le modèle. Les horaires ne servent pas de filtre (116 fiches sur 791 en ont), et 20 lieux sans arrondissement ne sortent pas quand un secteur est demandé.

---

## 🚀 Démarrage rapide

```bash
# Prérequis : Node.js 20+

cd app
npm ci
cp .env.example .env.local   # Renseigner les clés utiles (voir ci-dessous)
npm run dev
```

Le site est disponible sur [http://localhost:3000](http://localhost:3000).

---

## 🔑 Variables d'environnement

Copier `app/.env.example` vers `app/.env.local`. Sans aucune clé, le site se lance et les pages lieux, explorateur et événements fonctionnent ; seuls la carte, l'assistant IA et les comptes (Supabase) restent inactifs.

| Variable | Rôle |
|----------|------|
| `NEXT_PUBLIC_MAPBOX_TOKEN` | Token public Mapbox (affichage de la carte) |
| `VERTEX_API_KEY` | Assistant IA, modèle essayé en premier : Gemini par Vertex AI (clé « express » ; une clé AI Studio ne convient pas) |
| `GEMINI_MODEL` | Optionnel : modèle Gemini (défaut `gemini-3.5-flash`) |
| `OPENAI_API_KEY` | Assistant IA, modèle de repli (gpt-4o-mini) |
| `DATA_SOURCE` | `json` (défaut, lit `data/*.json`) ou `supabase` |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Comptes et groupes ; requis si `DATA_SOURCE=supabase` |
| `YELP_API_KEY` | Optionnel : complète les réponses de l'assistant quand peu de lieux locaux correspondent |
| `SUPABASE_SERVICE_ROLE_KEY` | Scripts `scripts/seed-supabase.ts` et `scripts/run-migrations.ts` uniquement |

---

## 📁 Structure du projet

```
LyonByNight/
├── app/                          # Application Next.js (racine du projet Vercel)
│   ├── src/
│   │   ├── app/
│   │   │   ├── [locale]/         # Routes FR/EN
│   │   │   │   ├── page.tsx      # Accueil
│   │   │   │   ├── explorer/     # Liste + filtres
│   │   │   │   ├── carte/        # Carte Mapbox
│   │   │   │   ├── lieu/[slug]/  # Fiche établissement
│   │   │   │   ├── evenements/   # Agenda, proposer un événement
│   │   │   │   ├── vie-etudiante/ # Trouver son groupe
│   │   │   │   ├── comparer/     # Comparateur
│   │   │   │   ├── soiree/       # Préparer une soirée
│   │   │   │   ├── groupes/      # Groupes et votes
│   │   │   │   └── login/, register/, profil/, mentions-legales/
│   │   │   └── api/              # lieux, search, events, chat, groups, user-events
│   │   ├── components/           # layout, cards, map, chat, filters, soiree, groups…
│   │   └── lib/
│   │       ├── chat/             # Modèles de l'assistant, repli, limite par IP
│   │       ├── rag/              # Recherche des lieux pour l'assistant, et son évaluation
│   │       ├── data/             # Accès aux données (JSON ou Supabase)
│   │       └── utils/            # geo, format, horaires + tests Vitest
│   ├── e2e/                      # Tests Playwright
│   └── messages/                 # Traductions fr / en
├── data/
│   ├── merged-geocoded.json      # 791 établissements, dont 776 géocodés
│   ├── events.json               # Événements, mis à jour deux fois par semaine
│   ├── etat-agenda.json          # Compte rendu de la dernière collecte, par source
│   ├── associations.json         # Associations et rendez-vous réguliers, relevés à la main
│   ├── quartiers/                # Photos de quartiers avant tramage (Wikimedia Commons)
│   └── raw/                      # Premières listes saisies à la main (non utilisées)
├── scripts/                      # Collecte et préparation des données (TypeScript, tsx)
├── supabase/migrations/          # Schéma SQL
└── docs/screenshots/             # Captures du README
```

---

## 🧪 Tests

Toutes les commandes se lancent depuis `app/`, après `npm ci`. Aucune clé d'API n'est nécessaire.

```bash
cd app
npm ci

# Tests unitaires (Vitest) : 31 fichiers, 395 tests
npm test

# Mode watch
npm run test:watch

# Tests de bout en bout (Playwright) sur le build de production
npx playwright install chromium --only-shell   # une seule fois
npm run build
npm run test:e2e

# Parcours principal sur la démo en ligne, sans erreur console (aucun build local)
npm run test:live
```

Tests unitaires (`app/src/lib/utils/`, sauf mention) :

| Fichier | Ce qui est vérifié |
|---------|--------------------|
| `app/src/lib/demo.test.ts` | Mode visiteur : seul le compte de démonstration est reconnu, les écritures répondent 403 avec un message lisible |
| `scripts/agenda/lecture.test.ts` | Collecte : chaque lecteur sur des extraits enregistrés (`scripts/agenda/echantillons/`), récurrences ICS, horaires écrits en toutes lettres |
| `scripts/agenda/collecte.test.ts` | Collecte : doublons, lieux du guide, source en panne, validation avant écriture |
| `app/src/lib/agenda/agenda.test.ts` | Filtres de l'agenda, flux calendrier, prochaines dates des rendez-vous réguliers, `data/associations.json`, formulaire de proposition |
| `app/src/lib/search/events.test.ts` | Recherche d'événements à venir ; chaque événement stocké a une source, une date lisible et n'apparaît qu'une fois |
| `app/src/lib/soiree/vibes.test.ts` | Préparer une soirée : chaque ambiance propose des lieux qui lui correspondent |
| `app/src/lib/rag/retriever.test.ts` | Critères lus dans la conversation et appliqués à la recherche de l'assistant |
| `app/src/lib/rag/eval/evaluate.test.ts` | Calcul des mesures de l'évaluation et cohérence des questions annotées |
| `app/src/lib/chat/chat.test.ts` | Assistant : repli d'un modèle à l'autre, délais, limites par IP |
| `app/src/app/contrast.test.ts` | Couleurs des deux thèmes : contraste AA de chaque texte, 3:1 pour les éléments graphiques |
| `lieu-line.test.ts` | Ligne d'un lieu : rue, arrondissement, prix et note selon la langue |
| `event-time.test.ts` | Agenda par jour et par heure, événements sans heure en fin de journée, date seule dans les données structurées |
| `geo.test.ts` | Distance de Haversine |
| `boundingBox.test.ts` | Rectangle de recherche autour d'un point (rayon en km) |
| `format.test.ts` | Formatage des notes, prix, adresses et slugs |
| `api-logic.test.ts` | Intégrité des données, filtres, tri, pagination, distance et recherche (logique de `/api/lieux` et `/api/search`) |
| `lyon-plan.test.ts` (`lib/geo/`) | Plan dessiné de Lyon : arrondissements, position des lieux, photos de quartiers créditées, une par thème |
| `filter-options.test.ts` (`lib/`) | Puces de l'explorateur : chaque choix de musique, prix ou arrondissement correspond à au moins un lieu |
| `i18n-parity.test.ts` | Mêmes clés de traduction en français et en anglais |
| `prod-readiness.test.ts` | Config Vercel, manifeste PWA, en-têtes de sécurité, `.env.example` |

Tests de bout en bout (`app/e2e/smoke.spec.ts`) : redirection vers `/fr`, liste de l'explorateur puis fiche d'un lieu, page des événements, réponse de `/api/lieux`, version anglaise, et sur la carte le panneau de la liste replié puis rouvert par de vrais clics. `app/e2e/soiree.spec.ts` parcourt « Préparer une soirée ». `app/e2e/agenda.spec.ts` couvre les filtres de l'agenda, l'abonnement, la proposition d'événement et « Trouver son groupe ». `app/e2e/programme.spec.ts` vérifie la mise en page de 390 à 1440 px (quatre sections au plus sur l'accueil, assistant sur le premier écran, aucun prix coupé ni bouton recouvert), le plan cliquable, le comparateur, le thème de nuit et le passage d'une réponse de l'assistant (enregistrée) à la carte. Playwright démarre `next start` lui-même et l'arrête à la fin.

`npm run test:live` (`app/e2e/live.spec.ts`) parcourt la démo déployée (`E2E_BASE_URL`, par défaut `https://lyon-inky.vercel.app`) : accueil, explorateur puis fiche d'un lieu, carte, comparateur, préparation de soirée, événements, mentions légales, version anglaise, bulle d'un lieu sur la carte dans les deux thèmes et `/api/lieux`, en échouant à la moindre erreur de console. Seules les images tierces qui ne se chargent pas (photos de lieux hébergées par les sites sources) sont tolérées : elles sont remplacées par la position du lieu sur le plan et listées dans le rapport.

Les captures de ce README (`docs/screenshots/`) se régénèrent avec `npm run build && npm run screenshots` (`app/e2e/screenshots.spec.ts`, ignoré par `npm run test:e2e`). Sans `NEXT_PUBLIC_MAPBOX_TOKEN` au build, la capture de la carte est prise sur la démo en ligne.

---

## 🏗️ Build & déploiement

```bash
# Build de production
npm run build

# Démarrer le serveur de production
npm start
```

### Déploiement sur Vercel

1. Connecter le repo GitHub à Vercel
2. Définir le **Root Directory** : `app/`
3. Renseigner les variables d'environnement dans le dashboard Vercel
4. Vercel détecte automatiquement Next.js — pas de config supplémentaire

La démo en ligne est construite depuis la branche `main` (branche de production du projet Vercel). Le développement se fait sur `master` ; la GitHub Action de collecte hebdomadaire (`.github/workflows/scrape-events.yml`) avance `main` sur `master` chaque lundi et jeudi (sans push forcé), ce qui redéploie la démo avec l'agenda à jour.

---

## 🗃️ Pipeline données

Les scripts de `scripts/` se lancent depuis la racine avec `npx tsx` :

| Script | Rôle |
|--------|------|
| `scrape-venues.ts`, `merge-data.ts`, `geocode-addresses.ts` | Collecte, fusion et géocodage des établissements |
| `enrich-*.ts`, `generate-descriptions.ts`, `fetch-photos.ts` | Descriptions, photos et enrichissements |
| `scrape-events.ts`, `agenda/` | Agenda des événements, voir ci-dessous |
| `halftone-quartiers.mjs` (à lancer avec `node`) | Trame de points des photos de quartiers, une version par thème |
| `seed-supabase.ts`, `run-migrations.ts` | Chargement dans Supabase |

```bash
npm ci                             # dépendances de la racine
npm run scrape-events              # met à jour data/events.json et data/etat-agenda.json
npm run scrape-events -- --essai   # lit les sources sans rien écrire
```

### Collecte de l'agenda

`scripts/agenda/` contient un module par source (`sources/`) et un lecteur par format (`lecteurs/` : ICS, OpenAgenda, JSON-LD, WordPress). Seuls le titre, la date, le lieu, le prix et le lien sont gardés.

| Source | Format | Condition |
|--------|--------|-----------|
| Crous de Lyon | WordPress | Reproduction non lucrative, source et date citées, sans image |
| Ville de Villeurbanne, médiathèques, Le Rize, agenda culturel, Cultural Stage | OpenAgenda | Licence Ouverte 2.0 |
| Lyon Tech Hub, Aldil, LDLC ASVEL, AAA Lyon | ICS | Calendriers publics proposés à l'abonnement |
| Ville de Lyon, ONLYLYON Tourisme | HTML et JSON-LD | `robots.txt` ouvert, aucune clause contre l'extraction trouvée le 24/12/2026 |
| Associations | `data/associations.json` | Dates relevées à la main |

Le relevé complet des sources étudiées, avec leurs conditions, est dans `data/sources/sources-agenda.json`. Pour en ajouter une : lire ses conditions et son `robots.txt`, écrire un module qui expose `id`, `nom`, `page`, `condition` et `lire()`, l'inscrire dans `sources/index.ts`, ajouter un extrait et un test.

Une source en panne garde ses événements à venir de la fois précédente et apparaît comme telle dans l'agenda. Le résultat est validé avant d'être écrit ; si la moitié des sites ne répondent pas, le workflow échoue. La GitHub Action `scrape-events.yml` passe le lundi et le jeudi à 05:17 UTC, publie un compte rendu par source et committe les deux fichiers s'ils ont changé. Au build, `app/scripts/copy-data.mjs` copie `data/*.json` dans `app/data/`.

`app/src/lib/agenda/vacances.ts` contient les vacances scolaires de Lyon jusqu'à l'été 2028, à prolonger ensuite.

---

## 🤝 Contribuer

Ce projet est personnel. Pour signaler une erreur sur un établissement ou demander son retrait, ouvrir une issue GitHub.

---

## 📜 Licence

Code sous licence [MIT](LICENSE). Les informations sur les établissements et les événements sont collectées sur des sources publiques tierces et restent soumises à leurs propres conditions. Voir aussi les [mentions légales](./app/src/app/%5Blocale%5D/mentions-legales/page.tsx).
