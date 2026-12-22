# Repères pour faire évoluer BudgetApp

## Parcours

L'accueil est le tableau de bord : flux du mois, évolution sur six mois, principales
sorties, dernières opérations et soldes enregistrés. Le mois choisi reste en mémoire
pendant la navigation de la session. Une catégorie ou « Tout voir » ouvre le registre
avec le périmètre correspondant. Les opérations restent l'espace de travail détaillé ;
les repères mensuels et rappels y sont disponibles dans un panneau repliable.

## Où modifier quoi

| Besoin                                          | Module                                                      |
| ----------------------------------------------- | ----------------------------------------------------------- |
| Navigation, cadre, affichage mobile             | `src/app/AppFrame.tsx`, `appFrame.css`                      |
| Indicateurs du tableau de bord                  | `src/features/dashboard/dashboardModel.ts`                  |
| Présentation du tableau de bord                 | `src/features/dashboard/DashboardView.tsx`, `dashboard.css` |
| Données dérivées des analyses et du registre    | `src/features/overview/useBudgetReports.ts`                 |
| Filtres et leur interface                       | `overviewFilters.ts`, `OverviewFilterPanel.tsx`             |
| État du registre et coordination des brouillons | `OverviewTransactionsSection.tsx`                           |
| Formulaires de saisie                           | `TransactionEditors.tsx`                                    |
| Transformations de brouillons                   | `transactionEditModel.ts`                                   |
| Confirmation modale accessible                  | `src/shared/ConfirmDialog.tsx`                              |
| Sauvegarde et conflits                          | `src/modules/userData/`, `server/`                          |

Les vues ne sauvegardent pas directement : elles transmettent des actions au
contrôleur `App.tsx`, qui reste propriétaire du budget persistant. Les brouillons
restent locaux au registre jusqu'à validation. Les calculs du tableau de bord sont
purs et testés séparément. Les calculs identiques des analyses et des réglages
partagent le même résultat mémorisé.

Les écrans secondaires sont chargés à la demande avec React.lazy. Le format de
sauvegarde, les routes serveur et le stockage SQLite restent compatibles.

## Règles à préserver

- Les montants sont des centimes entiers.
- Le tableau de bord affiche les sorties **brutes** ; les remboursements positifs
  sont des entrées. Les analyses par catégorie peuvent présenter un solde net.
- La catégorie `transfert` est exclue des flux du tableau de bord, pas des soldes.
- Une absence de données n'est pas une preuve d'absence de dépenses ; aucun mois
  incomplet n'est extrapolé dans le tableau de bord.
- Une nouvelle opération n'est persistée qu'après validation. Annuler un brouillon
  ne doit jamais créer de transaction. La création rapide d'un tag ou d'une catégorie
  reste une action indépendante.
- Les changements de périmètre ne doivent pas effacer un brouillon modifié.

## Vérification et limites

Exécuter `npm run test:all` et `npm run build`, puis vérifier les parcours sur
ordinateur et petit écran. Les tests de dialogue simulent l'ouverture dans jsdom ;
le focus, Échap et la navigation doivent également être vérifiés au navigateur.

`App.tsx` contient encore les mutations transversales d'import et de réglages.
Leur extraction future devra préserver les mises à jour coordonnées des opérations,
des catégories et de la mémoire de classement. Les styles historiques restent dans
`application.css` ; les nouveaux écrans ont leurs propres feuilles de style.
