# Collecte et mise à jour des données

Les scripts de `scripts/` se lancent depuis la racine avec `npx tsx` :

| Script | Rôle |
|--------|------|
| `scrape-events.ts`, `agenda/` | Agenda des événements, voir ci-dessous |
| `scrape-lieux.ts`, `lieux/` | Mise à jour des lieux et de leurs horaires, voir ci-dessous |
| `surveillance.ts` | Deux issues GitHub au plus : sources en panne deux fois de suite, fiches à relire |
| `en-ligne.ts` | Attend que le site serve les données publiées, sinon le passage finit en rouge |
| `guide/construire.mjs` | Première construction du guide. Ne sert plus qu'à tout refaire (`RECONSTRUIRE=1`) ; ses règles de classement (`guide/classer.mjs`) servent aussi à la mise à jour |

```bash
npm ci                             # dépendances de la racine
npm run scrape-events              # met à jour data/events.json et data/etat-agenda.json
npm run scrape-events -- --essai   # lit les sources sans rien écrire
npm run scrape-lieux               # met à jour les lieux (10 à 20 minutes)
npm run scrape-lieux -- --essai    # compte rendu sans rien écrire
```

## Ce qui tourne tout seul

`.github/workflows/collecte.yml`, à 05:17 UTC : l'agenda le lundi et le jeudi ; les lieux le lundi, et de nouveau le jeudi si une source était en panne. On peut aussi la lancer à la main depuis l'onglet Actions. `data/etat-agenda.json` et `data/etat-lieux.json` donnent pour chaque source le dernier succès, le nombre lu, l'erreur et le nombre d'échecs de suite. À partir de deux, une issue s'ouvre ; elle se met à jour, puis se ferme quand la source répond.

Le passage lit la branche `master` et n'y ajoute qu'un commit de données, après les tests et la construction du site. Il ne publie jamais de code. Une seconde issue liste les fiches à relire, les plus montrées d'abord, et les échéances de `data/suivi/echeances.json`.

## Mise à jour des lieux

| Source | Ce qu'on y lit | Condition |
|--------|----------------|-----------|
| OpenStreetMap, par les serveurs Overpass d'OpenStreetMap France ou de Private.coffee | Nouveaux lieux, horaires, contact, fermetures | ODbL |
| ONLYLYON Tourisme (data.grandlyon.com) | Nouveaux lieux, horaires écrits en français (`lieux/horaires-fr.ts`), contact | Licence Ouverte 2.0 |
| Métropole de Lyon | Horaires des piscines et des parcs de Villeurbanne, contours des arrondissements | Licence Ouverte 2.0 |
| Répertoire SIRENE | Établissements fermés, un quart des commerces chaque semaine | Licence Ouverte 2.0 |
| Site officiel du lieu | Horaires, comparés à ceux de la fiche : schema.org, sinon un tableau de jours et d'heures sans ambiguïté. Lien masqué quand le domaine est à vendre, disparu ou repris par un autre | `robots.txt` et réserve de fouille (`tdm-reservation`) respectés, une page à la fois, relu une fois par mois |

- **Corrections à la main.** `data/suivi/lieux.json` retient ce que la dernière collecte a écrit. Une valeur différente dans la fiche a été corrigée par quelqu'un : elle n'est plus jamais remplacée. `data/suivi/decisions.json` garde les choix faits après lecture d'un site : domaine accepté, lien ou horaires confirmés. Les citations, prix, incontournables (`visite`) et doublons ne sont pas touchés.
- **Fermetures.** Un lieu sort du guide seulement si une source le dit fermé ; il passe alors dans `data/fermes.json`. Les cas douteux (supprimé de la carte, fermé au registre mais encore sur la carte, site qui renvoie ailleurs) vont dans `data/suivi/a-relire.json` et rien ne change.
- **Panne.** Une source qui ne répond pas ne change rien.
- **Garde-fou.** Si plus de 5 % des fiches changent, disparaissent ou apparaissent, rien n'est écrit et l'exécution échoue. Après lecture du compte rendu, la relancer avec « accepter » (`--accepter`).
- **Horaires.** Chaque fiche porte `horaires_source` : le nom, l'adresse, la date donnée par la source et le jour de lecture. Quand deux sources se contredisent, la plus récente datée l'emporte ; sinon `horaires_a_verifier` vaut `true`. Les plages (`ouvertures`) sont celles de la semaine en cours, saison comprise.

## Collecte de l'agenda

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

Pour ajouter une source : lire ses conditions et son `robots.txt`, écrire un module qui expose `id`, `nom`, `page`, `condition` et `lire()`, l'inscrire dans `sources/index.ts`, ajouter un extrait et un test.

Une source en panne garde ses événements à venir de la fois précédente et apparaît comme telle dans l'agenda. Le résultat est validé avant d'être écrit ; si la moitié des sites ne répondent pas, le workflow échoue. Au build, `app/scripts/copy-data.mjs` copie `data/*.json` dans `app/data/`.

`app/src/lib/agenda/vacances.ts` contient les vacances scolaires de Lyon jusqu'à l'été 2028, à prolonger ensuite.
