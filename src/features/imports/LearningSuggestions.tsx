import { useEffect, useState } from "react";
import type { CategoryDefinition } from "../../domain/budgetModel";
import type { TransactionClassification } from "../../domain/transactionSimilarity";
import type { ReviewRow } from "./importReviewTypes";

interface Choice {
  label: string;
  name?: string;
  examples: number;
  strength: number;
}
interface Evaluation {
  available: boolean;
  reason?: string;
  training?: number;
  testing?: number;
  correct?: number;
  topThree?: number;
  suggested?: number;
  baselineCorrect?: number;
  beneficiary?: { correct: number; suggested: number; total: number };
}
interface Result {
  status: {
    mode: string;
    training: boolean;
    stale: boolean;
    error: boolean;
    examples: number;
    trainedAt: string | null;
    evaluation: Evaluation;
  };
  categories: Choice[];
  beneficiaries: Choice[];
}
const percent = (hits = 0, count = 0) =>
  count ? `${Math.round((hits * 100) / count)} %` : "—";

export function LearningSuggestions({
  row,
  categories,
  onApply,
  disabled,
}: {
  row: ReviewRow;
  categories: CategoryDefinition[];
  disabled: boolean;
  onApply: (classification: TransactionClassification) => void;
}) {
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let retry: ReturnType<typeof setTimeout> | undefined;
    setResult(null);
    setError(false);
    async function load() {
      try {
        const response = await fetch("/api/learning/predict", {
          method: "PUT",
          credentials: "same-origin",
          cache: "no-store",
          signal: controller.signal,
          headers: {
            "Content-Type": "application/json",
            "X-BudgetApp-Request": "1",
          },
          body: JSON.stringify({
            description: row.importedDescription,
            accountId: row.accountId,
            amountCents: row.amountCents,
          }),
        });
        if (!response.ok) throw new Error("Unavailable");
        const value: Result = await response.json();
        if (
          !value.status ||
          !Array.isArray(value.categories) ||
          !Array.isArray(value.beneficiaries)
        )
          throw new Error("Invalid response");
        if (controller.signal.aborted) return;
        setResult(value);
        if (
          value.status.training ||
          (value.status.stale && !value.status.error)
        )
          retry = setTimeout(load, 5000);
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
    }
    void load();
    return () => {
      controller.abort();
      clearTimeout(retry);
    };
  }, [
    row.id,
    row.importedDescription,
    row.accountId,
    row.amountCents,
    attempt,
  ]);
  const evaluation = result?.status.evaluation;
  return (
    <section className="learning-suggestions" aria-label="Apprentissage local">
      <div className="existing-match-heading">
        <h3>Apprentissage local</h3>
        <span>En évaluation</span>
      </div>
      <p>
        Le modèle apprend de tes opérations enregistrées. Il ne modifie aucun
        champ sans ton choix.
      </p>
      {error || result?.status.error ? (
        <p role="status">
          Le modèle est temporairement indisponible. Les suggestions habituelles
          restent utilisables.{" "}
          <button
            className="compact-button"
            type="button"
            onClick={() => setAttempt((value) => value + 1)}
          >
            Réessayer
          </button>
        </p>
      ) : !result || result.status.training || result.status.stale ? (
        <p role="status">
          Apprentissage en cours… Tes dernières corrections seront prises en
          compte.
        </p>
      ) : (
        <>
          <p>
            {result.status.examples} opérations utilisées · catégorie et
            bénéficiaire
          </p>
          {result.categories.length ? (
            <div className="learning-choices" aria-label="Catégories proposées">
              {result.categories.map((choice, index) => {
                const category = categories.find(
                  (item) => item.id === choice.label && !item.archived,
                );
                return category ? (
                  <button
                    className="secondary-button"
                    type="button"
                    key={choice.label}
                    disabled={disabled}
                    onClick={() =>
                      onApply({
                        ...row.classification,
                        category: category.name,
                        subcategory:
                          category.name === row.classification.category
                            ? row.classification.subcategory
                            : undefined,
                        customFields:
                          category.name === row.classification.category
                            ? row.classification.customFields
                            : undefined,
                      })
                    }
                  >
                    {index + 1}. {category.name}{" "}
                    <small>{choice.examples} exemples</small>
                  </button>
                ) : null;
              })}
            </div>
          ) : (
            <p>Pas assez d’exemples similaires pour proposer une catégorie.</p>
          )}
          {result.beneficiaries.length ? (
            <details>
              <summary>Bénéficiaires proposés</summary>
              <div className="learning-choices">
                {result.beneficiaries.map((choice) => (
                  <button
                    className="secondary-button"
                    type="button"
                    key={choice.label}
                    disabled={disabled}
                    onClick={() =>
                      onApply({
                        ...row.classification,
                        normalizedBeneficiary: choice.label,
                      })
                    }
                  >
                    {choice.label}
                    <small>{choice.examples} exemples</small>
                  </button>
                ))}
              </div>
            </details>
          ) : null}
        </>
      )}
      <details>
        <summary>Qualité mesurée sur ton historique</summary>
        {evaluation?.available ? (
          <>
            <p>
              Entraîné sur {evaluation.training} anciennes opérations, puis
              testé sur {evaluation.testing} opérations plus récentes tenues à
              l’écart. Les absences de proposition comptent comme des erreurs.
            </p>
            <dl className="learning-metrics">
              <div>
                <dt>Catégorie en premier choix</dt>
                <dd>
                  {percent(evaluation.correct, evaluation.testing)} (
                  {evaluation.correct}/{evaluation.testing})
                </dd>
              </div>
              <div>
                <dt>Catégorie parmi les trois choix</dt>
                <dd>{percent(evaluation.topThree, evaluation.testing)}</dd>
              </div>
              <div>
                <dt>Référence : toujours la catégorie la plus fréquente</dt>
                <dd>
                  {percent(evaluation.baselineCorrect, evaluation.testing)}
                </dd>
              </div>
              <div>
                <dt>Bénéficiaire en premier choix</dt>
                <dd>
                  {percent(
                    evaluation.beneficiary?.correct,
                    evaluation.beneficiary?.total,
                  )}
                </dd>
              </div>
            </dl>
            <p>
              Ces résultats ne garantissent pas les prochaines propositions.
              Cette référence simple n’est pas le moteur de rapprochement
              actuel. Le préremplissage automatique par ce modèle reste
              désactivé.
            </p>
          </>
        ) : (
          <p>
            {evaluation?.reason ??
              "Mesure disponible après le premier apprentissage."}
          </p>
        )}
      </details>
    </section>
  );
}
