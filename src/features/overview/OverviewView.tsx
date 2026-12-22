import { ChevronLeft, WalletCards } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";
import { useEffect, useState } from "react";
import type {
  BudgetTransaction,
  CategoryDefinition,
} from "../../domain/budgetModel";
import type {
  AccountBalanceRow,
  CategoryBalanceAlert,
  ExpenseReport,
} from "../../domain/financeReports";
import {
  type EnrichedBudgetTransaction,
  type TransactionSort,
} from "../../domain/transactionFilters";
import {
  formatAmount,
  formatCount,
  formatPercent,
  formatSignedAmount,
  getSignedAmountToneClass,
} from "../../shared/formatters";
import type { MonthlyMonitoringSummary } from "./monthlyMonitoring";
import {
  type OverviewFilters,
  type OverviewOptionScope,
} from "./overviewFilters";

import { OverviewFilterPanel } from "./OverviewFilterPanel";
import {
  CategoryBalanceAlertBanner,
  OverviewManagementPanel,
} from "./OverviewManagementPanel";
import { OverviewTransactionsSection } from "./OverviewTransactionsSection";
import type { TransactionTotals } from "./transactionEditModel";
export { OverviewFilterPanel } from "./OverviewFilterPanel";
export { OverviewTransactionsSection } from "./OverviewTransactionsSection";
export function AccountBalanceStrip({
  balances,
  monthlySummary,
  onSelectAccount,
}: {
  balances: AccountBalanceRow[];
  monthlySummary: MonthlyMonitoringSummary;
  onSelectAccount: (accountId: string) => void;
}) {
  const totalBalance = balances.reduce(
    (sum, balance) => sum + balance.balanceCents,
    0,
  );
  const monthlyDeltaByAccount = new Map(
    monthlySummary.accountRows.map((account) => [
      account.accountId,
      account.deltaCents,
    ]),
  );

  return (
    <section
      className="account-balance-strip panel-lift"
      aria-label="Soldes finaux par compte"
    >
      <article className="account-balance-card total-balance">
        <div className="balance-card-heading">
          <span className="balance-icon">
            <WalletCards aria-hidden="true" size={18} />
          </span>
          <span>Solde des comptes</span>
        </div>
        <strong>{formatAmount(totalBalance)}</strong>
        <small
          className={getSignedAmountToneClass(
            monthlySummary.totalBalanceDeltaCents,
          )}
        >
          {formatSignedAmount(monthlySummary.totalBalanceDeltaCents)} sur le
          mois
        </small>
      </article>
      {balances.map((balance) => {
        const monthlyDeltaCents =
          monthlyDeltaByAccount.get(balance.accountId) ?? 0;

        return (
          <button
            aria-label={`Voir les transactions de ${balance.accountId}`}
            className="account-balance-card account-balance-button"
            key={balance.accountId}
            onClick={() => onSelectAccount(balance.accountId)}
            title={`Voir les transactions de ${balance.accountId}`}
            type="button"
          >
            <div className="balance-card-heading">
              <span className="balance-icon account-dot" />
              <span>{balance.accountId}</span>
            </div>
            <strong className={balance.balanceCents < 0 ? "outflow" : "inflow"}>
              {formatAmount(balance.balanceCents)}
            </strong>
            <small className={getSignedAmountToneClass(monthlyDeltaCents)}>
              {formatSignedAmount(monthlyDeltaCents)} sur le mois
            </small>
          </button>
        );
      })}
    </section>
  );
}

export function OverviewView({
  addTransactionRequest,
  availableOptions,
  categoryBalanceAlerts,
  categories,
  excludeTransfers,
  highlightedDate,
  managementSummary,
  onAddTransaction,
  onChangeFilters,
  onChangeTransactionSearch,
  onChangeTransactionSort,
  onDeleteTransaction,
  onDeleteTransactions,
  onDirtyChange,
  onQuickCreateCategory,
  onQuickCreateSubcategory,
  onQuickCreateTag,
  onResetFilters,
  onToggleOnlyExpenses,
  onToggleExcludeTransfers,
  onUpdateTransaction,
  onUpdateTransactions,
  onlyExpenses,
  overviewFilters,
  transactionSearch,
  transactionSort,
  transactionTotals,
  transactions,
  report,
  tagCatalog,
  trackedAccounts,
}: {
  addTransactionRequest?: number;
  availableOptions: OverviewOptionScope;
  categoryBalanceAlerts: CategoryBalanceAlert[];
  categories: CategoryDefinition[];
  excludeTransfers: boolean;
  highlightedDate?: string;
  managementSummary: MonthlyMonitoringSummary;
  onAddTransaction: (nextTransaction: BudgetTransaction) => void;
  onChangeFilters: Dispatch<SetStateAction<OverviewFilters>>;
  onChangeTransactionSearch: (nextSearch: string) => void;
  onChangeTransactionSort: Dispatch<SetStateAction<TransactionSort>>;
  onDeleteTransaction: (transactionId: string) => void;
  onDeleteTransactions: (transactionIds: string[]) => void;
  onDirtyChange?: (dirty: boolean) => void;
  onQuickCreateCategory: (name: string) => string | undefined;
  onQuickCreateSubcategory: (
    categoryId: string,
    name: string,
  ) => string | undefined;
  onQuickCreateTag: (name: string) => string | undefined;
  onResetFilters: () => void;
  onToggleOnlyExpenses: (nextValue: boolean) => void;
  onToggleExcludeTransfers: (nextValue: boolean) => void;
  onUpdateTransaction: (nextTransaction: BudgetTransaction) => void;
  onUpdateTransactions: (nextTransactions: BudgetTransaction[]) => void;
  onlyExpenses: boolean;
  overviewFilters: OverviewFilters;
  transactionSearch: string;
  transactionSort: TransactionSort;
  transactionTotals: TransactionTotals;
  transactions: EnrichedBudgetTransaction[];
  report: ExpenseReport;
  tagCatalog: string[];
  trackedAccounts: string[];
}) {
  const [categoryDrilldown, setCategoryDrilldown] = useState<{
    categoryId: string;
    previousCategoryIds: string[];
    previousSubcategoryKeys: string[];
  } | null>(null);
  useEffect(() => {
    if (
      categoryDrilldown &&
      (overviewFilters.categoryIds.length !== 1 ||
        overviewFilters.categoryIds[0] !== categoryDrilldown.categoryId)
    ) {
      setCategoryDrilldown(null);
    }
  }, [categoryDrilldown, overviewFilters.categoryIds]);

  function selectCategoryFromReport(categoryId: string) {
    if (
      overviewFilters.categoryIds.length === 1 &&
      overviewFilters.categoryIds[0] === categoryId &&
      overviewFilters.subcategoryKeys.length === 0
    ) {
      return;
    }

    setCategoryDrilldown((currentDrilldown) => ({
      categoryId,
      previousCategoryIds: currentDrilldown?.previousCategoryIds ?? [
        ...overviewFilters.categoryIds,
      ],
      previousSubcategoryKeys: currentDrilldown?.previousSubcategoryKeys ?? [
        ...overviewFilters.subcategoryKeys,
      ],
    }));
    onChangeFilters((currentFilters) => ({
      ...currentFilters,
      categoryIds: [categoryId],
      subcategoryKeys: [],
    }));
  }

  function restorePreviousCategorySelection() {
    if (!categoryDrilldown) {
      return;
    }

    const { previousCategoryIds, previousSubcategoryKeys } = categoryDrilldown;
    setCategoryDrilldown(null);
    onChangeFilters((currentFilters) => ({
      ...currentFilters,
      categoryIds: previousCategoryIds,
      subcategoryKeys: previousSubcategoryKeys,
    }));
  }

  return (
    <section className="view-stack">
      <details className="overview-guidance">
        <summary>
          Repères mensuels et rappels · {managementSummary.referenceMonthLabel}
        </summary>
        <OverviewManagementPanel summary={managementSummary} />
      </details>

      <div className="overview-control-strip">
        <label className="toggle-line fancy-toggle">
          <input
            checked={excludeTransfers}
            onChange={(event) => onToggleExcludeTransfers(event.target.checked)}
            type="checkbox"
          />
          <span>Exclure les transferts des analyses</span>
        </label>
      </div>

      <OverviewFilterPanel
        availableOptions={availableOptions}
        categories={categories}
        filters={overviewFilters}
        headingTitle="Explorer mes opérations"
        hasAdditionalFilters={Boolean(
          transactionSearch.trim() || onlyExpenses || highlightedDate,
        )}
        onChangeFilters={onChangeFilters}
        onResetFilters={onResetFilters}
        report={report}
      />

      <CategoryBalanceAlertBanner alerts={categoryBalanceAlerts} />

      <div className="overview-analysis-grid">
        <section className="report-section category-overview-panel">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Vue générale</p>
              <div className="category-report-title-row">
                {categoryDrilldown ? (
                  <button
                    aria-label="Revenir à la sélection de catégories précédente"
                    className="category-selection-back"
                    onClick={restorePreviousCategorySelection}
                    title="Revenir à la sélection de catégories précédente"
                    type="button"
                  >
                    <ChevronLeft aria-hidden="true" size={17} />
                  </button>
                ) : null}
                <h2>Total des mouvements par catégorie</h2>
              </div>
            </div>
            <span className="section-note">
              Les remboursements et avances sont compensés dans le solde.
            </span>
          </div>
          <div className="category-report">
            {report.rows.length > 0 ? (
              report.rows.map((row) => (
                <article
                  aria-label={`Filtrer la vue sur la catégorie ${row.categoryName}`}
                  aria-pressed={
                    overviewFilters.categoryIds.length === 1 &&
                    overviewFilters.categoryIds[0] === row.categoryId
                  }
                  className={`report-row report-row-filter ${
                    overviewFilters.categoryIds.length === 1 &&
                    overviewFilters.categoryIds[0] === row.categoryId
                      ? "is-selected"
                      : ""
                  }`}
                  key={row.categoryId}
                  onClick={() => selectCategoryFromReport(row.categoryId)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      selectCategoryFromReport(row.categoryId);
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  title={`Afficher uniquement ${row.categoryName}`}
                >
                  <div className="report-row-main">
                    <span
                      className="color-dot"
                      style={{ backgroundColor: row.color }}
                    />
                    <div>
                      <h3>{row.categoryName}</h3>
                      <p>
                        {formatCount(row.transactionCount, "mouvement")} ·{" "}
                        {formatPercent(row.share)}
                      </p>
                    </div>
                    <strong
                      className={getSignedAmountToneClass(row.amountCents)}
                    >
                      {formatAmount(row.amountCents)}
                    </strong>
                  </div>
                  <div className="bar-track" aria-hidden="true">
                    <span
                      className="bar-fill"
                      style={{
                        backgroundColor: row.color,
                        width: `${Math.max(row.share * 100, 2)}%`,
                      }}
                    />
                  </div>
                  {row.subcategories.length > 0 ? (
                    <div className="subcategory-summary">
                      {row.subcategories.slice(0, 3).map((subcategory) => (
                        <span key={subcategory.subcategoryId}>
                          {subcategory.subcategoryName}:{" "}
                          {formatAmount(subcategory.amountCents)}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </article>
              ))
            ) : (
              <p className="quiet-management-state">
                Aucun mouvement dans le périmètre sélectionné.
              </p>
            )}
          </div>
        </section>

        <OverviewTransactionsSection
          addTransactionRequest={addTransactionRequest}
          categories={categories}
          highlightedDate={highlightedDate}
          onlyExpenses={onlyExpenses}
          onAddTransaction={onAddTransaction}
          onChangeSearch={onChangeTransactionSearch}
          onChangeFilters={onChangeFilters}
          onChangeSort={onChangeTransactionSort}
          onDeleteTransaction={onDeleteTransaction}
          onDeleteTransactions={onDeleteTransactions}
          onDirtyChange={onDirtyChange}
          onQuickCreateCategory={onQuickCreateCategory}
          onQuickCreateSubcategory={onQuickCreateSubcategory}
          onQuickCreateTag={onQuickCreateTag}
          onToggleOnlyExpenses={onToggleOnlyExpenses}
          onUpdateTransaction={onUpdateTransaction}
          onUpdateTransactions={onUpdateTransactions}
          search={transactionSearch}
          sort={transactionSort}
          tagCatalog={tagCatalog}
          totals={transactionTotals}
          transactions={transactions}
          trackedAccounts={trackedAccounts}
          overviewFilters={overviewFilters}
        />
      </div>
    </section>
  );
}
