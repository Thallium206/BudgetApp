# Révision des imports — demandes du carnet du 29 décembre 2026

- Recherche libre : dates ISO et françaises (`31/12/2026`, `31-12-2026`, `31.12.2026`), dates partielles, montants et libellés. Un sélecteur de date permet aussi un filtrage exact.
- Rapprochement : une date à un ou deux jours près est un signal fort, y compris au changement de mois ou d’année. Même compte, même montant et identité similaire renforcent le score. Les doublons proches sont signalés et restent à confirmer manuellement ; aucune fusion automatique.
- Préremplissage : catégorie, sous-catégorie, bénéficiaire et tags à partir de 85 % de confiance. Les champs variables non réutilisables ne sont pas recopiés. L’enregistrement exige toujours une confirmation.
- Comparaisons : les modifications du budget dans Opérations recalculent les suggestions de la session d’import en cours. Les champs modifiés manuellement et les lignes déjà confirmées sont conservés. Une correspondance supprimée redevient une proposition à vérifier.
- Parcours : ordre stable du plus récent au plus ancien ; confirmer ou ignorer sélectionne la prochaine ligne à traiter en remontant. La sélection est ramenée dans la zone visible.
- Historique : l’onglet Historique du compte filtre sur le compte de l’import, permet de chercher sur tout l’historique et d’afficher les résultats suivants par groupes de 50. La case du compte permet d’élargir aux autres comptes.
- Statuts : bleu pour les nouvelles propositions, orange pour les doublons possibles, vert avec coche pour les confirmations. Les libellés restent explicites sans dépendre de la couleur.
- Transferts : suppression du contrôle séparé d’exclusion. La catégorie transfert est désélectionnée à l’ouverture et à la réinitialisation des filtres. La resélectionner la réinclut dans les opérations et les analyses. Les soldes de comptes conservent leur historique complet.

## Vérification

Tests de recherche, seuil, décalage calendaire, non-classés, réactualisation sans perte des brouillons, suppression de correspondance, ordre de traitement, pagination et filtres de catégories. Parcours navigateur sur une base de test séparée : import CSV, rapprochement à deux jours, recherche française, historique du compte et confirmation de la plus ancienne ligne. Aucun import de données locales vers le serveur réel.
