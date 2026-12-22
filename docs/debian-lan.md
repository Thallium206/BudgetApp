# Debian : serveur privé et mises à jour Git

Configuration préparée pour `192.168.0.36`, réseau `192.168.0.0/24`, dépôt
`Thallium206/BudgetApp`, branche `main`. Elle n'est pas activée automatiquement
par la présence de ces fichiers. Aucun mot de passe SSH n'est conservé ici.

## Fonctionnement

Le serveur consulte GitHub environ toutes les cinq minutes. Il archive le commit
dans un dossier distinct, compile l'application et lance les tests dans Docker.
Il exporte ensuite le budget existant, remplace le conteneur et vérifie l'interface
et l'API. Si le démarrage échoue, il remet l'image précédente. Une courte coupure
est possible pendant le remplacement. Une erreur de compilation conserve la
version en cours. Aucun accès entrant depuis Internet n'est nécessaire.

Le retour arrière concerne le code, pas les données : une future migration de
schéma incompatible devra prévoir sa propre procédure. Les anciennes images,
versions et sauvegardes sont conservées ; surveiller l'espace disque.

## Préparation initiale

1. Publier la version moderne du projet sur `main` : elle comprend `package.json`,
   `server`, `src`, `vendor` et les fichiers de déploiement. Vérifier les fichiers
   ajoutés avant publication. Ne pas ajouter les bases, exports, sauvegardes ou
   `.env`. L'ancien fichier `my_budget.dodo` est encore suivi dans l'historique Git
   local ; sa suppression actuelle ne l'efface pas de cet historique. Vérifier la
   confidentialité du dépôt avant toute ouverture au public.
2. Installer Docker Engine, Compose v2, Git et les certificats CA sur Debian.
   Vérifier `docker compose version`. Utiliser la procédure officielle Docker
   pour Debian : https://docs.docker.com/engine/install/debian/.
3. Créer `/opt/budgetapp/releases` et cloner le dépôt dans `/opt/budgetapp/repo`.
   Pour un dépôt privé, configurer sur le serveur une clé de déploiement GitHub
   limitée à la lecture de ce dépôt ; ne pas copier les identifiants personnels
   du PC. Vérifier la clé d'hôte GitHub avant de lui faire confiance.
4. Créer `/etc/budgetapp.env`, lisible uniquement par root (`chmod 600`), avec :

   ```dotenv
   APP_ORIGIN=https://192.168.0.36
   BUDGETAPP_USER=budget
   BUDGETAPP_PASSWORD=REMPLACER_PAR_UN_SECRET_UNIQUE_DE_16_CARACTERES_MINIMUM
   ```

   Utiliser un mot de passe propre à l'application, distinct de celui de SSH.
5. Depuis la copie du dépôt, installer les fichiers :

   ```sh
   install -m 755 deploy/lan/update.sh /usr/local/sbin/budgetapp-update
   install -m 644 deploy/lan/budgetapp-update.service /etc/systemd/system/
   install -m 644 deploy/lan/budgetapp-update.timer /etc/systemd/system/
   systemctl daemon-reload
   systemctl start budgetapp-update.service
   journalctl -u budgetapp-update.service -n 100 --no-pager
   ```

6. Vérifier la première installation avant d'activer les mises à jour :

   ```sh
   systemctl enable --now budgetapp-update.timer
   systemctl list-timers budgetapp-update.timer
   ```

Le script installé dans `/usr/local/sbin` et les unités systemd ne sont pas
remplacés par les mises à jour : leurs évolutions nécessitent une installation
explicite. Seul du code approuvé doit arriver sur `main` ; le serveur exécute son
Dockerfile et sa configuration Compose.

## Accès et données

Caddy écoute le port 443 uniquement sur l'adresse LAN indiquée. Il refuse les
clients hors du sous-réseau indiqué. Le port direct 3001 reste sur la boucle locale
du serveur. Aucune redirection de ports sur la box ne doit être ajoutée.

Caddy crée une autorité de certification locale. Pour utiliser
`https://192.168.0.36` sans alerte, installer son **certificat public racine** sur
chaque appareil concerné après l'avoir récupéré via SSH. Ne pas copier sa clé
privée. Dans le conteneur proxy, le certificat se trouve à
`/data/caddy/pki/authorities/local/root.crt`. Voir
https://caddyserver.com/docs/automatic-https#local-https.

Le volume Docker `budgetapp_budget-data` conserve SQLite et les exports
`backups/*.dodo`. Ne jamais supprimer les volumes lors d'une mise à jour.
Ces sauvegardes sont sur le même serveur : en copier régulièrement sur un autre
support. Le volume `budgetapp_caddy-data` conserve l'autorité locale.

La première installation crée un budget vide. Transférer le budget local par
export/import `.dodo` selon [l'installation Linux](linux.md#transférer-le-budget).
Le développement local et le budget du serveur restent indépendants.

Pour suspendre les mises à jour sans arrêter l'app :

```sh
systemctl disable --now budgetapp-update.timer
```

Pour une mise à jour immédiate : `systemctl start budgetapp-update.service`.
