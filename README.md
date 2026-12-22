# BudgetApp

Application web personnelle pour suivre les comptes, transactions, catégories et tags. L’interface existante est conservée ; les données sont désormais enregistrées dans une base SQLite sur le serveur, séparée du code et des fichiers publiés.

## Utiliser sur ce PC

Prérequis : Node.js 22.13 ou supérieur (Node.js 24 recommandé).

**Double-cliquer sur `Lancer BudgetApp.cmd`, à la racine du projet.** C’est le lanceur Windows : il installe les dépendances si nécessaire, compile la version à jour et ouvre le navigateur lorsque le serveur est prêt. Garder sa fenêtre ouverte pendant l’utilisation ; fermer la fenêtre ou appuyer sur Ctrl+C pour arrêter. En cas d’erreur, la fenêtre reste ouverte pour lire le message.

Les fichiers techniques à la racine (`index.html`, `package.json`, etc.) servent au projet. Il ne faut pas les ouvrir pour lancer l’application.

Pour un lancement manuel :

```sh
npm ci
npm run build
npm start
```

Ouvrir http://127.0.0.1:3001 dans Firefox ou un autre navigateur. Le serveur doit rester lancé pendant l’utilisation. La base locale a déjà été initialisée avec l’export Firefox lors de la migration.

Pour modifier le projet : `npm run dev`, puis http://127.0.0.1:5173. Le serveur de développement et l’API démarrent ensemble ; le port de l’API doit rester 3001 dans ce mode. Arrêter auparavant `npm start` si le port est occupé.

## Organisation

L’application s’ouvre sur un tableau de bord mensuel. Les espaces Opérations,
Analyses, Import & export et Réglages sont accessibles dans la navigation.
Voir les [repères d’architecture](docs/architecture.md) pour modifier un écran,
un calcul ou le parcours de saisie.

| Dossier                 | Contenu                                                                   |
| ----------------------- | ------------------------------------------------------------------------- |
| `src/features/`         | Écrans : vue générale, graphes, imports, paramètres et état de sauvegarde |
| `src/domain/`           | Calculs, modèle budgétaire, filtres et formats CSV/Excel/PDF              |
| `src/modules/userData/` | Format `.dodo`, accès à l’API et synchronisation                          |
| `src/shared/`           | Formats d’affichage et composants réutilisables                           |
| `src/styles/`           | Styles de l’application et de la sauvegarde                               |
| `server/`               | API HTTP, contrôle d’accès, validation et stockage SQLite                 |
| `scripts/`              | Démarrage en développement, import et export de la base                   |
| `data/`                 | Base privée `budget.sqlite` et fichiers SQLite associés, exclus de Git    |
| `backups/`              | Sauvegardes privées faites avant migration, exclues de Git                |
| `dist/`                 | Version compilée, seule partie servie au navigateur                       |

`old/BudgetApp.html` est conservé comme ancienne version de secours. Il ne contient pas les futures modifications de la version serveur. L’export historique `.dodo` est rangé dans `backups/`. `legacyStorage.ts` documente et teste l’ancien stockage navigateur ; l’application serveur ne l’utilise pas.

## Sauvegardes et récupération

L’application enregistre automatiquement les modifications. La barre en haut indique si elles sont enregistrées, en cours ou en échec. Un brouillon de secours est conservé dans le navigateur lorsqu’une modification n’a pas encore été enregistrée.

Le format `.dodo` contient toutes les données du budget, y compris les règles de classement et les réglages. Le CSV est pratique pour relire les transactions, mais ne remplace pas l’export complet.

```sh
npm run data:export -- backups/mon-budget.dodo
```

Le dossier de destination doit exister. L’export refuse d’écraser un fichier existant. Pour initialiser une **base vide** :

```sh
npm run data:import -- chemin/mon-budget.dodo
```

Pour remplacer un budget existant, exporter d’abord sa version actuelle puis utiliser la restauration `.dodo` de l’écran Import/export. Les 50 dernières sauvegardes sont aussi conservées dans SQLite. Les routes authentifiées `GET /api/revisions` et `GET /api/revisions/NUMERO` permettent de récupérer un ancien export. Ces versions restent dans la même base : conserver également des exports sur un autre support.

Deux appareils ne peuvent pas écraser silencieusement les modifications l’un de l’autre. En cas de conflit, exporter les changements de la session puis charger la version du serveur. La fusion automatique et la collaboration en temps réel ne sont pas implémentées. Le bouton « Actualiser le budget » recharge les changements faits ailleurs ; une nouvelle ouverture charge toujours la version du serveur.

## Vérification

```sh
npm run test:all
npm run build
```

Les tests couvrent les calculs historiques, les imports/exports, les filtres par tags/sous-catégories, la persistance SQLite, les conflits, les erreurs réseau et la protection des routes. `tests/tags-import-regression.cjs` reste le test historique du fichier HTML de secours.

Voir [l’installation Linux](docs/linux.md) et [le compte rendu de migration](docs/migration.md).
