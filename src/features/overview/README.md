# Vue générale

Les composants reçoivent les données et les actions métier par leurs props. Ils
ne lisent ni l'API ni le stockage. `App` reste propriétaire du budget persistant.

- `OverviewView.tsx` compose les panneaux, les soldes des comptes et la ventilation
  par catégorie. Il réexporte les filtres et le registre pour préserver les imports
  existants de l'application et des tests.
- `OverviewFilterPanel.tsx` affiche le périmètre et ses statistiques. La sélection
  et les règles de filtrage restent dans `overviewFilters.ts`.
- `OverviewManagementPanel.tsx` affiche les repères mensuels, leurs explications et
  les alertes. Les calculs restent dans `monthlyMonitoring.ts` et le domaine.
- `OverviewTransactionsSection.tsx` pilote le registre, la sélection et les
  brouillons individuels/groupés. Il appelle les actions de création et de mise à
  jour uniquement après validation, et signale les modifications non enregistrées
  via `onDirtyChange` pour protéger la navigation extérieure.
- `TransactionEditors.tsx` contient les formulaires et les commandes de création
  rapide. Ces composants affichent les brouillons et émettent des modifications ;
  ils n'enregistrent pas eux-mêmes les transactions.
- `transactionEditModel.ts` contient les types, les valeurs initiales et les
  transformations de brouillons, tags et filtres de saisie. Il ne dépend pas de
  React ; la création d'identifiants et la date par défaut utilisent toutefois
  l'environnement d'exécution.
- `ConfirmDiscardDraft.tsx` affiche le dialogue natif de confirmation d'abandon.
  L'action demandée reste en attente ; Échap ou « Continuer la saisie » conserve
  le brouillon. Le navigateur gère la modalité et le focus, sans bloquer JavaScript.

Le registre conserve un brouillon modifié même si son opération sort du filtre,
et fige les opérations visées pendant une édition groupée. Les totaux continuent
à décrire le périmètre enregistré, sans inclure un nouveau brouillon. Une création
rapide de catégorie ou de tag reste une action indépendante du brouillon.

La prop optionnelle `addTransactionRequest` ouvre un nouveau brouillon quand elle
reçoit une valeur non nulle différente de la dernière traitée, y compris au montage.
Elle n'enregistre rien et respecte la confirmation d'abandon d'un brouillon existant.
Le parent remet la demande à zéro lors des navigations ordinaires, pour éviter de
la rejouer au prochain montage ; zéro réarme aussi une nouvelle demande identique.

Les classes CSS restent communes pour conserver le rendu. Le registre conserve
encore son orchestration locale ; extraire un hook n'est utile que si cette logique
doit être réutilisée. Les tests de parcours `transactionEditing.test.tsx` couvrent
les engagements d'enregistrement et la protection des brouillons.
