# Évaluation de la recherche

Avant de répondre, l'assistant lit les critères dans toute la conversation (type de lieu, cuisine, arrondissement, quartier ou station de métro, thème, budget, gratuité, accès en fauteuil, abri de la pluie, jour et heure) et s'en sert comme filtres sur tout le guide, soir et journée. Quand une fiche ne dit rien d'un critère, le lieu passe après ceux qui conviennent et le modèle doit dire que ce point est à vérifier. Les mots que la recherche n'a pas utilisés lui sont signalés de la même façon. Si moins de 3 lieux conviennent, il complète avec les plus proches, chacun étiqueté avec le critère qu'il ne respecte pas, et la consigne donnée au modèle est de le dire.

La recherche est mesurée sur 65 questions annotées (`app/src/lib/rag/eval/questions.json`) : 34 ont servi à la mise au point, 31 ont été gardées de côté pour un passage final unique.

Les scores sont dans le [README](../README.md#la-recherche-mesurée), où les tests les comparent au code.

- *Contraintes respectées* : part des lieux renvoyés (10 au plus) qui respectent tous les critères annotés de la question.
- *Rappel à 10* : lieux pertinents renvoyés, rapportés au nombre qu'il était possible de renvoyer.

Les questions ont changé avec les données. Sur les 50 de la première version, 16 portaient sur une fourchette de prix (« bar pas cher ») : cette information n'existe plus, elles ont été retirées. 31 questions sur la culture, le sport, les restaurants, les lieux pour étudier, le patrimoine, la nature et les boutiques ont été ajoutées, écrites et annotées avant toute modification de la recherche. Les scores ne se comparent donc pas à ceux des versions précédentes.

## Le jour et l'heure

« Lundi midi », « ce soir », « tomorrow at 9 », « le 14 juillet » : l'assistant compare les horaires de chaque fiche au moment demandé. Un lieu fermé à ce moment-là n'est plus donné comme convenant, un lieu sans horaires est signalé comme tel, et un jour férié est à vérifier.

32 autres questions le mesurent (`app/src/lib/rag/eval/horaires.json`), 18 en français et 14 en anglais, dont 16 gardées de côté.

| Recherche, sur ces 32 questions | Lieux donnés comme convenant | Dont fermés au moment demandé | Dont sans horaires, sans le dire | Rappel à 10 |
|---|---|---|---|---|
| Avant la lecture du jour et de l'heure | 308 | 89 | 29 | 64 % |
| **Assistant** | 295 | 0 | 0 | 100 % |

Au premier passage sur les questions gardées de côté, aucun lieu fermé et un rappel de 94 % : l'une d'elles avait été mal lue. La recherche a été corrigée et cette question versée à la mise au point ; le chiffre actuel n'est donc plus celui d'un premier passage. La fermeture se juge sur les horaires du guide, les mêmes que lit la recherche : si une fiche a des horaires faux, la réponse le sera aussi.

## Des demandes comme on les tape

« Je m'ennuie », « resto halal dans le 7e », « le deuxième est ouvert ? », « bowling puis resto puis bar », « comment rentrer à 3 h » : 154 demandes d'étudiants et de visiteurs (`app/src/lib/rag/eval/demandes.json`), en français et en anglais, avec argot et fautes. Une demande est juste si les trois premières propositions remplissent toutes l'attente et si ce que le guide ignore est dit. Est donné à tort un lieu présenté comme convenant alors que sa fiche ne le montre pas.

Les scores sont aussi dans le README.

Les 44 demandes gardées de côté ont été écrites avant le travail sur la recherche. Leur total a été regardé une fois en cours de route, le détail seulement au premier passage. Celle qui a échoué (« resto italien et ensuite un karaoké ») a été corrigée et versée à la mise au point.

## Le texte écrit par le modèle

La recherche se vérifie à chaque envoi, sans clé. Le texte se vérifie sur des réponses enregistrées, sans second modèle pour juger : identifiant inventé, mauvaise langue, plus de trois adresses, étape oubliée, lieu fermé dit ouvert, critère inconnu passé sous silence, note donnée, allusion à la consigne (`app/src/lib/chat/eval/`).

Sur les 9 réponses du site relevées le 25 décembre 2026, une contenait trois lieux inventés ; aucune n'en montre plus après le filtre. Deux parlaient de leur consigne, et l'une d'elles mélangeait les langues : la consigne a changé depuis. Avec la nouvelle, 15 réponses du modèle du site (`gemini-3.5-flash`) ont été enregistrées le même jour : aucune faute relevée par ces contrôles. Trois consignes ou données ont été reprises après une première série où une réponse sur la sécurité d'un quartier parlait de parcs ; ces 15 demandes servent donc de mise au point, pas de test.

```bash
cd app
npm run eval:rag              # questions de mise au point, sans clé d'API
npm run eval:rag -- --all     # avec les questions de test
npm run eval:redaction        # enregistre 15 réponses du modèle : appels payants, clé dans .env.local
```

Limites : les questions ont été écrites par l'auteur de la recherche ou pendant son audit, pas par de vrais utilisateurs ; un score proche de 100 % sur elles ne promet pas le même sur les leurs. La pertinence est déduite des champs des fiches, pas d'un avis humain sur chaque lieu. Le score de contraintes baisse aussi quand moins de 3 lieux existent, puisque la recherche complète la liste. Il n'y a pas de recherche vectorielle : 508 fiches sur 3 239 seulement ont une description à comparer.
