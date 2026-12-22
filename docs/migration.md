# Migration vers la version web avec serveur

Migration effectuée le 3 décembre 2026.

## Sauvegarde préalable

Le dossier `backups/before-web-migration-2026-12-03T12-38-07-544Z/` contient :

- le fichier HTML original et les exports `.dodo` disponibles ;
- les données initialement intégrées au HTML, en JSON et `.dodo` ;
- une copie SQLite en lecture seule des trois stockages Firefox associés aux versions de BudgetApp ;
- leurs valeurs décodées, ainsi que les exports complets correspondants ;
- `firefox-current-budget.dodo`, export du stockage associé au chemin actuel du projet ;
- `transactions.csv`, lecture tabulaire des transactions de cet export ;
- les manifestes contenant les provenances, quantités et empreintes SHA-256.

Le stockage Firefox actuel et `my_budget_2026-09-28_14-08-01.dodo` contiennent les mêmes données, hormis la date de l’export : **1 795 transactions, 4 comptes suivis, 20 catégories, 212 entrées de mémoire de classement et 1 tag dans le catalogue**. Le stockage du navigateur n’a pas été modifié. Les anciennes origines Firefox ont été exportées séparément, sans fusion de budgets.

## Reprise du code

Les sources TypeScript/React ont été récupérées dans l’historique Git (`892bf81`). Les corrections plus récentes du HTML ont été reportées dans les modules : thème clair/sombre, filtres par tags et sous-catégories, classifications CSV/Excel et confirmation des imports. Les données privées ne sont plus intégrées aux fichiers de l’interface compilée.

SQLite conserve les collections principales dans des tables distinctes (`transactions`, `categories`, `classification_memory`, `account_balance_checks`) et les autres catalogues/réglages dans les métadonnées du budget. Les lignes gardent leur contenu JSON et leur ordre pour préserver les champs historiques. L’enregistrement complet est atomique et porte un numéro de révision.

La base locale a été initialisée à partir de `firefox-current-budget.dodo`. Une comparaison complète après ouverture de l’interface a confirmé l’identité des données et l’absence de réécriture au chargement.

## Validation finale

- Construction de production réussie et 75 tests automatisés réussis.
- Parcours de sauvegarde vérifié dans une instance isolée : création et modification d’une transaction fictive, enregistrement par l’API, puis récupération après rechargement.
- Interface vérifiée sur ordinateur et à une largeur de 390 pixels, sans débordement horizontal du document.
- Configuration Compose validée. Le conteneur Linux n’a pas été exécuté : le moteur Docker de ce PC était arrêté.
- L’ancienne application HTML reste identique à sa copie de sauvegarde ; la base réelle reste à sa révision initiale, identique à l’export Firefox.
