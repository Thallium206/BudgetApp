import { CircleAlert } from "lucide-react";
import type { CategoryBalanceAlert } from "../../domain/financeReports";
import {
  formatAmount,
  formatCount,
  formatNumber,
  formatSignedAmount,
} from "../../shared/formatters";
import type { MonthlyMonitoringSummary } from "./monthlyMonitoring";

export function OverviewManagementPanel({
  summary,
}: {
  summary: MonthlyMonitoringSummary;
}) {
  const warnings = summary.alerts.filter((alert) => alert.tone === "warning");
  const reminders = summary.alerts.filter((alert) => alert.tone !== "warning");
  const renderAlert = (alert: MonthlyMonitoringSummary["alerts"][number]) => (
    <article
      className={`management-alert-card alert-${alert.tone}`}
      key={alert.id}
    >
      <span className="management-alert-dot" />
      <div>
        <strong>{alert.title}</strong>
        <p>{alert.detail}</p>
      </div>
    </article>
  );
  return (
    <section className="management-panel">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Pilotage</p>
          <h2>Repères pour gérer le mois</h2>
        </div>
        <span className="section-note">
          Mouvements positifs et négatifs · {summary.referenceMonthLabel}
        </span>
      </div>

      <div className="management-grid">
        <ManagementCard
          detail={`${formatSignedAmount(summary.totalBalanceDeltaCents)} sur le mois`}
          help="Somme des soldes de tous les comptes suivis à la fin du mois sélectionné."
          label="Solde fin de mois"
          tone={summary.totalBalanceDeltaCents < 0 ? "warning" : "good"}
          value={formatAmount(summary.totalBalanceCents)}
        />
        <ManagementCard
          detail={`${formatSignedAmount(
            summary.currentMovementCents - summary.previousMovementCents,
          )} vs ${summary.previousMonthLabel}`}
          help="Total de tous les mouvements positifs et négatifs du mois. Les transferts internes sont exclus lorsque l'option correspondante est active."
          label="Balance du mois"
          tone={summary.currentMovementCents < 0 ? "warning" : "good"}
          value={formatSignedAmount(summary.currentMovementCents)}
        />
        <ManagementCard
          detail={`${formatNumber(summary.averageMonthCount)} mois précédents`}
          help="Moyenne de la balance mensuelle sur la fenêtre choisie dans les paramètres."
          label="Balance moyenne"
          value={formatSignedAmount(summary.averageMovementCents)}
        />
        <ManagementCard
          detail={
            summary.isCurrentMonthInProgress
              ? "balance actuelle + mouvements réguliers encore attendus"
              : "mois terminé · valeur constatée"
          }
          help="La projection conserve les mouvements déjà enregistrés et complète uniquement les catégories mensuelles jusqu'à leur moyenne habituelle."
          label="Projection fin de mois"
          tone="forecast"
          value={formatSignedAmount(summary.projectedMovementCents)}
        />
      </div>

      <div className="management-alert-list">
        {warnings.map(renderAlert)}
        {reminders.length > 0 ? (
          <details className="management-reminders">
            <summary>
              {formatCount(reminders.length, "point")} à consulter
            </summary>
            <div className="management-alert-list">
              {reminders.map(renderAlert)}
            </div>
          </details>
        ) : null}
        {summary.alerts.length === 0 ? (
          <p className="quiet-management-state">
            Rien de particulier à signaler sur ce périmètre.
          </p>
        ) : null}
      </div>
    </section>
  );
}

function ManagementCard({
  detail,
  help,
  label,
  tone,
  value,
}: {
  detail: string;
  help?: string;
  label: string;
  tone?: "good" | "warning" | "forecast";
  value: string;
}) {
  return (
    <article className={`management-card ${tone ? `tone-${tone}` : ""}`}>
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{detail}</small>
      {help ? (
        <details className="management-card-help">
          <summary aria-label={`Comprendre : ${label}`}>
            Comment est-ce calculé ?
          </summary>
          <p>{help}</p>
        </details>
      ) : null}
    </article>
  );
}

export function CategoryBalanceAlertBanner({
  alerts,
}: {
  alerts: CategoryBalanceAlert[];
}) {
  if (alerts.length === 0) {
    return null;
  }

  return (
    <section className="category-balance-alert" role="alert">
      <span className="alert-icon">
        <CircleAlert aria-hidden="true" size={20} />
      </span>
      <div className="alert-copy">
        <strong>
          {alerts.length === 1
            ? "Une catégorie surveillée n'est pas à zéro"
            : "Des catégories surveillées ne sont pas à zéro"}
        </strong>
        <span>
          Dans le périmètre sélectionné ·{" "}
          {alerts
            .map(
              (alert) =>
                `${alert.categoryName}: ${formatAmount(alert.balanceCents)}`,
            )
            .join(" · ")}
        </span>
      </div>
    </section>
  );
}
