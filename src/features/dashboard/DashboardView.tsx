import { useMemo } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ArrowRight,
  CalendarDays,
  Upload,
  Wallet,
} from "lucide-react";
import type {
  BudgetTransaction,
  CategoryDefinition,
} from "../../domain/budgetModel";
import type { AccountBalanceRow } from "../../domain/financeReports";
import { formatDate } from "../../shared/formatters";
import { buildDashboardModel, getDashboardMonths } from "./dashboardModel";
import "./dashboard.css";

export interface OpenTransactionsScope {
  monthKey?: string;
  categoryId?: string;
}
interface DashboardViewProps {
  transactions: BudgetTransaction[];
  categories: CategoryDefinition[];
  balances: AccountBalanceRow[];
  onOpenTransactions: (scope: OpenTransactionsScope) => void;
  onImport: () => void;
  onAddTransaction: () => void;
  chosenMonth?: string;
  onChooseMonth: (month: string) => void;
}
const moneyFormatter = new Intl.NumberFormat("fr-BE", {
  style: "currency",
  currency: "EUR",
});
const money = (cents: number) => moneyFormatter.format(cents / 100);
function monthLabel(key: string, short = false) {
  return new Intl.DateTimeFormat("fr-BE", {
    month: short ? "short" : "long",
    year: "numeric",
  }).format(new Date(`${key}-01T12:00:00`));
}

export function DashboardView({
  transactions,
  categories,
  balances,
  onOpenTransactions,
  onImport,
  onAddTransaction,
  chosenMonth,
  onChooseMonth,
}: DashboardViewProps) {
  const availableMonths = useMemo(
    () => getDashboardMonths(transactions),
    [transactions],
  );
  const monthKey =
    chosenMonth && availableMonths.includes(chosenMonth)
      ? chosenMonth
      : availableMonths[0];
  const model = useMemo(
    () => buildDashboardModel(transactions, categories, monthKey),
    [transactions, categories, monthKey],
  );
  const { selectedMonth } = model;
  const chartMaximum = Math.max(
    1,
    ...model.months.flatMap((month) => [month.incomeCents, month.expenseCents]),
  );
  const totalBalance = balances.reduce(
    (sum, balance) => sum + balance.balanceCents,
    0,
  );
  const categoryNames = new Map(
    categories.map((category) => [category.id, category.name]),
  );

  return (
    <div className="dashboard-view">
      <header className="dashboard-heading">
        <div>
          <p className="dashboard-overline">L’essentiel, en un regard</p>
          <h2 className="dashboard-context-title">
            {transactions.length ? monthLabel(monthKey) : "Un nouveau départ"}
          </h2>
          <p className="dashboard-subtitle">
            Tes comptes, tes mouvements et ce qui compose ton mois.
          </p>
        </div>
        <div className="dashboard-actions">
          <button
            type="button"
            className="dashboard-button secondary"
            onClick={onImport}
          >
            <Upload size={17} aria-hidden="true" />
            Importer
          </button>
        </div>
      </header>

      {transactions.length === 0 ? (
        <section className="dashboard-empty">
          <div className="dashboard-empty-icon">
            <Wallet size={32} aria-hidden="true" />
          </div>
          <h2>Ton budget commence ici</h2>
          <p>
            Importe un relevé ou ajoute ta première opération pour retrouver tes
            mouvements au même endroit.
          </p>
          <div className="dashboard-actions">
            <button
              type="button"
              className="dashboard-button primary"
              onClick={onImport}
            >
              Importer un relevé <ArrowRight size={17} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="dashboard-button secondary"
              onClick={onAddTransaction}
            >
              Ajouter manuellement
            </button>
          </div>
        </section>
      ) : (
        <>
          <div className="dashboard-period-row">
            <label className="dashboard-month-picker">
              <CalendarDays size={18} aria-hidden="true" />
              <span>Période</span>
              <select
                value={monthKey}
                onChange={(event) => onChooseMonth(event.target.value)}
                aria-label="Mois du tableau de bord"
              >
                {availableMonths.map((month) => (
                  <option key={month} value={month}>
                    {monthLabel(month)}
                  </option>
                ))}
              </select>
            </label>
            <p>
              Dernière opération enregistrée :{" "}
              <strong>
                {model.latestTransactionDate
                  ? formatDate(model.latestTransactionDate)
                  : "—"}
              </strong>
            </p>
          </div>

          <section
            className="dashboard-kpis"
            aria-label={`Mouvements de ${monthLabel(monthKey)}`}
          >
            <article className="dashboard-kpi">
              <span>
                <ArrowDownLeft size={18} aria-hidden="true" />
                Entrées
              </span>
              <strong>{money(selectedMonth.incomeCents)}</strong>
              <small>Montants positifs, remboursements inclus</small>
            </article>
            <article className="dashboard-kpi">
              <span>
                <ArrowUpRight size={18} aria-hidden="true" />
                Sorties
              </span>
              <strong>{money(selectedMonth.expenseCents)}</strong>
              <small>Montants négatifs, en valeur absolue</small>
            </article>
            <article
              className={`dashboard-kpi dashboard-kpi-net ${selectedMonth.netCents < 0 ? "negative" : ""}`}
            >
              <span>Balance du mois</span>
              <strong>
                {selectedMonth.netCents > 0 ? "+" : ""}
                {money(selectedMonth.netCents)}
              </strong>
              <small>Entrées − sorties · hors transferts</small>
            </article>
          </section>

          <div className="dashboard-main-grid">
            <section className="dashboard-panel dashboard-trend">
              <div className="dashboard-panel-heading">
                <div>
                  <p className="dashboard-overline">Sur six mois</p>
                  <h2>Entrées et sorties</h2>
                </div>
                <div className="dashboard-chart-legend">
                  <span>
                    <i className="income" />
                    Entrées
                  </span>
                  <span>
                    <i className="expense" />
                    Sorties
                  </span>
                </div>
              </div>
              <p className="dashboard-panel-note">
                Même échelle pour tous les mois · hors transferts
              </p>
              <div
                className="dashboard-chart"
                aria-label="Évolution mensuelle des entrées et sorties"
              >
                {model.months.map((month) => (
                  <div
                    className={`dashboard-chart-column ${month.monthKey === monthKey ? "selected" : ""}`}
                    key={month.monthKey}
                  >
                    <div className="dashboard-chart-bars" aria-hidden="true">
                      <div
                        className="dashboard-bar income"
                        style={{
                          height: `${(month.incomeCents / chartMaximum) * 100}%`,
                        }}
                      />
                      <div
                        className="dashboard-bar expense"
                        style={{
                          height: `${(month.expenseCents / chartMaximum) * 100}%`,
                        }}
                      />
                    </div>
                    <span className="dashboard-chart-month">
                      {monthLabel(month.monthKey, true)}
                    </span>
                    <span className="dashboard-chart-value">
                      {month.transactionCount
                        ? money(month.incomeCents)
                        : "Aucun mouvement"}
                    </span>
                    {month.transactionCount > 0 ? (
                      <span className="dashboard-chart-value expense">
                        {money(month.expenseCents)}
                      </span>
                    ) : null}
                    <span className="visually-hidden">
                      {month.transactionCount
                        ? `Entrées ${money(month.incomeCents)}, sorties ${money(month.expenseCents)}`
                        : "Aucun mouvement hors transferts enregistré ; données éventuellement incomplètes."}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            <section className="dashboard-panel">
              <div className="dashboard-panel-heading">
                <div>
                  <p className="dashboard-overline">Ce mois-ci</p>
                  <h2>Principales dépenses</h2>
                </div>
              </div>
              <p className="dashboard-panel-note">
                Sorties brutes par catégorie · {monthLabel(monthKey)}
              </p>
              {model.topCategories.length ? (
                <div className="dashboard-category-list">
                  {model.topCategories.map((category, index) => (
                    <button
                      type="button"
                      className="dashboard-category"
                      key={category.categoryId}
                      onClick={() =>
                        onOpenTransactions({
                          monthKey,
                          categoryId: category.categoryId,
                        })
                      }
                    >
                      <span className="dashboard-category-rank">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <span className="dashboard-category-main">
                        <span className="dashboard-category-label">
                          {category.name}
                          <strong>{money(category.amountCents)}</strong>
                        </span>
                        <span
                          className="dashboard-category-track"
                          aria-hidden="true"
                        >
                          <span style={{ width: `${category.share * 100}%` }} />
                        </span>
                        <small>
                          {Math.round(category.share * 100)} % des sorties
                        </small>
                      </span>
                      <ArrowRight size={16} aria-hidden="true" />
                    </button>
                  ))}
                </div>
              ) : (
                <p className="dashboard-inline-empty">
                  Aucune sortie hors transferts enregistrée pour ce mois.
                </p>
              )}
            </section>
          </div>

          <div className="dashboard-bottom-grid">
            <section className="dashboard-panel">
              <div className="dashboard-panel-heading">
                <div>
                  <p className="dashboard-overline">Dans le mois sélectionné</p>
                  <h2>Dernières opérations</h2>
                </div>
                <button
                  type="button"
                  className="dashboard-text-button"
                  onClick={() => onOpenTransactions({ monthKey })}
                >
                  Tout voir <ArrowRight size={16} aria-hidden="true" />
                </button>
              </div>
              <ul className="dashboard-transactions">
                {model.recentTransactions.map((transaction) => (
                  <li key={transaction.id}>
                    <div className="dashboard-transaction-copy">
                      <strong>
                        {transaction.description ||
                          transaction.beneficiary ||
                          "Opération sans libellé"}
                      </strong>
                      <span>
                        {formatDate(transaction.date)} ·{" "}
                        {categoryNames.get(transaction.categoryId) ??
                          "Sans catégorie"}{" "}
                        · {transaction.accountId}
                      </span>
                    </div>
                    <strong
                      className={`dashboard-transaction-amount ${transaction.amountCents >= 0 ? "positive" : ""}`}
                    >
                      {transaction.amountCents > 0 ? "+" : ""}
                      {money(transaction.amountCents)}
                    </strong>
                  </li>
                ))}
              </ul>
              <p className="dashboard-panel-note">
                Transferts inclus dans cette liste.
              </p>
            </section>

            <section className="dashboard-panel dashboard-accounts">
              <div className="dashboard-panel-heading">
                <div>
                  <p className="dashboard-overline">Situation enregistrée</p>
                  <h2>Mes comptes</h2>
                </div>
                <Wallet size={21} aria-hidden="true" />
              </div>
              <strong className="dashboard-total-balance">
                {money(totalBalance)}
              </strong>
              <p className="dashboard-panel-note">
                Total des soldes calculés à partir des données disponibles,
                indépendant du mois choisi.
              </p>
              {balances.length ? (
                <ul>
                  {balances.map((balance) => (
                    <li key={balance.accountId}>
                      <span>
                        {balance.accountId}
                        <small>
                          {balance.lastTransactionDate
                            ? `Dernier mouvement : ${formatDate(balance.lastTransactionDate)}`
                            : "Aucun mouvement enregistré"}
                        </small>
                      </span>
                      <strong>{money(balance.balanceCents)}</strong>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="dashboard-inline-empty">
                  Aucun compte disponible.
                </p>
              )}
            </section>
          </div>
          <details className="dashboard-method">
            <summary>Comprendre les chiffres et leur couverture</summary>
            <p>
              Les indicateurs et le graphique additionnent les mouvements datés
              du mois indiqué. La catégorie « transfert » est exclue ; les
              virements classés autrement restent comptés. Les remboursements
              positifs sont des entrées et ne réduisent pas les sorties brutes.
              Les dernières opérations incluent les transferts.
            </p>
            <p>
              Ces chiffres décrivent uniquement les données enregistrées. Un
              mois sans mouvement ne prouve pas l’absence d’activité et aucun
              mois incomplet n’est extrapolé. Les soldes de comptes utilisent
              les données fournies par l’application, qui peuvent couvrir des
              dates différentes. La date de dernière opération n’est pas une
              date de synchronisation bancaire.
            </p>
            {model.excludedTransferCount > 0 ? (
              <p>
                {model.excludedTransferCount} mouvement(s) de transfert exclu(s)
                des indicateurs de ce mois.
              </p>
            ) : null}
          </details>
        </>
      )}
    </div>
  );
}
