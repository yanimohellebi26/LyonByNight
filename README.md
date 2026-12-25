# Lyon Night Guide

> **In English.** A guide to Lyon by day and by night, in French and English: 3,261 places, a map, the week's events, and shared outings where friends vote on a date, split the shopping and settle the bill. The assistant answers only with places from the guide. On 31 held-out questions, 94% of the places returned by its search meet every criterion, against 16% for the site's search field. It also reads the day and the time: on 32 other questions, none of the places given as fitting was closed at that time according to the hours in the guide, and a place without hours is given as such. The questions were written by the author, so vaguer requests may do worse. [Open the guide](https://lyon-inky.vercel.app/en).

Que faire à Lyon, de jour comme de nuit : bars et clubs, restaurants, musées, sport, parcs, lieux pour étudier, l'agenda de la semaine et un assistant qui répond aux questions. L'interface part des photos, avec deux couleurs : framboise pour agir, jaune pour « ici », « maintenant » et « choisi ».

**Démo en ligne : [lyon-inky.vercel.app](https://lyon-inky.vercel.app)** (aucune installation, aucun compte requis)

> **Stack** : Next.js 16 · React 19 · TypeScript · Tailwind v4 · shadcn/ui · MapLibre GL · Vercel AI SDK (Gemini / OpenAI) · Supabase

![Page d'accueil](docs/screenshots/accueil.jpg)

| Carte des adresses | Explorateur et filtres |
|---|---|
| ![Carte de Lyon avec regroupement des adresses](docs/screenshots/carte.jpg) | ![Liste des lieux avec filtres](docs/screenshots/explorer.jpg) |
| **Fiche d'un lieu** | **Agenda des événements** |
| ![Fiche d'un établissement](docs/screenshots/fiche-lieu.jpg) | ![Agenda des événements de la semaine](docs/screenshots/evenements.jpg) |

<p align="center"><img src="docs/screenshots/mobile-accueil.jpg" alt="Accueil sur mobile" width="260"></p>

---

## ✨ Fonctionnalités

| Fonctionnalité | Détail |
|---------|--------|
| 🧭 Accueil | Une recherche et six entrées : sortir ce soir, cette semaine, première visite, rencontrer du monde, sortir à plusieurs, explorer. Plus bas, le plan dessiné de Lyon : un point par adresse ; chaque arrondissement ouvre sa liste |
| 🔍 Explorateur | Neuf rubriques, puis les types de lieux de la rubrique, puis des filtres : ouvert maintenant ou après minuit, première visite, terrasse, gratuit, Wi-Fi, accès fauteuil, cité par un guide, près de moi, arrondissement. Tout est dans l'adresse de la page. Une fiche qui ne donne pas l'information demandée n'est jamais écartée en silence : la page dit combien il y en a et propose de les afficher |
| 📍 Fiche | Horaires de la semaine et état actuel, itinéraire, site, téléphone, médias qui citent le lieu, sources avec leur date, adresses à deux pas, lien vers les avis Google Maps, « signaler une erreur ». Ce qui n'a pas été vérifié est marqué « indicatif » |
| 🗺️ Carte | Plan des rues (MapLibre et OpenFreeMap, sans clé), lignes de métro, quartiers nommés avec leur nombre d'adresses, une couleur par rubrique, regroupement (supercluster), mêmes filtres que l'explorateur, sélection à emporter vers un parcours (`/visiter?lieux=slug,slug`). Sans WebGL ou sans réseau, le plan dessiné prend le relais |
| ⭐ Note Google en direct | Facultative (`GOOGLE_PLACES_API_KEY`) : demandée à l'ouverture d'une fiche, jamais enregistrée. Sans clé, rien ne s'affiche |
| 🎉 Événements | Agenda par jour et par heure, filtres dans l'adresse, abonnement calendrier (`/api/events/agenda.ics`), collecté deux fois par semaine par une GitHub Action |
| 🎓 Trouver son groupe | Associations, ESN, échanges de langues et clubs, avec leurs rendez-vous réguliers (`/vie-etudiante`) |
| 🤖 Assistant IA | `/api/chat` : recherche dans tout le guide selon les critères de la conversation (type, secteur, métro, cuisine, thème, budget, accès, jour et heure), dans l'agenda, les associations et les bus de nuit, soirée en plusieurs étapes, puis réponse en streaming de Gemini 3.5 Flash (repli sur GPT-4o-mini) limitée à ce qui a été trouvé : une adresse inventée par le modèle est retirée avant l'affichage. 8 questions par minute et 60 par jour et par adresse IP, 150 par jour pour tous les visiteurs d'une même instance du serveur, réponse plafonnée à 900 jetons |
| ⚖️ Comparateur | Jusqu'à 4 adresses face à face, avec le plan et la distance ; la sélection est dans l'adresse |
| 🥂 Préparer une soirée | Plan de soirée en trois étapes : date et ambiance, suggestions ouvertes ce soir-là et proches les unes des autres, trajet numéroté avec les distances à vol d'oiseau, à partager |
| 🔗 Sorties par lien | `/sortie` : un événement, un lieu ou une idée, un ou plusieurs jours, et un lien à envoyer (partage, WhatsApp, QR code). Les invités répondent et votent avec leur prénom, sans compte ; un lien personnel retrouve la réponse sur un autre appareil. L'aperçu du lien ne donne jamais une adresse saisie à la main. Chaque dépense se partage entre les personnes inscrites dessus, celles qui viennent le jour retenu, et une réponse tardive n'y change rien. La clé de gestion reste sur l'appareil ; tout s'efface 30 jours après la date |
| 📅 Agenda personnel | Événements et sorties : fichier `.ics`, Google Agenda, Outlook ; abonnement `webcal` pour suivre les changements d'une sortie. Chaque événement a sa page `/evenement/[id]` et son image de partage |
| 🌍 i18n | Français (défaut) et anglais via next-intl |
| 🌙 Thème | Jour (par défaut) et nuit, contrastes vérifiés par un test |
| 📱 PWA | Manifeste, barre de navigation mobile, responsive |

Le guide compte 619 adresses du soir (`data/lieux.json`, dont 172 citées par au moins un média) et 2642 adresses de jour (`data/adresses.json`). Elles sont lues depuis ces fichiers : la démo et les tests tournent sans base de données. Supabase ne sert qu'aux sorties par lien. Les tables des anciens comptes et groupes (migrations 003 à 009) ne servent plus à aucune page ; la migration `013_fin_des_comptes.sql`, à lancer à la main, les supprime.

### D'où viennent les données

Les adresses sont réunies par `scripts/guide/` à partir de trois bases publiques : © les contributeurs d'OpenStreetMap (ODbL) ; ONLYLYON Tourisme et Congrès, Licence Ouverte 2.0 ; Insee, base SIRENE, Licence Ouverte 2.0. Chaque fiche garde ses sources et leur date. Un même lieu décrit par deux sources ne donne qu'une fiche (`scripts/guide/doublons.mjs`) ; les anciennes adresses de page redirigent vers elle (`data/redirections.json`). Quand deux prix se contredisent et qu'aucune source datée ne tranche, le chiffre est retiré.

Le site n'enregistre ni note ni fourchette de prix, et ne montre que des photos sous licence libre, avec leur auteur (`data/photos.json`). Les premières versions en affichaient d'autres, tirées en grande partie de l'API Yelp : ses conditions ne permettent pas de les conserver, et les notes avaient été recalculées. Ces fichiers et les scripts qui les produisaient ont été supprimés en décembre 2026. Il reste des trous : 1871 adresses sur 3261 ont des horaires exploitables, et peu donnent un prix.

---

## 🎯 Recherche de l'assistant : évaluation

Avant de répondre, l'assistant lit les critères dans toute la conversation (type de lieu, cuisine, arrondissement, quartier ou station de métro, thème, budget, gratuité, accès en fauteuil, abri de la pluie, jour et heure) et s'en sert comme filtres sur tout le guide, soir et journée. Quand une fiche ne dit rien d'un critère, le lieu passe après ceux qui conviennent et le modèle doit dire que ce point est à vérifier. Les mots que la recherche n'a pas utilisés lui sont signalés de la même façon. Si moins de 3 lieux conviennent, il complète avec les plus proches, chacun étiqueté avec le critère qu'il ne respecte pas, et la consigne donnée au modèle est de le dire.

La recherche est mesurée sur 65 questions annotées (`app/src/lib/rag/eval/questions.json`) : 34 ont servi à la mise au point, 31 ont été gardées de côté pour un passage final unique.

| Recherche | Mise au point : contraintes respectées | Mise au point : rappel à 10 | Test : contraintes respectées | Test : rappel à 10 |
|---|---|---|---|---|
| Lieux les plus cités (référence) | 7 % | 8 % | 2 % | 5 % |
| Champ de recherche d'Explorer (référence) | 22 % | 10 % | 16 % | 14 % |
| **Assistant** | **96 %** | **100 %** | **94 %** | **100 %** |

- *Contraintes respectées* : part des lieux renvoyés (10 au plus) qui respectent tous les critères annotés de la question.
- *Rappel à 10* : lieux pertinents renvoyés, rapportés au nombre qu'il était possible de renvoyer.

Les questions ont changé avec les données. Sur les 50 de la première version, 16 portaient sur une fourchette de prix (« bar pas cher ») : cette information n'existe plus, elles ont été retirées. 31 questions sur la culture, le sport, les restaurants, les lieux pour étudier, le patrimoine, la nature et les boutiques ont été ajoutées, écrites et annotées avant toute modification de la recherche. Les scores ne se comparent donc pas à ceux des versions précédentes.

### Le jour et l'heure

« Lundi midi », « ce soir », « tomorrow at 9 », « le 14 juillet » : l'assistant compare les horaires de chaque fiche au moment demandé. Un lieu fermé à ce moment-là n'est plus donné comme convenant, un lieu sans horaires est signalé comme tel, et un jour férié est à vérifier.

32 autres questions le mesurent (`app/src/lib/rag/eval/horaires.json`), 18 en français et 14 en anglais, dont 16 gardées de côté.

| Recherche, sur ces 32 questions | Lieux donnés comme convenant | Dont fermés au moment demandé | Dont sans horaires, sans le dire | Rappel à 10 |
|---|---|---|---|---|
| Avant la lecture du jour et de l'heure | 308 | 89 | 29 | 64 % |
| **Assistant** | 296 | 0 | 0 | 100 % |

Au premier passage sur les questions gardées de côté, aucun lieu fermé et un rappel de 94 % : l'une d'elles avait été mal lue. La recherche a été corrigée et cette question versée à la mise au point ; le chiffre actuel n'est donc plus celui d'un premier passage. La fermeture se juge sur les horaires du guide, les mêmes que lit la recherche : si une fiche a des horaires faux, la réponse le sera aussi.

### Des demandes comme on les tape

« Je m'ennuie », « resto halal dans le 7e », « le deuxième est ouvert ? », « bowling puis resto puis bar », « comment rentrer à 3 h » : 154 demandes d'étudiants et de visiteurs (`app/src/lib/rag/eval/demandes.json`), en français et en anglais, avec argot et fautes. Une demande est juste si les trois premières propositions remplissent toutes l'attente et si ce que le guide ignore est dit. Est donné à tort un lieu présenté comme convenant alors que sa fiche ne le montre pas.

| Demandes | Nombre | Justes | En partie | Ratées | Lieux donnés à tort |
|---|---|---|---|---|---|
| Mise au point, avant | 110 | 31 | 35 | 44 | 131 |
| **Mise au point, aujourd'hui** | 111 | 108 | 3 | 0 | 1 |
| Gardées de côté, avant | 44 | 6 | 10 | 28 | 40 |
| **Gardées de côté, premier passage** | 44 | 42 | 1 | 1 | 1 |
| Gardées de côté, aujourd'hui | 43 | 42 | 1 | 0 | 1 |

Les 44 demandes gardées de côté ont été écrites avant le travail sur la recherche. Leur total a été regardé une fois en cours de route, le détail seulement au premier passage. Celle qui a échoué (« resto italien et ensuite un karaoké ») a été corrigée et versée à la mise au point.

### Le texte écrit par le modèle

La recherche se vérifie à chaque envoi, sans clé. Le texte se vérifie sur des réponses enregistrées, sans second modèle pour juger : identifiant inventé, mauvaise langue, plus de trois adresses, étape oubliée, lieu fermé dit ouvert, critère inconnu passé sous silence, note donnée, allusion à la consigne (`app/src/lib/chat/eval/`).

Sur les 9 réponses du site relevées le 25 décembre 2026, une contenait trois lieux inventés ; aucune n'en montre plus après le filtre. Deux parlaient de leur consigne, et l'une d'elles mélangeait les langues : la consigne a changé depuis. Avec la nouvelle, 15 réponses du modèle du site (`gemini-3.5-flash`) ont été enregistrées le même jour : aucune faute relevée par ces contrôles. Trois consignes ou données ont été reprises après une première série où une réponse sur la sécurité d'un quartier parlait de parcs ; ces 15 demandes servent donc de mise au point, pas de test.

```bash
cd app
npm run eval:rag              # questions de mise au point, sans clé d'API
npm run eval:rag -- --all     # avec les questions de test
npm run eval:redaction        # enregistre 15 réponses du modèle : appels payants, clé dans .env.local
```

Limites : les questions ont été écrites par l'auteur de la recherche ou pendant son audit, pas par de vrais utilisateurs ; un score proche de 100 % sur elles ne promet pas le même sur les leurs. La pertinence est déduite des champs des fiches, pas d'un avis humain sur chaque lieu. Le score de contraintes baisse aussi quand moins de 3 lieux existent, puisque la recherche complète la liste. Il n'y a pas de recherche vectorielle : 512 fiches sur 3 261 seulement ont une description à comparer.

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

Copier `app/.env.example` vers `app/.env.local`. Sans aucune clé, le site se lance et le guide, l'agenda, le plan dessiné et la carte fonctionnent ; seul l'assistant IA reste inactif, et les sorties par lien demandent `SORTIES_STOCKAGE=memoire`.

| Variable | Rôle |
|----------|------|
| `VERTEX_API_KEY` | Assistant IA, modèle essayé en premier : Gemini par Vertex AI (clé « express » ; une clé AI Studio ne convient pas) |
| `GEMINI_MODEL` | Optionnel : modèle Gemini (défaut `gemini-3.5-flash`) |
| `OPENAI_API_KEY` | Assistant IA, modèle de repli (gpt-4o-mini) |
| `DATA_SOURCE` | Agenda seulement : `json` (défaut, lit `data/events.json`) ou `supabase` (table `evenements`) |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Sorties par lien ; requis si `DATA_SOURCE=supabase` |
| `GOOGLE_PLACES_API_KEY` | Optionnel : note Google Maps en direct sur les fiches (« Places API (New) ») |
| `SUPABASE_SERVICE_ROLE_KEY` | Côté serveur seulement : sorties par lien (`/sortie`, migration `010_sorties.sql`) |
| `SORTIES_STOCKAGE` | Optionnel : `memoire` garde les sorties en mémoire (développement et tests) |
| `CHAT_MAX_PAR_JOUR`, `TICKETS_MAX_PAR_JOUR` | Optionnel : questions à l'assistant (défaut 150) et tickets de caisse lus (défaut 40) par jour, tous visiteurs confondus, sur une instance du serveur |
| `CRON_SECRET` | Optionnel : `/api/keepalive` ne répond alors qu'à la tâche planifiée de Vercel, qui envoie ce secret |

Les migrations SQL de `supabase/migrations/` se lancent dans l'ordre, une à une, depuis l'éditeur SQL de Supabase (ou avec `supabase db push` sur un projet neuf). Lire l'en-tête de `013_fin_des_comptes.sql` avant de la lancer : elle supprime les comptes.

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
│   │   │   │   ├── carte/        # Plan des rues, ou plan dessiné
│   │   │   │   ├── lieu/[slug]/  # Fiche établissement
│   │   │   │   ├── evenements/   # Agenda, proposer un événement
│   │   │   │   ├── vie-etudiante/ # Trouver son groupe
│   │   │   │   ├── comparer/     # Comparateur
│   │   │   │   ├── soiree/       # Préparer une soirée
│   │   │   │   ├── visiter/      # Visiter Lyon : parcours d'un jour à une semaine
│   │   │   │   ├── sortie/, mes-sorties/ # Sorties par lien, sans compte
│   │   │   │   ├── evenement/[id]/ # Page d'un événement
│   │   │   │   └── mentions-legales/
│   │   │   └── api/              # guide, soiree, avis-google, events, sorties, places, chat
│   │   ├── components/           # layout, guide, map, plan, chat, events, soiree…
│   │   └── lib/
│   │       ├── chat/             # Modèles de l'assistant, repli, limite par IP
│   │       ├── rag/              # Recherche des lieux pour l'assistant, et son évaluation
│   │       ├── data/             # Lecture du guide et de l'agenda
│   │       ├── guide/            # Filtres, horaires, genres, recherche par mots
│   │       ├── visite/       # Composition des parcours
│   │       ├── sorties/      # Règles et stockage des sorties
│   │       ├── calendar/     # Dates de Paris, fichiers .ics, liens d'agenda
│   │       ├── geo/, map/        # Plan dessiné, distances, regroupement des points
│   │       └── utils/            # Dates, distances
│   ├── e2e/                      # Tests Playwright
│   └── messages/                 # Traductions fr / en
├── data/
│   ├── lieux.json                # Adresses du soir
│   ├── adresses.json             # Adresses de jour
│   ├── etat-lieux.json           # Compte rendu de la dernière mise à jour des lieux, par source
│   ├── fermes.json               # Lieux retirés, avec la source qui les dit fermés
│   ├── suivi/                    # Mémoire de la mise à jour, non copiée dans le site
│   ├── events.json               # Événements, collectés par `npm run scrape-events`
│   ├── etat-agenda.json          # Compte rendu de la dernière collecte, par source
│   ├── associations.json         # Associations et rendez-vous réguliers, relevés à la main
│   ├── premiere-liste.json       # Première liste saisie à la main, réduite à ce qui reste utilisable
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

# Tests unitaires (Vitest)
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

Tests unitaires :

| Fichier | Ce qui est vérifié |
|---------|--------------------|
| `app/src/lib/data/guide.test.ts` | Le guide : identifiants uniques, coordonnées, horaires et sources valides ; aucune note, fourchette de prix ou photo, plus rien qui vienne de Yelp |
| `app/src/lib/guide/filters.test.ts` | Filtres de l'explorateur, comptes d'adresses sans l'information, tri, élargissement |
| `app/src/lib/guide/hours.test.ts` | Horaires : ouvert maintenant, après minuit, nuit du dimanche au lundi, jours fériés |
| `app/src/lib/guide/genres.test.ts` | Chaque type de lieu des données a un nom en français et en anglais |
| `app/src/lib/guide/line.test.ts`, `links.test.ts` | Adresse, prix et heures selon la langue ; itinéraire, Instagram, issue GitHub préremplie |
| `app/src/lib/google/rating.test.ts` | Note Google en direct, avec des réponses simulées : champs demandés, lieu reconnu, rien sans clé, limite par IP |
| `app/src/lib/map/clusters.test.ts`, `streets.test.ts`, `quarters.test.ts` | Regroupement des points, fond de carte et métro, quartiers |
| `app/src/lib/geo/lyon-plan.test.ts`, `plan-view.test.ts` | Plan dessiné : arrondissements, position des adresses, cadrage, ordre des étapes ; photos de quartiers créditées, une par thème |
| `app/src/lib/soiree/vibes.test.ts` | Préparer une soirée : chaque ambiance propose des lieux qui lui correspondent et qui ne sont pas fermés ce soir-là |
| `app/src/lib/visite/visite.test.ts`, `generate.test.ts` | Visiter Lyon : fermetures, horaires, budget, distances, aucun doublon, toutes les combinaisons de durée et d'envies |
| `scripts/agenda/lecture.test.ts` | Collecte : chaque lecteur sur des extraits enregistrés (`scripts/agenda/echantillons/`), récurrences ICS, horaires écrits en toutes lettres |
| `scripts/lieux/lieux.test.ts` | Lieux : horaires en français, choix entre sources, corrections gardées, fermetures, garde-fou de 5 %, lecture des sites officiels, issue de surveillance, une seule fiche par lieu, aucun lien vers un domaine qui a changé de propriétaire |
| `scripts/agenda/collecte.test.ts` | Collecte : doublons, lieux du guide, source en panne, validation avant écriture |
| `app/src/lib/agenda/agenda.test.ts` | Filtres de l'agenda, flux calendrier, prochaines dates des rendez-vous réguliers, `data/associations.json`, formulaire de proposition |
| `app/src/lib/rag/retriever.test.ts` | Critères lus dans la conversation et appliqués à la recherche de l'assistant |
| `app/src/lib/rag/when.test.ts` | Jour et heure d'une question, en français et en anglais ; ouvert, fermé ou inconnu à ce moment |
| `app/src/app/api/chat/route.test.ts` | Route de l'assistant, avec un faux modèle : jour demandé, langue de la réponse, plafond du jour |
| `app/src/lib/rag/eval/evaluate.test.ts` | Calcul des mesures de l'évaluation, cohérence des questions annotées, chiffres de ce README |
| `app/src/lib/rag/requests.test.ts`, `assistant.test.ts` | Lieux nommés ou déjà cités, budget, métro, refus ; agenda, associations, retour de nuit, soirée en étapes |
| `app/src/lib/rag/eval/demandes.test.ts` | Planchers sur les 154 demandes, et chiffres du README comparés au code |
| `app/src/lib/chat/guard.test.ts`, `eval/redaction.test.ts` | Adresses inventées retirées de la réponse ; contrôles sur les réponses enregistrées |
| `app/src/lib/chat/chat.test.ts` | Assistant : repli d'un modèle à l'autre, délais, limites par IP |
| `app/src/lib/search/events.test.ts`, `app/src/lib/data/events.test.ts` | Agenda : événements à venir, source et date de chacun, rattachement à une adresse du guide |
| `app/src/lib/search/keywords.test.ts` | Mots entiers, au singulier ou au pluriel, sans accents |
| `app/src/lib/guide/find.test.ts` | Recherche : mots courants (« boîte de nuit », « pas cher »), quartiers, jours, fautes de frappe |
| `app/src/lib/soiree/plan.test.ts` | Préparer une soirée : ordre et heures, chaque étape ouverte à son heure |
| `app/src/lib/sorties/*.test.ts` | Sorties : personne ne modifie la réponse d'un autre, clés jamais lisibles, limites, liens acceptés ou refusés, partage des dépenses, aperçus sans adresse, lieux |
| `app/src/lib/calendar/ics.test.ts` | Fichiers `.ics` : heure de Paris, identifiant stable, échappement, lignes pliées ; liens Google et Outlook |
| `app/src/app/contrast.test.ts` | Couleurs des deux thèmes : contraste AA de chaque texte, 3:1 pour les éléments graphiques |
| `app/src/lib/utils/` | Dates de l'agenda, distances, mêmes clés de traduction dans les deux langues, configuration Vercel et PWA |

Tests de bout en bout (`app/e2e/`) : `guide.spec.ts` suit l'explorateur (rubriques, types, filtres dans l'adresse, adresses sans l'information, état vide), une fiche du soir et une fiche de jour, la carte et la sélection à emporter. `programme.spec.ts` vérifie la mise en page de 390 à 1440 px (six entrées et assistant sur l'accueil, aucun débordement ni bouton recouvert), le plan cliquable, le comparateur, le thème de nuit et le passage d'une réponse de l'assistant (enregistrée) à la carte. `visiter.spec.ts` compose un parcours, le modifie, le partage par son adresse, l'exporte et l'imprime. `sorties.spec.ts` crée une sortie, y répond depuis un second navigateur, vote, tranche et télécharge le `.ics` ; il rejoue aussi le changement d'appareil, la réponse à reconfirmer, les dépenses et les remboursements. `agenda.spec.ts` couvre les filtres de l'agenda, l'abonnement, la proposition d'événement et « Trouver son groupe ». `correctifs.spec.ts` rejoue les défauts de l'audit de décembre 2026 et les redirections des pages retirées. `soiree.spec.ts` parcourt « Préparer une soirée », `smoke.spec.ts` ouvre les pages principales. Playwright démarre `next start` lui-même et l'arrête à la fin.

`npm run test:live` (`app/e2e/live.spec.ts`) parcourt la démo déployée (`E2E_BASE_URL`, par défaut `https://lyon-inky.vercel.app`) : accueil, explorateur puis fiche d'un lieu, carte, comparateur, préparation de soirée, événements, mentions légales, version anglaise, bulle d'un lieu sur la carte dans les deux thèmes et `/api/guide`, en échouant à la moindre erreur de console. Une ressource tierce qui ne se charge pas est tolérée et notée dans le rapport.

Les captures de ce README (`docs/screenshots/`) se régénèrent avec `npm run build && npm run screenshots` (`app/e2e/screenshots.spec.ts`, ignoré par `npm run test:e2e`).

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

La démo en ligne est construite depuis la branche `master` (branche de production du projet Vercel). Un push sur `main` seul ne produit qu'un aperçu.

La collecte automatique (`.github/workflows/collecte.yml`) part de `main` : elle n'y ajoute qu'un commit de données, après les tests et le build, puis fusionne ce commit dans `master`, ce qui met le site à jour. Elle ne publie jamais de code. Pour mettre du code en ligne, pousser le même commit sur les deux branches :

```bash
git pull origin master             # contient déjà les données de main
git push origin master master:main # refusé si main a avancé entre-temps
```

---

## 🗃️ Pipeline données

Les scripts de `scripts/` se lancent depuis la racine avec `npx tsx` :

| Script | Rôle |
|--------|------|
| `scrape-events.ts`, `agenda/` | Agenda des événements, voir ci-dessous |
| `scrape-lieux.ts`, `lieux/` | Mise à jour des lieux et de leurs horaires, voir ci-dessous |
| `surveillance.ts` | Issue GitHub quand une source échoue deux fois de suite |
| `guide/construire.mjs` | Première construction du guide. Ne sert plus qu'à tout refaire (`RECONSTRUIRE=1`) ; ses règles de classement (`guide/classer.mjs`) servent aussi à la mise à jour |

```bash
npm ci                             # dépendances de la racine
npm run scrape-events              # met à jour data/events.json et data/etat-agenda.json
npm run scrape-events -- --essai   # lit les sources sans rien écrire
npm run scrape-lieux               # met à jour les lieux (10 à 20 minutes)
npm run scrape-lieux -- --essai    # compte rendu sans rien écrire
```

### Ce qui tourne tout seul

`.github/workflows/collecte.yml`, à 05:17 UTC : l'agenda le lundi et le jeudi ; les lieux le lundi, et de nouveau le jeudi si une source était en panne. On peut aussi la lancer à la main depuis l'onglet Actions. `data/etat-agenda.json` et `data/etat-lieux.json` donnent pour chaque source le dernier succès, le nombre lu, l'erreur et le nombre d'échecs de suite. À partir de deux, une issue s'ouvre ; elle se met à jour, puis se ferme quand la source répond.

### Mise à jour des lieux

| Source | Ce qu'on y lit | Condition |
|--------|----------------|-----------|
| OpenStreetMap, par les serveurs Overpass d'OpenStreetMap France ou de Private.coffee | Nouveaux lieux, horaires, contact, fermetures | ODbL |
| ONLYLYON Tourisme (data.grandlyon.com) | Nouveaux lieux, horaires écrits en français (`lieux/horaires-fr.ts`), contact | Licence Ouverte 2.0 |
| Métropole de Lyon | Horaires des piscines et des parcs de Villeurbanne, contours des arrondissements | Licence Ouverte 2.0 |
| Répertoire SIRENE | Établissements fermés, un quart des commerces chaque semaine | Licence Ouverte 2.0 |
| Site officiel du lieu | Horaires, quand aucune autre source n'en donne : schema.org, sinon un tableau de jours et d'heures sans ambiguïté | `robots.txt` et réserve de fouille (`tdm-reservation`) respectés, une page à la fois, relu une fois par mois |

- **Corrections à la main.** `data/suivi/lieux.json` retient ce que la dernière collecte a écrit. Une valeur différente dans la fiche a été corrigée par quelqu'un : elle n'est plus jamais remplacée. Les citations, prix, incontournables (`visite`) et doublons ne sont pas touchés.
- **Fermetures.** Un lieu sort du guide seulement si une source le dit fermé ; il passe alors dans `data/fermes.json`. Les cas douteux (supprimé de la carte, fermé au registre mais encore sur la carte, site qui renvoie ailleurs) vont dans `data/suivi/a-relire.json` et rien ne change.
- **Panne.** Une source qui ne répond pas ne change rien.
- **Garde-fou.** Si plus de 5 % des fiches changent, disparaissent ou apparaissent, rien n'est écrit et l'exécution échoue. Après lecture du compte rendu, la relancer avec « accepter » (`--accepter`).
- **Horaires.** Chaque fiche porte `horaires_source` : le nom, l'adresse, la date donnée par la source et le jour de lecture. Quand deux sources se contredisent, la plus récente datée l'emporte ; sinon `horaires_a_verifier` vaut `true`. Les plages (`ouvertures`) sont celles de la semaine en cours, saison comprise.

### Collecte de l'agenda

`scripts/agenda/` contient un module par source (`sources/`) et un lecteur par format (`lecteurs/` : ICS, OpenAgenda, JSON-LD, WordPress). Seuls le titre, la date, le lieu, le prix et le lien sont gardés.

| Source | Format | Condition |
|--------|--------|-----------|
| Crous de Lyon | WordPress | Reproduction non lucrative, source et date citées, sans image |
| Ville de Villeurbanne, médiathèques, Le Rize, agenda culturel, Cultural Stage | OpenAgenda | Licence Ouverte 2.0 |
| Lyon Tech Hub, Aldil, LDLC ASVEL, AAA Lyon | ICS | Calendriers publics proposés à l'abonnement |
| Ville de Lyon, ONLYLYON Tourisme | HTML et JSON-LD | `robots.txt` ouvert, aucune clause contre l'extraction trouvée le 24/12/2026 |
| La Rayonne | HTML | Reprise non commerciale autorisée par ses mentions légales, nom, source et lien cités |
| Le Petit Salon, La Clef de Voûte, Paddy's Corner | schema.org | Programme publié par le lieu lui-même, `robots.txt` ouvert, aucune clause contre la reprise trouvée le 24/12/2026 |
| Associations | `data/associations.json` | Rendez-vous réguliers relevés à la main, calculés sur huit semaines, hors jours fériés |

Le relevé complet des sources étudiées, avec leurs conditions, est dans `data/sources/sources-agenda.json`. Pour en ajouter une : lire ses conditions et son `robots.txt`, écrire un module qui expose `id`, `nom`, `page`, `condition` et `lire()`, l'inscrire dans `sources/index.ts`, ajouter un extrait et un test.

Une source en panne garde ses événements à venir de la fois précédente et apparaît comme telle dans l'agenda. Le résultat est validé avant d'être écrit ; si la moitié des sites ne répondent pas, le workflow échoue. Au build, `app/scripts/copy-data.mjs` copie `data/*.json` dans `app/data/`.

`app/src/lib/agenda/vacances.ts` contient les vacances scolaires de Lyon jusqu'à l'été 2028, à prolonger ensuite.

---

## 🤝 Contribuer

Ce projet est personnel. Pour corriger une adresse ou demander son retrait, utiliser « Signaler une erreur » au bas de sa fiche : le lien ouvre une issue GitHub déjà remplie.

---

## 📜 Licence

Code sous licence [MIT](LICENSE). `data/lieux.json`, `data/adresses.json` et `data/redirections.json` dérivent en partie d'OpenStreetMap et sont donc sous licence [ODbL](https://opendatacommons.org/licenses/odbl/) : © les contributeurs d'OpenStreetMap ; ONLYLYON Tourisme et Congrès, Licence Ouverte 2.0 ; Insee, base SIRENE, Licence Ouverte 2.0. Les événements restent soumis aux conditions de leurs sources. Voir aussi les [mentions légales](./app/src/app/%5Blocale%5D/mentions-legales/page.tsx).
