# Carnet partagé

Les notes sont conservées dans SQLite, dans les tables `project_notes` et
`project_note_imports`, indépendamment du budget. Leur installation ne modifie
aucune opération, aucun réglage ni aucune révision du budget.

## Utilisation

Ouvrir Notes charge le carnet du serveur si aucun brouillon n'est en cours.
Le bouton **Enregistrer les notes** publie les modifications, y compris le texte
d'une nouvelle note encore dans le formulaire. Fermer le carnet conserve le
brouillon. Une copie de secours locale permet de le retrouver après rechargement.
**Actualiser les notes** récupère les changements des autres appareils ; abandonner
un brouillon demande une confirmation. Il n'y a pas de synchronisation en temps réel.

Au premier chargement de la nouvelle application dans le navigateur d'origine,
les anciennes notes de `budgetapp.project-notes.v1` sont envoyées au serveur.
La copie locale reste intacte. Un registre de migration empêche les doublons en
cas de nouvelle ouverture, de réponse réseau perdue ou de suppression ultérieure
de la note sur le serveur. Des copies locales différentes sont conservées séparément.
Un navigateur ouvert sur une autre adresse ne peut pas accéder à ces anciennes
notes : rouvrir l'adresse d'origine pour déclencher leur transfert.

## API authentifiée

- `GET /api/notes` retourne `{revision, notes}`.
- `PUT /api/notes` reçoit `{revision, notes}` ; la révision doit être celle lue.
- `PUT /api/notes/import` reçoit `{notes}` pour la migration locale idempotente.

Chaque note contient `id`, `text`, `done`, `createdAt` et `updatedAt`.
Les dates sont gérées par le serveur. Les écritures nécessitent un contenu JSON,
le même contrôle d'origine que le budget et l'en-tête `X-BudgetApp-Request: 1`.
Un conflit renvoie HTTP 409, sans écrire ni effacer le brouillon de l'utilisateur.
L'accès utilise les identifiants de BudgetApp, jamais ceux de SSH.

## Sauvegardes

Le déploiement conserve le volume existant et effectue une sauvegarde SQLite
complète, incluant les notes et leur registre de migration, avant remplacement.
Les exports `.dodo` concernent le budget seulement. Conserver les fichiers `.sqlite`
de sauvegarde sur un autre support pour une protection contre la panne du serveur.
Le script de déploiement installé dans `/usr/local/sbin` doit être mis à jour
explicitement lors de l'installation de cette version pour activer cette sauvegarde.
