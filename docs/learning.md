# Apprentissage local des transactions

## Première phase : évaluation et choix manuels

Le moteur propose les **catégories et bénéficiaires** dans Import & export. Il ne remplace pas les règles actuelles, ne préremplit rien automatiquement et ne décide jamais qu’une transaction est un doublon. Chaque proposition exige un clic explicite ; l’enregistrement de la transaction reste soumis à confirmation. Tags, sous-catégories et champs variables restent gérés par le parcours existant.

Un classificateur bayésien naïf multinomial apprend les mots et trigrammes du libellé bancaire original, le compte, le signe et une tranche de montant. Si le libellé bancaire manque, il utilise la description enregistrée. Les catégories, tags et bénéficiaires corrigés ne sont jamais des variables d’entrée. Le bénéficiaire est une cible distincte de la catégorie.

Seules les opérations déjà enregistrées participent à l’apprentissage ; jamais les fichiers en cours d’import ou les propres prédictions du modèle. Les catégories archivées/« À classer » sont exclues. Une classe nécessite trois exemples. Les répétitions identiques du même jour sont dédupliquées pour ne pas gonfler leur poids. Le modèle peut s’abstenir si le libellé ne contient pas assez de fragments connus.

## Mesure et limites

Environ 80 % des exemples les plus anciens servent à entraîner un modèle d’évaluation ; les plus récents sont réservés au test, sans séparer les opérations d’une même date. Minimum : 20 exemples d’entraînement et 10 de test. Une classe inconnue ou une abstention compte comme erreur. Le rapport donne les premiers choix corrects, le top 3, la couverture, une moyenne par catégorie et les résultats bénéficiaire.

Le modèle utilisé pour proposer les choix est ensuite entraîné sur tout l’historique disponible. Le test reste calculé sur un modèle séparé qui n’a pas vu les exemples évalués. Les scores internes de classement **ne sont pas des probabilités calibrées** et ne sont donc pas affichés comme une confiance en pourcentage. Les pourcentages visibles sont uniquement les taux réellement mesurés sur le test.

La référence affichée prédit toujours la catégorie la plus fréquente du jeu d’entraînement : ce n’est pas une comparaison avec le moteur de similarité actuel. L’activation d’un futur préremplissage ML devra également comparer ce moteur existant sur le même jeu, examiner les erreurs et calibrer les seuils. Les résultats peuvent être optimistes si les anciens libellés bancaires sont absents et les descriptions ont été réécrites ; ils ne garantissent pas la qualité de futurs imports.

## Exécution et stockage

- Aucune dépendance ML supplémentaire, aucun GPU, aucune requête vers une IA externe.
- Entraînement dans un worker Node séparé du serveur HTTP au démarrage puis 20 secondes après le dernier enregistrement du budget. Les corrections remplacent les anciens exemples lors du réentraînement.
- Un modèle devenu obsolète n’est pas utilisé pour les prédictions. L’interface actualise l’état pendant l’apprentissage. Un délai maximal borne le travail du worker.
- Cache privé : `<DATA_DIR>/learning/model.json`, remplacement atomique, permissions fichier 0600 / répertoire 0700. Il contient des informations dérivées du budget et doit rester privé.
- Le modèle survit aux déploiements via le volume de données Docker. Il est régénérable depuis le budget : les sauvegardes SQLite et `.dodo` ne contiennent pas le cache du modèle.
- Aucune écriture du moteur dans les tables de budget, les notes ou l’historique des révisions.
- En cas d’indisponibilité, les suggestions habituelles restent utilisables. Cache absent/corrompu : régénération au démarrage.

## API interne authentifiée

`GET /api/learning` : état et métriques, sans transactions.

`PUT /api/learning/predict` : `{ description, accountId, amountCents }`, en-tête `X-BudgetApp-Request: 1` et protection d’origine identiques aux autres routes. Le corps est borné et les champs étrangers sont ignorés. Retourne jusqu’à trois catégories et trois bénéficiaires. Cette route ne sauvegarde pas la transaction.
