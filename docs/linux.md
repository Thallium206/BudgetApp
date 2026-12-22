# Installer BudgetApp sur Linux

Pour Debian sur le réseau privé `192.168.0.36`, voir la
[configuration LAN et mises à jour Git](debian-lan.md).

L’application utilise un seul budget partagé entre vos appareils, accessible avec un identifiant et un mot de passe. Elle ne gère pas plusieurs utilisateurs avec des budgets séparés. Le serveur conserve les données ; le navigateur reçoit l’interface et le budget après authentification.

## Installation avec Docker Compose

1. Installer Docker et le plugin Compose sur le serveur.
2. Copier le projet (sans `node_modules`, `data`, `backups`, `old`, `.git` ni l’ancien `BudgetApp.html`). Les données seront transférées séparément via un export `.dodo`.
3. Copier `.env.example` vers `.env`, renseigner le domaine HTTPS dans `APP_ORIGIN`, un identifiant et un mot de passe d’au moins 16 caractères. Garder `.env` privé, par exemple avec `chmod 600 .env`.
4. Construire et démarrer :

```sh
docker compose up -d --build
```

Le port est publié uniquement sur `127.0.0.1:3001`. Un reverse proxy HTTPS doit être installé sur le serveur, par exemple Caddy. Adapter `deploy/Caddyfile.example` au domaine réel, configurer son DNS et les ports 80/443. Le domaine du proxy doit correspondre exactement à `APP_ORIGIN`.

L’application utilise l’authentification HTTP du navigateur. Les requêtes vers l’interface, l’API et les exports exigent le mot de passe. Le serveur refuse le mode production sans mot de passe suffisamment long ou sans origine HTTPS. HTTPS est terminé par le reverse proxy.

## Transférer le budget

Faire un export complet `.dodo` depuis l’instance locale. Copier cet export sur le serveur, puis l’injecter dans la base vide :

```sh
docker compose cp mon-budget.dodo budgetapp:/tmp/initial.dodo
docker compose exec budgetapp node scripts/data.mjs import /tmp/initial.dodo
docker compose exec budgetapp rm /tmp/initial.dodo
```

L’import refuse de remplacer une base déjà initialisée. Ouvrir ensuite l’adresse HTTPS depuis les appareils et vérifier le nombre de transactions. Ne continuer à saisir sur l’ancienne instance locale qu’en sachant que sa base est distincte : le passage au serveur n’installe pas une synchronisation entre les deux bases.

## Sauvegarder et mettre à jour

La base est conservée dans le volume `budget-data`, indépendamment de l’image Docker. Ne pas supprimer ce volume (`docker compose down -v`) pour une mise à jour.

```sh
docker compose exec budgetapp node scripts/data.mjs export /tmp/budget-2026-12-03.dodo
docker compose cp budgetapp:/tmp/budget-2026-12-03.dodo ./budget-2026-12-03.dodo
docker compose up -d --build
```

Choisir un nouveau nom à chaque export. Conserver les sauvegardes sur un support distinct. Pour sauvegarder les fichiers SQLite directement, arrêter l’application avant la copie et conserver les fichiers associés ; l’export `.dodo` permet une sauvegarde cohérente pendant que le serveur fonctionne.

## Installation sans Docker

Installer Node.js 24, exécuter `npm ci` puis `npm run build`. Lancer `server/index.mjs` avec un service systemd, un répertoire de travail fixe et un compte dédié. Définir `NODE_ENV=production`, `APP_ORIGIN`, `BUDGETAPP_USER`, `BUDGETAPP_PASSWORD` et `DATA_DIR` dans un fichier d’environnement privé. Garder `HOST=127.0.0.1` derrière le reverse proxy. Le compte du service doit pouvoir écrire dans `DATA_DIR`.

La configuration de déploiement est fournie pour l’installation future ; aucun serveur distant n’a été modifié pendant la migration.
