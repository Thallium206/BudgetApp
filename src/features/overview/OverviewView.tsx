import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  CircleAlert,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  WalletCards,
  X
} from "lucide-react";
import type {
  CSSProperties,
  Dispatch,
  MouseEvent as ReactMouseEvent,
  ReactNode,
  SetStateAction,
} from "react";
import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  BudgetTransaction,
  CategoryCustomFieldDefinition,
  CategoryDefinition,
  SubcategoryDefinition,
} from "../../domain/budgetModel";
import type {
  AccountBalanceRow,
  CategoryBalanceAlert,
  ExpenseReport,
} from "../../domain/financeReports";
import type { MonthlyMonitoringSummary } from "./monthlyMonitoring";
import { removeDiacritics } from "../../domain/textNormalization";
import {
  defaultTransactionFilters,
  defaultTransactionSort,
  formatMonthLabel,
  toggleSort,
  type EnrichedBudgetTransaction,
  type TransactionFilters,
  type TransactionSort,
  type TransactionSortKey,
} from "../../domain/transactionFilters";
import {
  formatAmount,
  formatCount,
  formatDate,
  formatNumber,
  formatPercent,
  formatSignedAmount,
  getSignedAmountToneClass,
  pluralize,
} from "../../shared/formatters";
import {
  formatAmountInputValue,
  parseAmountInputToCents,
} from "../../shared/formValues";
import {
  FILTER_NONE_VALUE,
  areOverviewFiltersEqual,
  compareFilterOptionsAlphabetically,
  compareFilterOptionsByValueDescending,
  compareSubcategoryOptionsAlphabetically,
  createDefaultOverviewFilters,
  emptyOverviewFilterStats,
  getBudgetMonthKey,
  getBudgetYearKey,
  getSelectedOptionValues,
  getSubcategoryKey,
  isNoFilterSelection,
  toggleOverviewSelection,
  type OverviewFilterOption,
  type OverviewFilterStats,
  type OverviewFilters,
  type OverviewOptionScope
} from "./overviewFilters";

interface TransactionTotals {
  expenseCents: number;
  incomeCents: number;
  balanceCents: number;
}

interface TransactionEditDraft {
  accountId: string;
  amountValue: string;
  beneficiary: string;
  categoryId: string;
  customFields: Record<string, string>;
  date: string;
  description: string;
  originalBankLabel: string;
  subcategoryId: string;
  tagsValue: string;
}

type BatchEditField =
  | "accountId"
  | "amountCents"
  | "beneficiary"
  | "categoryId"
  | "date"
  | "description"
  | "subcategoryId"
  | "tagsAdd"
  | "tagsReplace";

interface TransactionBatchEditDraft {
  accountId: string;
  amountValue: string;
  beneficiary: string;
  categoryId: string;
  date: string;
  description: string;
  enabledFields: BatchEditField[];
  subcategoryId: string;
  tagsAddValue: string;
  tagsReplaceValue: string;
}


const TRANSACTION_PAGE_SIZE = 50;
const OVERVIEW_LEDGER_MIN_TABLE_HEIGHT_PX = 1240;
const batchEditFieldOrder: BatchEditField[] = [
  "date",
  "description",
  "amountCents",
  "accountId",
  "beneficiary",
  "categoryId",
  "subcategoryId",
  "tagsAdd",
  "tagsReplace",
];
const defaultTransactionBatchEditDraft: TransactionBatchEditDraft = {
  accountId: "",
  amountValue: "",
  beneficiary: "",
  categoryId: "",
  date: "",
  description: "",
  enabledFields: [],
  subcategoryId: "",
  tagsAddValue: "",
  tagsReplaceValue: "",
};


export function AccountBalanceStrip({
  balances,
  monthlySummary,
  onSelectAccount,
}: {
  balances: AccountBalanceRow[];
  monthlySummary: MonthlyMonitoringSummary;
  onSelectAccount: (accountId: string) => void;
}) {
  const totalBalance = balances.reduce((sum, balance) => sum + balance.balanceCents, 0);
  const monthlyDeltaByAccount = new Map(
    monthlySummary.accountRows.map((account) => [account.accountId, account.deltaCents]),
  );

  return (
    <section className="account-balance-strip panel-lift" aria-label="Soldes finaux par compte">
      <article className="account-balance-card total-balance">
        <div className="balance-card-heading">
          <span className="balance-icon">
            <WalletCards aria-hidden="true" size={18} />
          </span>
          <span>Solde des comptes</span>
        </div>
        <strong>{formatAmount(totalBalance)}</strong>
        <small className={getSignedAmountToneClass(monthlySummary.totalBalanceDeltaCents)}>
          {formatSignedAmount(monthlySummary.totalBalanceDeltaCents)} sur le mois
        </small>
      </article>
      {balances.map((balance) => {
        const monthlyDeltaCents = monthlyDeltaByAccount.get(balance.accountId) ?? 0;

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
  onQuickCreateCategory: (name: string) => string | undefined;
  onQuickCreateSubcategory: (categoryId: string, name: string) => string | undefined;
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
  const categoryReportRef = useRef<HTMLDivElement>(null);
  const [categoryReportHeightPx, setCategoryReportHeightPx] = useState(0);
  const [categoryDrilldown, setCategoryDrilldown] = useState<{
    categoryId: string;
    previousCategoryIds: string[];
    previousSubcategoryKeys: string[];
  } | null>(null);
  const ledgerTableHeightPx =
    categoryReportHeightPx > 0
      ? Math.max(categoryReportHeightPx, OVERVIEW_LEDGER_MIN_TABLE_HEIGHT_PX)
      : undefined;

  useLayoutEffect(() => {
    const categoryReport = categoryReportRef.current;
    if (!categoryReport) {
      return undefined;
    }
    const observedCategoryReport = categoryReport;

    function updateCategoryReportHeight() {
      setCategoryReportHeightPx((currentHeight) => {
        const nextHeight = Math.ceil(observedCategoryReport.getBoundingClientRect().height);
        return currentHeight === nextHeight ? currentHeight : nextHeight;
      });
    }

    updateCategoryReportHeight();

    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", updateCategoryReportHeight);
      return () => window.removeEventListener("resize", updateCategoryReportHeight);
    }

    const observer = new ResizeObserver(updateCategoryReportHeight);
    observer.observe(observedCategoryReport);
    window.addEventListener("resize", updateCategoryReportHeight);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updateCategoryReportHeight);
    };
  }, []);

  useEffect(() => {
    if (
      categoryDrilldown &&
      (
        overviewFilters.categoryIds.length !== 1 ||
        overviewFilters.categoryIds[0] !== categoryDrilldown.categoryId
      )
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
      previousCategoryIds:
        currentDrilldown?.previousCategoryIds ?? [...overviewFilters.categoryIds],
      previousSubcategoryKeys:
        currentDrilldown?.previousSubcategoryKeys ?? [...overviewFilters.subcategoryKeys],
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
        headingTitle="Périmètre commun"
        onChangeFilters={onChangeFilters}
        onResetFilters={onResetFilters}
        report={report}
      />

      <CategoryBalanceAlertBanner alerts={categoryBalanceAlerts} />

      <OverviewManagementPanel summary={managementSummary} />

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
            <span className="section-note">Les remboursements et avances sont compensés dans le solde.</span>
          </div>
          <div className="category-report" ref={categoryReportRef}>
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
                    <span className="color-dot" style={{ backgroundColor: row.color }} />
                    <div>
                      <h3>{row.categoryName}</h3>
                      <p>
                        {formatCount(row.transactionCount, "mouvement")} ·{" "}
                        {formatPercent(row.share)}
                      </p>
                    </div>
                    <strong className={getSignedAmountToneClass(row.amountCents)}>
                      {formatAmount(row.amountCents)}
                    </strong>
                  </div>
                  <div className="bar-track" aria-hidden="true">
                    <span
                      className="bar-fill"
                      style={{ backgroundColor: row.color, width: `${Math.max(row.share * 100, 2)}%` }}
                    />
                  </div>
                  {row.subcategories.length > 0 ? (
                    <div className="subcategory-summary">
                      {row.subcategories.slice(0, 3).map((subcategory) => (
                        <span key={subcategory.subcategoryId}>
                          {subcategory.subcategoryName}: {formatAmount(subcategory.amountCents)}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </article>
              ))
            ) : (
              <p className="quiet-management-state">Aucun mouvement dans le périmètre sélectionné.</p>
            )}
          </div>
        </section>

        <OverviewTransactionsSection
          categories={categories}
          highlightedDate={highlightedDate}
          onlyExpenses={onlyExpenses}
          onAddTransaction={onAddTransaction}
          onChangeSearch={onChangeTransactionSearch}
          onChangeFilters={onChangeFilters}
          onChangeSort={onChangeTransactionSort}
          onDeleteTransaction={onDeleteTransaction}
          onDeleteTransactions={onDeleteTransactions}
          onQuickCreateCategory={onQuickCreateCategory}
          onQuickCreateSubcategory={onQuickCreateSubcategory}
          onQuickCreateTag={onQuickCreateTag}
          onToggleOnlyExpenses={onToggleOnlyExpenses}
          onUpdateTransaction={onUpdateTransaction}
          onUpdateTransactions={onUpdateTransactions}
          search={transactionSearch}
          sort={transactionSort}
          tableHeightPx={ledgerTableHeightPx}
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

export function OverviewFilterPanel({
  availableOptions,
  categories,
  filters,
  headingTitle = "Périmètre commun",
  onChangeFilters,
  onResetFilters,
  report,
}: {
  availableOptions: OverviewOptionScope;
  categories: CategoryDefinition[];
  filters: OverviewFilters;
  headingTitle?: string;
  onChangeFilters: Dispatch<SetStateAction<OverviewFilters>>;
  onResetFilters: () => void;
  report: ExpenseReport;
}) {
  const hasNonDefaultFilters = !areOverviewFiltersEqual(
    filters,
    createDefaultOverviewFilters(),
  );
  const categoryOptions = categories
    .filter((category) => availableOptions.categoryIds.has(category.id))
    .map((category) => ({
      label: category.name,
      stats: availableOptions.stats.categoryIds.get(category.id),
      value: category.id,
    }))
    .sort(compareFilterOptionsAlphabetically);
  const yearOptions = availableOptions.yearKeys
    .map((yearKey) => ({
      label: yearKey,
      stats: availableOptions.stats.yearKeys.get(yearKey),
      value: yearKey,
    }))
    .sort(compareFilterOptionsByValueDescending);
  const monthOptions = availableOptions.monthKeys
    .map((month) => ({
      label: formatMonthLabel(month),
      stats: availableOptions.stats.monthKeys.get(month),
      value: month,
    }))
    .sort(compareFilterOptionsByValueDescending);
  const accountOptions = availableOptions.accountIds
    .map((accountId) => ({
      label: accountId,
      stats: availableOptions.stats.accountIds.get(accountId),
      value: accountId,
    }))
    .sort(compareFilterOptionsAlphabetically);
  const subcategoryOptions = [...availableOptions.subcategories]
    .sort(compareSubcategoryOptionsAlphabetically)
    .map((option) => ({
      label: `${option.categoryName} · ${option.subcategoryName}`,
      stats: availableOptions.stats.subcategoryKeys.get(option.key),
      value: option.key,
    }));
  const tagOptions = availableOptions.tags
    .map((tag) => ({
      label: tag,
      stats: availableOptions.stats.tags.get(tag),
      value: tag,
    }))
    .sort(compareFilterOptionsAlphabetically);

  function toggleFilter(filterKey: keyof OverviewFilters, value: string, optionValues: string[]) {
    onChangeFilters((currentFilters) => ({
      ...currentFilters,
      [filterKey]: toggleOverviewSelection(
        currentFilters[filterKey],
        value,
        availableOptions.allValues[filterKey],
      ),
    }));
  }

  function selectAllFilter(filterKey: keyof OverviewFilters) {
    onChangeFilters((currentFilters) => ({
      ...currentFilters,
      [filterKey]: [],
    }));
  }

  function deselectAllFilter(filterKey: keyof OverviewFilters) {
    onChangeFilters((currentFilters) => ({
      ...currentFilters,
      [filterKey]: [FILTER_NONE_VALUE],
    }));
  }

  return (
    <section className="overview-filter-panel">
      <div className="overview-filter-heading">
        <div>
          <p className="eyebrow">Filtres</p>
          <h2>{headingTitle}</h2>
        </div>
        <div className="overview-filter-summary">
          <OverviewFilterStatsSummary stats={availableOptions.stats.current} />
          <span>{formatCount(report.rows.length, "catégorie")}</span>
          <button
            className="compact-button"
            disabled={!hasNonDefaultFilters}
            onClick={onResetFilters}
            type="button"
          >
            <RotateCcw aria-hidden="true" size={16} />
            Réinitialiser
          </button>
        </div>
      </div>

      <div className="overview-filter-layout">
        <div className="overview-filter-row">
          <OverviewFilterGroup
            emptyText="Aucune année disponible."
            onDeselectAll={() => deselectAllFilter("yearKeys")}
            onSelectAll={() => selectAllFilter("yearKeys")}
            onToggle={(value, optionValues) => toggleFilter("yearKeys", value, optionValues)}
            options={yearOptions}
            selectedValues={filters.yearKeys}
            title="Année"
          />
          <OverviewFilterGroup
            emptyText="Aucun mois disponible."
            onDeselectAll={() => deselectAllFilter("monthKeys")}
            onSelectAll={() => selectAllFilter("monthKeys")}
            onToggle={(value, optionValues) => toggleFilter("monthKeys", value, optionValues)}
            options={monthOptions}
            selectedValues={filters.monthKeys}
            title="Mois"
          />
          <OverviewFilterGroup
            emptyText="Aucun compte disponible."
            onDeselectAll={() => deselectAllFilter("accountIds")}
            onSelectAll={() => selectAllFilter("accountIds")}
            onToggle={(value, optionValues) => toggleFilter("accountIds", value, optionValues)}
            options={accountOptions}
            selectedValues={filters.accountIds}
            title="Comptes"
          />
        </div>
        <div className="overview-filter-row">
          <OverviewFilterGroup
            emptyText="Aucune catégorie disponible."
            onDeselectAll={() => deselectAllFilter("categoryIds")}
            onSelectAll={() => selectAllFilter("categoryIds")}
            onToggle={(value, optionValues) => toggleFilter("categoryIds", value, optionValues)}
            options={categoryOptions}
            selectedValues={filters.categoryIds}
            title="Catégories"
          />
          <OverviewFilterGroup
            emptyText="Aucune sous-catégorie disponible."
            onDeselectAll={() => deselectAllFilter("subcategoryKeys")}
            onSelectAll={() => selectAllFilter("subcategoryKeys")}
            onToggle={(value, optionValues) => toggleFilter("subcategoryKeys", value, optionValues)}
            options={subcategoryOptions}
            selectedValues={filters.subcategoryKeys}
            title="Sous-catégories"
          />
          <OverviewFilterGroup
            emptyText="Aucun tag disponible."
            onDeselectAll={() => deselectAllFilter("tags")}
            onSelectAll={() => selectAllFilter("tags")}
            onToggle={(value, optionValues) => toggleFilter("tags", value, optionValues)}
            options={tagOptions}
            selectedValues={filters.tags}
            title="Tags"
          />
        </div>
      </div>
    </section>
  );
}

function OverviewFilterStatsSummary({ stats }: { stats: OverviewFilterStats }) {
  return (
    <span className="overview-filter-current-stats">
      <strong>{formatCount(stats.transactionCount, "transaction")}</strong>
      <small className={getSignedAmountToneClass(stats.netCents)}>
        {formatAmount(stats.netCents)} total
      </small>
    </span>
  );
}

function OverviewFilterOptionStats({ stats }: { stats?: OverviewFilterStats }) {
  const safeStats = stats ?? emptyOverviewFilterStats();

  return (
    <span
      className="filter-option-stats"
      title={`${formatCount(safeStats.transactionCount, "transaction")} · ${formatAmount(
        safeStats.netCents,
      )} total`}
    >
      <span>{formatNumber(safeStats.transactionCount)}</span>
      <span className={`filter-stat-total ${getSignedAmountToneClass(safeStats.netCents)}`}>
        {formatAmount(safeStats.netCents)}
      </span>
    </span>
  );
}

function OverviewFilterGroup({
  emptyText,
  onDeselectAll,
  onSelectAll,
  onToggle,
  options,
  selectedValues,
  title,
}: {
  emptyText: string;
  onDeselectAll: () => void;
  onSelectAll: () => void;
  onToggle: (value: string, optionValues: string[]) => void;
  options: OverviewFilterOption[];
  selectedValues: string[];
  title: string;
}) {
  const optionValues = options.map((option) => option.value);
  const selectedOptionValues = getSelectedOptionValues(selectedValues, optionValues);
  const selectedOptionValueSet = new Set(selectedOptionValues);
  const hasEveryOptionSelected =
    optionValues.length > 0 && selectedOptionValues.length === optionValues.length;
  const actionLabel = hasEveryOptionSelected ? "Tout désélectionner" : "Tout sélectionner";

  return (
    <fieldset className="overview-filter-group">
      <legend>
        <span>{title}</span>
        <button
          className="filter-clear-button"
          disabled={optionValues.length === 0}
          onClick={hasEveryOptionSelected ? onDeselectAll : onSelectAll}
          type="button"
        >
          {actionLabel}
        </button>
      </legend>
      <div className="filter-checkbox-list">
        {options.length > 0 ? (
          options.map((option) => {
            const checked = selectedOptionValueSet.has(option.value);
            return (
              <label className={`filter-checkbox ${checked ? "is-selected" : ""}`} key={option.value}>
                <input
                  checked={checked}
                  onChange={() => onToggle(option.value, optionValues)}
                  type="checkbox"
                />
                <span className="filter-option-content">
                  <span className="filter-option-label">{option.label}</span>
                  <OverviewFilterOptionStats stats={option.stats} />
                </span>
              </label>
            );
          })
        ) : (
          <p className="empty-filter-state">{emptyText}</p>
        )}
      </div>
    </fieldset>
  );
}

function OverviewManagementPanel({
  summary,
}: {
  summary: MonthlyMonitoringSummary;
}) {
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
        {summary.alerts.length > 0 ? (
          summary.alerts.map((alert) => (
            <article className={`management-alert-card alert-${alert.tone}`} key={alert.id}>
              <span className="management-alert-dot" />
              <div>
                <strong>{alert.title}</strong>
                <p>{alert.detail}</p>
              </div>
            </article>
          ))
        ) : (
          <p className="quiet-management-state">Rien de particulier à signaler sur ce périmètre.</p>
        )}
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
  const [helpPosition, setHelpPosition] = useState<{ x: number; y: number } | null>(null);

  function moveHelp(event: ReactMouseEvent<HTMLElement>) {
    if (!help) {
      return;
    }
    setHelpPosition({ x: event.clientX, y: event.clientY });
  }

  return (
    <article
      className={`management-card ${tone ? `tone-${tone}` : ""} ${help ? "has-help" : ""}`}
      onMouseLeave={() => setHelpPosition(null)}
      onMouseMove={moveHelp}
    >
      <span>
        {label}
        {help ? <small className="help-marker">?</small> : null}
      </span>
      <strong>{value}</strong>
      <small>{detail}</small>
      {help && helpPosition ? (
        <div
          className="mouse-help-popover"
          role="tooltip"
          style={{ left: helpPosition.x + 14, top: helpPosition.y + 14 }}
        >
          <strong>{label}</strong>
          <span>{help}</span>
        </div>
      ) : null}
    </article>
  );
}

function CategoryBalanceAlertBanner({ alerts }: { alerts: CategoryBalanceAlert[] }) {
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
          Dans le périmètre sélectionné · {alerts.map((alert) => `${alert.categoryName}: ${formatAmount(alert.balanceCents)}`).join(" · ")}
        </span>
      </div>
    </section>
  );
}

function OverviewTransactionsSection({
  categories,
  highlightedDate,
  onlyExpenses,
  onAddTransaction,
  onDeleteTransaction,
  onDeleteTransactions,
  onQuickCreateCategory,
  onQuickCreateSubcategory,
  onQuickCreateTag,
  onChangeFilters,
  onChangeSearch,
  onChangeSort,
  onToggleOnlyExpenses,
  onUpdateTransaction,
  onUpdateTransactions,
  overviewFilters,
  search,
  sort,
  tableHeightPx,
  tagCatalog,
  totals,
  transactions,
  trackedAccounts,
}: {
  categories: CategoryDefinition[];
  highlightedDate?: string;
  onlyExpenses: boolean;
  onAddTransaction: (nextTransaction: BudgetTransaction) => void;
  onDeleteTransaction: (transactionId: string) => void;
  onDeleteTransactions: (transactionIds: string[]) => void;
  onQuickCreateCategory: (name: string) => string | undefined;
  onQuickCreateSubcategory: (categoryId: string, name: string) => string | undefined;
  onQuickCreateTag: (name: string) => string | undefined;
  onChangeFilters: Dispatch<SetStateAction<OverviewFilters>>;
  onChangeSearch: (nextSearch: string) => void;
  onChangeSort: Dispatch<SetStateAction<TransactionSort>>;
  onToggleOnlyExpenses: (nextValue: boolean) => void;
  onUpdateTransaction: (nextTransaction: BudgetTransaction) => void;
  onUpdateTransactions: (nextTransactions: BudgetTransaction[]) => void;
  overviewFilters: OverviewFilters;
  search: string;
  sort: TransactionSort;
  tableHeightPx?: number;
  tagCatalog: string[];
  totals: TransactionTotals;
  transactions: EnrichedBudgetTransaction[];
  trackedAccounts: string[];
}) {
  const [deleteConfirmationId, setDeleteConfirmationId] = useState<string | null>(null);
  const [batchConfirmationVisible, setBatchConfirmationVisible] = useState(false);
  const [batchDeleteConfirmationVisible, setBatchDeleteConfirmationVisible] = useState(false);
  const [batchDraft, setBatchDraft] = useState<TransactionBatchEditDraft>(
    defaultTransactionBatchEditDraft,
  );
  const [batchError, setBatchError] = useState("");
  const [editDraft, setEditDraft] = useState<TransactionEditDraft | null>(null);
  const [editError, setEditError] = useState("");
  const [expandedTransactionId, setExpandedTransactionId] = useState<string | null>(null);
  const [selectedTransactionIds, setSelectedTransactionIds] = useState<string[]>([]);
  const visibleTransactionIdSet = useMemo(
    () => new Set(transactions.map((transaction) => transaction.id)),
    [transactions],
  );
  const selectedTransactionIdSet = useMemo(
    () => new Set(selectedTransactionIds),
    [selectedTransactionIds],
  );
  const selectedTransactions = useMemo(
    () => transactions.filter((transaction) => selectedTransactionIdSet.has(transaction.id)),
    [selectedTransactionIdSet, transactions],
  );
  const highlightedTransactionCount = highlightedDate
    ? transactions.filter((transaction) => transaction.date === highlightedDate).length
    : 0;
  const selectedBatchCategory = categories.find(
    (category) => category.id === batchDraft.categoryId,
  );
  const selectedBatchFieldLabels = getBatchEditFieldLabels(batchDraft.enabledFields);
  const batchAccountOptions = useMemo(
    () =>
      Array.from(
        new Set(
          [...trackedAccounts, ...transactions.map((transaction) => transaction.accountId), batchDraft.accountId]
            .map((accountId) => accountId.trim())
            .filter(Boolean),
        ),
      ).sort((left, right) => left.localeCompare(right, "fr-BE")),
    [batchDraft.accountId, trackedAccounts, transactions],
  );
  const tableShellStyle: CSSProperties | undefined = tableHeightPx
    ? { height: tableHeightPx }
    : undefined;

  useEffect(() => {
    if (
      expandedTransactionId &&
      !transactions.some((transaction) => transaction.id === expandedTransactionId)
    ) {
      setDeleteConfirmationId(null);
      setEditDraft(null);
      setEditError("");
      setExpandedTransactionId(null);
    }
  }, [expandedTransactionId, transactions]);

  useEffect(() => {
    setSelectedTransactionIds((currentIds) => {
      const nextIds = currentIds.filter((transactionId) =>
        visibleTransactionIdSet.has(transactionId),
      );
      return nextIds.length === currentIds.length ? currentIds : nextIds;
    });
  }, [visibleTransactionIdSet]);

  useEffect(() => {
    if (selectedTransactionIds.length === 0) {
      setBatchConfirmationVisible(false);
      setBatchDeleteConfirmationVisible(false);
      setBatchError("");
    }
  }, [selectedTransactionIds.length]);

  useEffect(() => {
    setBatchDraft((currentDraft) =>
      mergeTransactionBatchEditDraftWithCommonValues(
        currentDraft,
        createTransactionBatchEditDraft(selectedTransactions),
      ),
    );
    setBatchConfirmationVisible(false);
    setBatchDeleteConfirmationVisible(false);
    setBatchError("");
  }, [selectedTransactions]);

  function sortBy(key: TransactionSortKey) {
    onChangeSort((currentSort) => toggleSort(currentSort, key));
  }

  function toggleBatchField(field: BatchEditField, enabled: boolean) {
    setBatchDraft((currentDraft) => {
      let enabledFields = enabled
        ? currentDraft.enabledFields.includes(field)
          ? currentDraft.enabledFields
          : [...currentDraft.enabledFields, field]
        : currentDraft.enabledFields.filter((candidate) => candidate !== field);

      if (field === "subcategoryId" && enabled && !enabledFields.includes("categoryId")) {
        enabledFields = [...enabledFields, "categoryId"];
      }
      if (field === "categoryId" && !enabled) {
        enabledFields = enabledFields.filter((candidate) => candidate !== "subcategoryId");
      }
      if (field === "tagsAdd" && enabled) {
        enabledFields = enabledFields.filter((candidate) => candidate !== "tagsReplace");
      }
      if (field === "tagsReplace" && enabled) {
        enabledFields = enabledFields.filter((candidate) => candidate !== "tagsAdd");
      }

      return {
        ...currentDraft,
        enabledFields,
        subcategoryId: field === "categoryId" && !enabled ? "" : currentDraft.subcategoryId,
      };
    });
    setBatchConfirmationVisible(false);
    setBatchError("");
  }

  function patchBatchDraft(patch: Partial<Omit<TransactionBatchEditDraft, "enabledFields">>) {
    setBatchDraft((currentDraft) => {
      const nextDraft = { ...currentDraft, ...patch };
      if (patch.categoryId !== undefined && patch.categoryId !== currentDraft.categoryId) {
        nextDraft.subcategoryId = "";
      }
      return nextDraft;
    });
    setBatchConfirmationVisible(false);
    setBatchError("");
  }

  function toggleTransactionSelection(transactionId: string) {
    const isCurrentlySelected = selectedTransactionIdSet.has(transactionId);
    const nextSelectedIds = isCurrentlySelected
      ? selectedTransactionIds.filter((currentId) => currentId !== transactionId)
      : [...selectedTransactionIds, transactionId];

    setSelectedTransactionIds(nextSelectedIds);
    if (isCurrentlySelected && expandedTransactionId === transactionId) {
      const nextExpandedTransaction = transactions.find(
        (transaction) => transaction.id === nextSelectedIds[0],
      );
      setExpandedTransactionId(nextExpandedTransaction?.id ?? null);
      setEditDraft(nextExpandedTransaction ? createTransactionEditDraft(nextExpandedTransaction) : null);
      setEditError("");
      setDeleteConfirmationId(null);
    }
    setBatchConfirmationVisible(false);
    setBatchError("");
  }

  function selectVisibleTransactions() {
    setSelectedTransactionIds(transactions.map((transaction) => transaction.id));
    setBatchConfirmationVisible(false);
    setBatchError("");
  }

  function clearTransactionSelection() {
    setSelectedTransactionIds([]);
    setBatchDraft(defaultTransactionBatchEditDraft);
    setBatchConfirmationVisible(false);
    setBatchDeleteConfirmationVisible(false);
    setBatchError("");
    setDeleteConfirmationId(null);
    setEditDraft(null);
    setEditError("");
    setExpandedTransactionId(null);
  }

  function requestBatchDeleteConfirmation() {
    if (selectedTransactions.length === 0) {
      return;
    }

    setBatchConfirmationVisible(false);
    setBatchDeleteConfirmationVisible(true);
    setBatchError("");
  }

  function confirmBatchDelete() {
    const transactionIds = selectedTransactions.map((transaction) => transaction.id);
    if (transactionIds.length === 0) {
      return;
    }

    onDeleteTransactions(transactionIds);
    clearTransactionSelection();
  }

  function validateBatchDraft(): string | undefined {
    const enabledFieldSet = new Set(batchDraft.enabledFields);

    if (selectedTransactions.length === 0) {
      return "Sélectionne au moins une transaction.";
    }
    if (batchDraft.enabledFields.length === 0) {
      return "Coche au moins un champ à modifier.";
    }
    if (enabledFieldSet.has("date") && !batchDraft.date.trim()) {
      return "La date est obligatoire.";
    }
    if (enabledFieldSet.has("description") && !batchDraft.description.trim()) {
      return "La description est obligatoire.";
    }
    if (enabledFieldSet.has("accountId") && !batchDraft.accountId.trim()) {
      return "Le compte est obligatoire.";
    }
    if (
      enabledFieldSet.has("amountCents") &&
      parseAmountInputToCents(batchDraft.amountValue) === undefined
    ) {
      return "Le montant doit être un nombre valide.";
    }
    if (enabledFieldSet.has("categoryId") || enabledFieldSet.has("subcategoryId")) {
      if (!selectedBatchCategory) {
        return "La catégorie sélectionnée est introuvable.";
      }
      if (
        enabledFieldSet.has("subcategoryId") &&
        batchDraft.subcategoryId &&
        !selectedBatchCategory.subcategories.some(
          (subcategory) => subcategory.id === batchDraft.subcategoryId,
        )
      ) {
        return "La sous-catégorie ne correspond pas à la catégorie sélectionnée.";
      }
    }
    if (enabledFieldSet.has("tagsAdd") && parseTagsInput(batchDraft.tagsAddValue).length === 0) {
      return "Ajoute au moins un tag à appliquer.";
    }

    return undefined;
  }

  function requestBatchConfirmation() {
    const validationError = validateBatchDraft();
    if (validationError) {
      setBatchError(validationError);
      setBatchConfirmationVisible(false);
      return;
    }

    setBatchError("");
    setBatchConfirmationVisible(true);
  }

  function applyBatchEdit() {
    const validationError = validateBatchDraft();
    if (validationError) {
      setBatchError(validationError);
      setBatchConfirmationVisible(false);
      return;
    }

    const enabledFieldSet = new Set(batchDraft.enabledFields);
    const amountCents = enabledFieldSet.has("amountCents")
      ? parseAmountInputToCents(batchDraft.amountValue)
      : undefined;
    const tagsToAdd = enabledFieldSet.has("tagsAdd")
      ? parseTagsInput(batchDraft.tagsAddValue)
      : [];
    const replacementTags = enabledFieldSet.has("tagsReplace")
      ? parseTagsInput(batchDraft.tagsReplaceValue)
      : undefined;

    const nextTransactions = selectedTransactions.map((transaction) => {
      const nextTransaction: BudgetTransaction = { ...transaction };

      if (enabledFieldSet.has("date")) {
        nextTransaction.date = batchDraft.date.trim();
      }
      if (enabledFieldSet.has("description")) {
        nextTransaction.description = batchDraft.description.trim();
      }
      if (enabledFieldSet.has("accountId")) {
        nextTransaction.accountId = batchDraft.accountId.trim();
      }
      if (enabledFieldSet.has("beneficiary")) {
        nextTransaction.beneficiary = batchDraft.beneficiary.trim() || undefined;
      }
      if (enabledFieldSet.has("amountCents") && amountCents !== undefined) {
        nextTransaction.amountCents = amountCents;
      }
      if (enabledFieldSet.has("categoryId")) {
        nextTransaction.categoryId = batchDraft.categoryId;
        if (
          selectedBatchCategory &&
          nextTransaction.subcategoryId &&
          !selectedBatchCategory.subcategories.some(
            (subcategory) => subcategory.id === nextTransaction.subcategoryId,
          )
        ) {
          nextTransaction.subcategoryId = undefined;
        }
        nextTransaction.customFields = pruneCustomFieldValues(
          nextTransaction.customFields ?? {},
          selectedBatchCategory?.customFields ?? [],
        );
      }
      if (enabledFieldSet.has("subcategoryId")) {
        nextTransaction.categoryId = batchDraft.categoryId;
        nextTransaction.subcategoryId = batchDraft.subcategoryId || undefined;
        nextTransaction.customFields = pruneCustomFieldValues(
          nextTransaction.customFields ?? {},
          selectedBatchCategory?.customFields ?? [],
        );
      }
      if (enabledFieldSet.has("tagsAdd")) {
        nextTransaction.tags = mergeTagCatalog(nextTransaction.tags, tagsToAdd);
      }
      if (replacementTags !== undefined) {
        nextTransaction.tags = replacementTags;
      }

      return nextTransaction;
    });

    onUpdateTransactions(nextTransactions);
    setBatchDraft(defaultTransactionBatchEditDraft);
    setBatchConfirmationVisible(false);
    setBatchDeleteConfirmationVisible(false);
    setBatchError("");
    setSelectedTransactionIds([]);
    setDeleteConfirmationId(null);
    setEditDraft(null);
    setEditError("");
    setExpandedTransactionId(null);
  }

  function toggleTransactionEditor(transaction: EnrichedBudgetTransaction) {
    if (expandedTransactionId === transaction.id) {
      setDeleteConfirmationId(null);
      setEditDraft(null);
      setEditError("");
      setExpandedTransactionId(null);
      if (
        selectedTransactionIds.length === 1 &&
        selectedTransactionIds[0] === transaction.id
      ) {
        setSelectedTransactionIds([]);
      }
      return;
    }

    setDeleteConfirmationId(null);
    setEditDraft(createTransactionEditDraft(transaction));
    setEditError("");
    setExpandedTransactionId(transaction.id);
    setSelectedTransactionIds((currentIds) => {
      if (currentIds.includes(transaction.id)) {
        return currentIds;
      }
      return currentIds.length > 1 ? [...currentIds, transaction.id] : [transaction.id];
    });
    setBatchConfirmationVisible(false);
    setBatchError("");
  }

  function addManualTransaction() {
    const nextTransaction = createManualBudgetTransaction({
      categories,
      filters: overviewFilters,
      trackedAccounts,
    });

    onChangeSearch("");
    onToggleOnlyExpenses(false);
    onChangeFilters((currentFilters) =>
      ensureManualTransactionVisibleInOverviewFilters(currentFilters, nextTransaction),
    );
    onAddTransaction(nextTransaction);
    setSelectedTransactionIds([nextTransaction.id]);
    setBatchConfirmationVisible(false);
    setBatchError("");
    setDeleteConfirmationId(null);
    setEditDraft(createTransactionEditDraft(nextTransaction));
    setEditError("");
    setExpandedTransactionId(nextTransaction.id);
  }

  function filterByCategory(categoryId: string) {
    onChangeFilters((currentFilters) => ({
      ...currentFilters,
      categoryIds: [categoryId],
      subcategoryKeys: [],
    }));
  }

  function patchEditDraft(patch: Partial<TransactionEditDraft>) {
    setEditDraft((currentDraft) => {
      if (!currentDraft) {
        return currentDraft;
      }

      const nextDraft = { ...currentDraft, ...patch };
      if (patch.categoryId !== undefined && patch.categoryId !== currentDraft.categoryId) {
        nextDraft.subcategoryId = "";
      }
      return nextDraft;
    });
    setEditError("");
  }

  function patchCustomField(fieldId: string, value: string) {
    setEditDraft((currentDraft) =>
      currentDraft
        ? {
            ...currentDraft,
            customFields: {
              ...currentDraft.customFields,
              [fieldId]: value,
            },
          }
        : currentDraft,
    );
    setEditError("");
  }

  function saveTransaction(transaction: EnrichedBudgetTransaction) {
    if (!editDraft) {
      return;
    }

    const selectedCategory = categories.find((category) => category.id === editDraft.categoryId);
    const amountCents = parseAmountInputToCents(editDraft.amountValue);

    if (!editDraft.date.trim()) {
      setEditError("La date est obligatoire.");
      return;
    }
    if (!editDraft.description.trim()) {
      setEditError("La description est obligatoire.");
      return;
    }
    if (!editDraft.accountId.trim()) {
      setEditError("Le compte est obligatoire.");
      return;
    }
    if (amountCents === undefined) {
      setEditError("Le montant doit être un nombre valide.");
      return;
    }
    if (!selectedCategory) {
      setEditError("La catégorie sélectionnée est introuvable.");
      return;
    }
    if (
      editDraft.subcategoryId &&
      !selectedCategory.subcategories.some(
        (subcategory) => subcategory.id === editDraft.subcategoryId,
      )
    ) {
      setEditError("La sous-catégorie ne correspond pas à la catégorie sélectionnée.");
      return;
    }

    const nextTransaction: BudgetTransaction = {
      ...transaction,
      accountId: editDraft.accountId.trim(),
      amountCents,
      beneficiary: editDraft.beneficiary.trim() || undefined,
      categoryId: editDraft.categoryId,
      customFields: pruneCustomFieldValues(
        editDraft.customFields,
        selectedCategory.customFields ?? [],
      ),
      date: editDraft.date.trim(),
      description: editDraft.description.trim(),
      originalBankLabel: editDraft.originalBankLabel.trim() || undefined,
      subcategoryId: editDraft.subcategoryId || undefined,
      tags: parseTagsInput(editDraft.tagsValue),
    };

    onUpdateTransaction(nextTransaction);
    setDeleteConfirmationId(null);
    setEditDraft(null);
    setEditError("");
    setExpandedTransactionId(null);
    setSelectedTransactionIds((currentIds) =>
      currentIds.filter((transactionId) => transactionId !== transaction.id),
    );
  }

  function confirmDelete(transactionId: string) {
    onDeleteTransaction(transactionId);
    setDeleteConfirmationId(null);
    setEditDraft(null);
    setEditError("");
    setExpandedTransactionId(null);
  }

  return (
    <section className="overview-ledger-section report-section">
      <div className="section-heading ledger-heading">
        <div>
          <p className="eyebrow">Registre filtré</p>
          <h2>Liste des transactions</h2>
        </div>
        <span className="section-note">Même périmètre que les filtres de la vue générale.</span>
      </div>

      <div className="overview-ledger-controls">
        <label className="search-field ledger-search has-clear">
          Recherche dans les lignes
          <span>
            <Search aria-hidden="true" size={17} />
            <input
              value={search}
              onChange={(event) => onChangeSearch(event.target.value)}
              placeholder="Description, montant, compte, catégorie, tag..."
            />
            {search ? (
              <button
                aria-label="Vider la recherche dans les lignes"
                className="search-clear-button"
                onClick={() => onChangeSearch("")}
                type="button"
              >
                <X aria-hidden="true" size={14} />
              </button>
            ) : null}
          </span>
        </label>
        <label className="toggle-line inline-toggle">
          <input
            checked={onlyExpenses}
            onChange={(event) => onToggleOnlyExpenses(event.target.checked)}
            type="checkbox"
          />
          Sorties uniquement
        </label>
        <button
          aria-label="Ajouter une transaction manuellement"
          className="ledger-add-button"
          onClick={addManualTransaction}
          title="Ajouter une transaction"
          type="button"
        >
          <Plus aria-hidden="true" size={18} />
        </button>
      </div>

      <div className="transaction-result-summary overview-ledger-summary">
        <MetricCard label="Balance" value={formatAmount(totals.balanceCents)} />
        <MetricCard
          label={pluralize(transactions.length, "Mouvement", "Mouvements")}
          value={formatNumber(transactions.length)}
        />
      </div>

      {highlightedDate ? (
        <div className="graph-date-highlight-note" role="status">
          <CalendarDays aria-hidden="true" size={15} />
          <span>
            Jour verrouillé : {formatDate(highlightedDate)} ·{" "}
            {formatCount(highlightedTransactionCount, "transaction mise en avant", "transactions mises en avant")}
          </span>
        </div>
      ) : null}

      <div className="batch-selection-toolbar">
        <div>
          <strong>Sélection multiple</strong>
          <span>Coche les lignes, puis ouvre une transaction sélectionnée pour modifier le groupe.</span>
        </div>
        <div className="batch-selection-actions">
          <span>{formatCount(selectedTransactions.length, "transaction sélectionnée", "transactions sélectionnées")}</span>
          <button
            className="secondary-button"
            disabled={transactions.length === 0}
            onClick={selectVisibleTransactions}
            type="button"
          >
            Sélectionner la vue
          </button>
          {selectedTransactions.length > 0 ? (
            <>
              <button
                className="delete-transaction-button batch-delete-button"
                onClick={requestBatchDeleteConfirmation}
                type="button"
              >
                <Trash2 aria-hidden="true" size={16} />
                Supprimer la sélection
              </button>
              <button className="secondary-button" onClick={clearTransactionSelection} type="button">
                Vider
              </button>
            </>
          ) : null}
        </div>
      </div>

      {batchDeleteConfirmationVisible ? (
        <div className="transaction-delete-confirmation batch-delete-confirmation" role="alert">
          <div>
            <strong>
              Supprimer définitivement {formatCount(
                selectedTransactions.length,
                "cette transaction",
                "ces transactions",
              )} ?
            </strong>
            <p>Cette action retirera immédiatement toutes les lignes sélectionnées.</p>
          </div>
          <div className="batch-delete-confirmation-actions">
            <button
              className="secondary-button"
              onClick={() => setBatchDeleteConfirmationVisible(false)}
              type="button"
            >
              Annuler
            </button>
            <button className="delete-transaction-button" onClick={confirmBatchDelete} type="button">
              Supprimer définitivement
            </button>
          </div>
        </div>
      ) : null}

      <div className="dense-table-shell" style={tableShellStyle}>
        <table className="dense-table overview-ledger-table">
          <thead>
            <tr>
              <th className="selection-header">
                <input
                  aria-label="Sélectionner toutes les transactions visibles"
                  checked={transactions.length > 0 && selectedTransactions.length === transactions.length}
                  disabled={transactions.length === 0}
                  onChange={(event) =>
                    event.target.checked ? selectVisibleTransactions() : clearTransactionSelection()
                  }
                  type="checkbox"
                />
              </th>
              <SortableHeader label="Date" onClick={() => sortBy("date")} sort={sort} sortKey="date" />
              <SortableHeader label="Description" onClick={() => sortBy("description")} sort={sort} sortKey="description" />
              <SortableHeader label="Compte" onClick={() => sortBy("account")} sort={sort} sortKey="account" />
              <SortableHeader label="Catégorie" onClick={() => sortBy("category")} sort={sort} sortKey="category" />
              <th>Sous-cat.</th>
              <th>Tags</th>
              <SortableHeader label="Montant" onClick={() => sortBy("amount")} sort={sort} sortKey="amount" align="right" />
            </tr>
          </thead>
          <tbody>
            {transactions.length > 0 ? (
              transactions.map((transaction) => {
                const isExpanded = expandedTransactionId === transaction.id;
                const isSelected = selectedTransactionIdSet.has(transaction.id);
                const isGraphDayMatch = transaction.date === highlightedDate;
                const isBatchEditExpanded =
                  isExpanded && isSelected && selectedTransactions.length > 1;
                return (
                  <Fragment key={transaction.id}>
                    <tr
                      aria-expanded={isExpanded}
                      aria-selected={isSelected}
                      className={`ledger-transaction-row ${isExpanded ? "is-expanded" : ""} ${
                        isSelected ? "is-selected-for-batch" : ""
                      } ${isGraphDayMatch ? "is-graph-day-match" : ""}`}
                      onClick={(event) => {
                        if (event.ctrlKey || event.metaKey) {
                          event.preventDefault();
                          toggleTransactionSelection(transaction.id);
                          return;
                        }
                        toggleTransactionEditor(transaction);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          if (event.ctrlKey || event.metaKey) {
                            toggleTransactionSelection(transaction.id);
                            return;
                          }
                          toggleTransactionEditor(transaction);
                        }
                      }}
                      tabIndex={0}
                    >
                      <td className="selection-cell">
                        <input
                          aria-label={`Sélectionner ${transaction.description}`}
                          checked={isSelected}
                          onChange={() => toggleTransactionSelection(transaction.id)}
                          onClick={(event) => event.stopPropagation()}
                          type="checkbox"
                        />
                      </td>
                      <td className="date-cell">{formatDate(transaction.date)}</td>
                      <td className="description-cell">{transaction.description}</td>
                      <td>{transaction.accountId}</td>
                      <td>
                        <button
                          aria-label={`Filtrer les transactions sur la catégorie ${transaction.categoryName}`}
                          aria-pressed={
                            overviewFilters.categoryIds.length === 1 &&
                            overviewFilters.categoryIds[0] === transaction.categoryId
                          }
                          className="category-pill category-filter-button"
                          onClick={(event) => {
                            event.stopPropagation();
                            filterByCategory(transaction.categoryId);
                          }}
                          onKeyDown={(event) => event.stopPropagation()}
                          title={`Afficher uniquement la catégorie ${transaction.categoryName}`}
                          type="button"
                        >
                          {transaction.categoryName}
                        </button>
                      </td>
                      <td>{transaction.subcategoryName ?? ""}</td>
                      <td className="tag-cell">{transaction.tags.join(", ")}</td>
                      <td className={transaction.amountCents < 0 ? "amount-cell outflow" : "amount-cell inflow"}>
                        {formatAmount(transaction.amountCents)}
                      </td>
                    </tr>
                    {isExpanded && (isBatchEditExpanded || editDraft) ? (
                      <tr className="transaction-edit-row">
                        <td colSpan={8}>
                          {isBatchEditExpanded ? (
                            <TransactionBatchEditAccordion
                              accountOptions={batchAccountOptions}
                              categories={categories}
                              confirmationVisible={batchConfirmationVisible}
                              draft={batchDraft}
                              error={batchError}
                              onApply={applyBatchEdit}
                              onCancel={clearTransactionSelection}
                              onCancelConfirmation={() => setBatchConfirmationVisible(false)}
                              onPatchDraft={patchBatchDraft}
                              onRequestConfirmation={requestBatchConfirmation}
                              onToggleField={toggleBatchField}
                              selectedFieldLabels={selectedBatchFieldLabels}
                              selectedTransactionCount={selectedTransactions.length}
                              tagCatalog={tagCatalog}
                            />
                          ) : editDraft ? (
                            <TransactionEditAccordion
                              categories={categories}
                              deleteConfirmationVisible={deleteConfirmationId === transaction.id}
                              draft={editDraft}
                              error={editError}
                              onCancelDelete={() => setDeleteConfirmationId(null)}
                              onConfirmDelete={() => confirmDelete(transaction.id)}
                              onPatchCustomField={patchCustomField}
                              onPatchDraft={patchEditDraft}
                              onQuickCreateCategory={onQuickCreateCategory}
                              onQuickCreateSubcategory={onQuickCreateSubcategory}
                              onQuickCreateTag={onQuickCreateTag}
                              onRequestDelete={() => setDeleteConfirmationId(transaction.id)}
                              onSave={() => saveTransaction(transaction)}
                              tagCatalog={tagCatalog}
                              transaction={transaction}
                              trackedAccounts={trackedAccounts}
                            />
                          ) : null}
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })
            ) : (
              <tr>
                <td className="empty-table-state" colSpan={8}>
                  Aucune transaction pour ces filtres.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function TransactionEditAccordion({
  categories,
  deleteConfirmationVisible,
  draft,
  error,
  onCancelDelete,
  onConfirmDelete,
  onPatchCustomField,
  onPatchDraft,
  onQuickCreateCategory,
  onQuickCreateSubcategory,
  onQuickCreateTag,
  onRequestDelete,
  onSave,
  tagCatalog,
  transaction,
  trackedAccounts,
}: {
  categories: CategoryDefinition[];
  deleteConfirmationVisible: boolean;
  draft: TransactionEditDraft;
  error: string;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
  onPatchCustomField: (fieldId: string, value: string) => void;
  onPatchDraft: (patch: Partial<TransactionEditDraft>) => void;
  onQuickCreateCategory: (name: string) => string | undefined;
  onQuickCreateSubcategory: (categoryId: string, name: string) => string | undefined;
  onQuickCreateTag: (name: string) => string | undefined;
  onRequestDelete: () => void;
  onSave: () => void;
  tagCatalog: string[];
  transaction: EnrichedBudgetTransaction;
  trackedAccounts: string[];
}) {
  const selectedCategory = categories.find((category) => category.id === draft.categoryId);
  const subcategories = selectedCategory?.subcategories ?? [];
  const customFields = selectedCategory?.customFields ?? [];
  const accountOptions = trackedAccounts.includes(draft.accountId)
    ? trackedAccounts
    : [...trackedAccounts, draft.accountId].filter(Boolean);

  return (
    <form
      className="transaction-edit-panel"
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
    >
      <div className="transaction-edit-heading">
        <div>
          <p className="eyebrow">Modification</p>
          <h3>{transaction.description}</h3>
        </div>
      </div>

      <div className="transaction-edit-grid">
        <label>
          Date
          <input
            onChange={(event) => onPatchDraft({ date: event.target.value })}
            type="date"
            value={draft.date}
          />
        </label>
        <label>
          Montant signé
          <input
            inputMode="decimal"
            onChange={(event) => onPatchDraft({ amountValue: event.target.value })}
            placeholder="-42,50"
            value={draft.amountValue}
          />
        </label>
        <label>
          Compte
          <select
            onChange={(event) => onPatchDraft({ accountId: event.target.value })}
            value={draft.accountId}
          >
            {accountOptions.map((accountId) => (
              <option key={accountId} value={accountId}>
                {accountId}
              </option>
            ))}
          </select>
        </label>
        <label>
          Bénéficiaire
          <input
            onChange={(event) => onPatchDraft({ beneficiary: event.target.value })}
            placeholder="Optionnel"
            value={draft.beneficiary}
          />
        </label>
        <label className="wide-field">
          Description
          <input
            onChange={(event) => onPatchDraft({ description: event.target.value })}
            value={draft.description}
          />
        </label>
        <label className="wide-field">
          Libellé bancaire original
          <textarea
            onChange={(event) => onPatchDraft({ originalBankLabel: event.target.value })}
            placeholder="Optionnel — libellé brut fourni par la banque"
            rows={2}
            value={draft.originalBankLabel}
          />
        </label>
        <div className="transaction-quick-create-field">
          <label>
            Catégorie
            <select
              onChange={(event) =>
                onPatchDraft({
                  categoryId: event.target.value,
                  customFields: {},
                  subcategoryId: "",
                })
              }
              value={draft.categoryId}
            >
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>
          <QuickCreateControl
            actionLabel="Nouvelle catégorie"
            onCreate={(name) => {
              const categoryId = onQuickCreateCategory(name);
              if (!categoryId) {
                return false;
              }
              onPatchDraft({ categoryId, customFields: {}, subcategoryId: "" });
              return true;
            }}
            placeholder="Nom de la catégorie"
          />
        </div>
        <div className="transaction-quick-create-field">
          <label>
            Sous-catégorie
            <select
              disabled={!selectedCategory}
              onChange={(event) => onPatchDraft({ subcategoryId: event.target.value })}
              value={draft.subcategoryId}
            >
              <option value="">Aucune</option>
              {subcategories.map((subcategory) => (
                <option key={subcategory.id} value={subcategory.id}>
                  {subcategory.name}
                </option>
              ))}
            </select>
          </label>
          <QuickCreateControl
            actionLabel="Nouvelle sous-catégorie"
            disabled={!selectedCategory}
            disabledHint="Choisis d’abord une catégorie"
            onCreate={(name) => {
              if (!selectedCategory) {
                return false;
              }
              const subcategoryId = onQuickCreateSubcategory(selectedCategory.id, name);
              if (!subcategoryId) {
                return false;
              }
              onPatchDraft({ subcategoryId });
              return true;
            }}
            placeholder="Nom de la sous-catégorie"
          />
        </div>
        <div className="wide-field tag-editor-field">
          <label>
            Tags
            <input
              onChange={(event) => onPatchDraft({ tagsValue: event.target.value })}
              placeholder="Maison, Santé, Récurrent"
              value={draft.tagsValue}
            />
          </label>
          <TagSuggestionChips
            onPickTag={(tag) =>
              onPatchDraft({ tagsValue: appendTagToTagsInput(draft.tagsValue, tag) })
            }
            tagCatalog={tagCatalog}
            tagsValue={draft.tagsValue}
          />
          <QuickCreateControl
            actionLabel="Nouveau tag"
            onCreate={(name) => {
              const tag = onQuickCreateTag(name);
              if (!tag) {
                return false;
              }
              onPatchDraft({ tagsValue: appendTagToTagsInput(draft.tagsValue, tag) });
              return true;
            }}
            placeholder="Nom du tag"
          />
        </div>
      </div>

      {customFields.length > 0 ? (
        <div className="transaction-edit-custom-fields">
          <h4>Champs spéciaux</h4>
          <div className="transaction-edit-grid compact">
            {customFields.map((field) => (
              <label key={field.id}>
                {field.label}
                <span className={field.unit ? "unit-input" : undefined}>
                  <input
                    onChange={(event) => onPatchCustomField(field.id, event.target.value)}
                    required={field.required}
                    type={field.type === "number" ? "number" : field.type}
                    value={draft.customFields[field.id] ?? ""}
                  />
                  {field.unit ? <small>{field.unit}</small> : null}
                </span>
              </label>
            ))}
          </div>
        </div>
      ) : null}

      {error ? <p className="transaction-edit-error">{error}</p> : null}

      {deleteConfirmationVisible ? (
        <div className="transaction-delete-confirmation">
          <div>
            <strong>Confirmer la suppression ?</strong>
            <p>La transaction sera retirée des totaux et de la liste locale.</p>
          </div>
          <div className="transaction-edit-actions">
            <button className="secondary-button" onClick={onCancelDelete} type="button">
              Annuler
            </button>
            <button className="delete-transaction-button" onClick={onConfirmDelete} type="button">
              Supprimer définitivement
            </button>
          </div>
        </div>
      ) : (
        <div className="transaction-edit-actions">
          <button className="delete-transaction-button" onClick={onRequestDelete} type="button">
            Supprimer
          </button>
          <button className="save-transaction-button" type="submit">
            Enregistrer
          </button>
        </div>
      )}
    </form>
  );
}

function TransactionBatchEditAccordion({
  accountOptions,
  categories,
  confirmationVisible,
  draft,
  error,
  onApply,
  onCancel,
  onCancelConfirmation,
  onPatchDraft,
  onRequestConfirmation,
  onToggleField,
  selectedFieldLabels,
  selectedTransactionCount,
  tagCatalog,
}: {
  accountOptions: string[];
  categories: CategoryDefinition[];
  confirmationVisible: boolean;
  draft: TransactionBatchEditDraft;
  error: string;
  onApply: () => void;
  onCancel: () => void;
  onCancelConfirmation: () => void;
  onPatchDraft: (patch: Partial<Omit<TransactionBatchEditDraft, "enabledFields">>) => void;
  onRequestConfirmation: () => void;
  onToggleField: (field: BatchEditField, enabled: boolean) => void;
  selectedFieldLabels: string[];
  selectedTransactionCount: number;
  tagCatalog: string[];
}) {
  const selectedCategory = categories.find((category) => category.id === draft.categoryId);
  const subcategories = selectedCategory?.subcategories ?? [];

  function isFieldEnabled(field: BatchEditField) {
    return draft.enabledFields.includes(field);
  }

  return (
    <form
      className="transaction-edit-panel transaction-batch-edit-panel"
      onSubmit={(event) => {
        event.preventDefault();
        onRequestConfirmation();
      }}
    >
      <div className="transaction-edit-heading batch-edit-heading">
        <div>
          <p className="eyebrow">Modifications groupées</p>
          <h3>
            {formatCount(selectedTransactionCount, "transaction")}{" "}
            {pluralize(selectedTransactionCount, "sélectionnée", "sélectionnées")}
          </h3>
        </div>
        <span className="batch-warning-pill">
          {formatCount(draft.enabledFields.length, "champ actif", "champs actifs")}
        </span>
      </div>

      <div className="batch-edit-grid">
        <label className={`batch-field ${isFieldEnabled("date") ? "is-enabled" : ""}`}>
          <span className="batch-field-toggle">
            <input
              checked={isFieldEnabled("date")}
              onChange={(event) => onToggleField("date", event.target.checked)}
              type="checkbox"
            />
            Date
          </span>
          <input
            disabled={!isFieldEnabled("date")}
            onChange={(event) => onPatchDraft({ date: event.target.value })}
            type="date"
            value={draft.date}
          />
        </label>

        <label className={`batch-field ${isFieldEnabled("amountCents") ? "is-enabled" : ""}`}>
          <span className="batch-field-toggle">
            <input
              checked={isFieldEnabled("amountCents")}
              onChange={(event) => onToggleField("amountCents", event.target.checked)}
              type="checkbox"
            />
            Montant signé
          </span>
          <input
            disabled={!isFieldEnabled("amountCents")}
            inputMode="decimal"
            onChange={(event) => onPatchDraft({ amountValue: event.target.value })}
            placeholder="Valeurs différentes"
            value={draft.amountValue}
          />
        </label>

        <label className={`batch-field ${isFieldEnabled("accountId") ? "is-enabled" : ""}`}>
          <span className="batch-field-toggle">
            <input
              checked={isFieldEnabled("accountId")}
              onChange={(event) => onToggleField("accountId", event.target.checked)}
              type="checkbox"
            />
            Compte
          </span>
          <select
            disabled={!isFieldEnabled("accountId")}
            onChange={(event) => onPatchDraft({ accountId: event.target.value })}
            value={draft.accountId}
          >
            <option value="">{isFieldEnabled("accountId") ? "Choisir..." : "Valeurs différentes"}</option>
            {accountOptions.map((accountId) => (
              <option key={accountId} value={accountId}>
                {accountId}
              </option>
            ))}
          </select>
        </label>

        <label className={`batch-field ${isFieldEnabled("beneficiary") ? "is-enabled" : ""}`}>
          <span className="batch-field-toggle">
            <input
              checked={isFieldEnabled("beneficiary")}
              onChange={(event) => onToggleField("beneficiary", event.target.checked)}
              type="checkbox"
            />
            Bénéficiaire
          </span>
          <input
            disabled={!isFieldEnabled("beneficiary")}
            onChange={(event) => onPatchDraft({ beneficiary: event.target.value })}
            placeholder="Vide = effacer"
            value={draft.beneficiary}
          />
        </label>

        <label className={`batch-field wide-field ${isFieldEnabled("description") ? "is-enabled" : ""}`}>
          <span className="batch-field-toggle">
            <input
              checked={isFieldEnabled("description")}
              onChange={(event) => onToggleField("description", event.target.checked)}
              type="checkbox"
            />
            Description
          </span>
          <input
            disabled={!isFieldEnabled("description")}
            onChange={(event) => onPatchDraft({ description: event.target.value })}
            placeholder="Valeurs différentes"
            value={draft.description}
          />
        </label>

        <label className={`batch-field ${isFieldEnabled("categoryId") ? "is-enabled" : ""}`}>
          <span className="batch-field-toggle">
            <input
              checked={isFieldEnabled("categoryId")}
              onChange={(event) => onToggleField("categoryId", event.target.checked)}
              type="checkbox"
            />
            Catégorie
          </span>
          <select
            disabled={!isFieldEnabled("categoryId")}
            onChange={(event) => onPatchDraft({ categoryId: event.target.value })}
            value={draft.categoryId}
          >
            <option value="">{isFieldEnabled("categoryId") ? "Choisir..." : "Valeurs différentes"}</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </label>

        <label className={`batch-field ${isFieldEnabled("subcategoryId") ? "is-enabled" : ""}`}>
          <span className="batch-field-toggle">
            <input
              checked={isFieldEnabled("subcategoryId")}
              onChange={(event) => onToggleField("subcategoryId", event.target.checked)}
              type="checkbox"
            />
            Sous-catégorie
          </span>
          <select
            disabled={!isFieldEnabled("subcategoryId") || !draft.categoryId}
            onChange={(event) => onPatchDraft({ subcategoryId: event.target.value })}
            value={draft.subcategoryId}
          >
            <option value="">{isFieldEnabled("subcategoryId") ? "Aucune" : "Valeurs différentes"}</option>
            {subcategories.map((subcategory) => (
              <option key={subcategory.id} value={subcategory.id}>
                {subcategory.name}
              </option>
            ))}
          </select>
        </label>

        <div className={`batch-field tag-editor-field ${isFieldEnabled("tagsAdd") ? "is-enabled" : ""}`}>
          <label className="batch-field-toggle">
            <input
              checked={isFieldEnabled("tagsAdd")}
              onChange={(event) => onToggleField("tagsAdd", event.target.checked)}
              type="checkbox"
            />
            Ajouter des tags
          </label>
          <input
            disabled={!isFieldEnabled("tagsAdd")}
            onChange={(event) => onPatchDraft({ tagsAddValue: event.target.value })}
            placeholder="Tag 1, Tag 2"
            value={draft.tagsAddValue}
          />
          {isFieldEnabled("tagsAdd") ? (
            <TagSuggestionChips
              onPickTag={(tag) =>
                onPatchDraft({
                  tagsAddValue: appendTagToTagsInput(draft.tagsAddValue, tag),
                })
              }
              tagCatalog={tagCatalog}
              tagsValue={draft.tagsAddValue}
            />
          ) : null}
        </div>

        <div className={`batch-field tag-editor-field ${isFieldEnabled("tagsReplace") ? "is-enabled" : ""}`}>
          <label className="batch-field-toggle">
            <input
              checked={isFieldEnabled("tagsReplace")}
              onChange={(event) => onToggleField("tagsReplace", event.target.checked)}
              type="checkbox"
            />
            Remplacer les tags
          </label>
          <input
            disabled={!isFieldEnabled("tagsReplace")}
            onChange={(event) => onPatchDraft({ tagsReplaceValue: event.target.value })}
            placeholder="Vide = retirer les tags"
            value={draft.tagsReplaceValue}
          />
          {isFieldEnabled("tagsReplace") ? (
            <TagSuggestionChips
              onPickTag={(tag) =>
                onPatchDraft({
                  tagsReplaceValue: appendTagToTagsInput(draft.tagsReplaceValue, tag),
                })
              }
              tagCatalog={tagCatalog}
              tagsValue={draft.tagsReplaceValue}
            />
          ) : null}
        </div>
      </div>

      {error ? <p className="transaction-edit-error">{error}</p> : null}

      {confirmationVisible ? (
        <div className="batch-confirmation-panel" role="alertdialog">
          <div>
            <strong>
              {formatCount(selectedTransactionCount, "transaction")}{" "}
              {pluralize(selectedTransactionCount, "sera modifiée", "seront modifiées")}
            </strong>
            <p>
              Champs appliqués: {selectedFieldLabels.length > 0 ? selectedFieldLabels.join(", ") : "aucun"}.
            </p>
          </div>
          <div className="transaction-edit-actions">
            <button className="secondary-button" onClick={onCancelConfirmation} type="button">
              Annuler
            </button>
            <button className="save-transaction-button" onClick={onApply} type="button">
              Confirmer
            </button>
          </div>
        </div>
      ) : (
        <div className="transaction-edit-actions">
          <button className="secondary-button" onClick={onCancel} type="button">
            Annuler
          </button>
          <button className="save-transaction-button" type="submit">
            Préparer la modification
          </button>
        </div>
      )}
    </form>
  );
}

function QuickCreateControl({
  actionLabel,
  disabled = false,
  disabledHint,
  onCreate,
  placeholder,
}: {
  actionLabel: string;
  disabled?: boolean;
  disabledHint?: string;
  onCreate: (name: string) => boolean;
  placeholder: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [value, setValue] = useState("");

  function submit() {
    const trimmedValue = value.trim();
    if (!trimmedValue || !onCreate(trimmedValue)) {
      return;
    }
    setValue("");
    setIsOpen(false);
  }

  if (!isOpen) {
    return (
      <button
        aria-expanded="false"
        className="quick-create-trigger"
        disabled={disabled}
        onClick={() => setIsOpen(true)}
        title={disabled ? disabledHint : actionLabel}
        type="button"
      >
        <Plus aria-hidden="true" size={14} />
        {actionLabel}
      </button>
    );
  }

  return (
    <div className="quick-create-control">
      <input
        aria-label={actionLabel}
        autoFocus
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            submit();
          }
        }}
        placeholder={placeholder}
        value={value}
      />
      <button
        className="quick-create-confirm"
        disabled={!value.trim()}
        onClick={submit}
        type="button"
      >
        <Check aria-hidden="true" size={15} />
        Ajouter
      </button>
      <button
        aria-label={`Annuler : ${actionLabel}`}
        className="quick-create-cancel"
        onClick={() => {
          setIsOpen(false);
          setValue("");
        }}
        type="button"
      >
        <X aria-hidden="true" size={15} />
      </button>
    </div>
  );
}

function TagSuggestionChips({
  onPickTag,
  tagCatalog,
  tagsValue,
}: {
  onPickTag: (tag: string) => void;
  tagCatalog: string[];
  tagsValue: string;
}) {
  const suggestions = getTagSuggestions(tagsValue, tagCatalog);

  if (suggestions.length === 0) {
    return null;
  }

  return (
    <div className="tag-suggestion-row" aria-label="Tags suggérés">
      {suggestions.map((tag) => (
        <button
          className="tag-suggestion-chip"
          key={tag}
          onClick={() => onPickTag(tag)}
          type="button"
        >
          {tag}
        </button>
      ))}
    </div>
  );
}

function TransactionsView({
  accounts,
  categories,
  filters,
  months,
  onChangeFilters,
  onChangePage,
  onChangeSort,
  page,
  pageSize,
  sort,
  totals,
  transactions,
}: {
  accounts: string[];
  categories: CategoryDefinition[];
  filters: TransactionFilters;
  months: string[];
  onChangeFilters: Dispatch<SetStateAction<TransactionFilters>>;
  onChangePage: Dispatch<SetStateAction<number>>;
  onChangeSort: Dispatch<SetStateAction<TransactionSort>>;
  page: number;
  pageSize: number;
  sort: TransactionSort;
  totals: TransactionTotals;
  transactions: EnrichedBudgetTransaction[];
}) {
  const pageCount = Math.max(1, Math.ceil(transactions.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pageStartIndex = transactions.length === 0 ? 0 : (currentPage - 1) * pageSize;
  const pageEndIndex = Math.min(pageStartIndex + pageSize, transactions.length);
  const displayedTransactions = transactions.slice(pageStartIndex, pageEndIndex);
  const firstVisibleRow = transactions.length === 0 ? 0 : pageStartIndex + 1;
  const visibleRowCount = transactions.length === 0 ? 0 : pageEndIndex - firstVisibleRow + 1;
  const activeFilterChips = [
    filters.search ? `Recherche: ${filters.search}` : undefined,
    filters.month !== "all" ? formatMonthLabel(filters.month) : undefined,
    filters.categoryId !== "all"
      ? categories.find((category) => category.id === filters.categoryId)?.name
      : undefined,
    filters.accountId !== "all" ? filters.accountId : undefined,
    filters.onlyExpenses ? "Sorties uniquement" : "Toutes les écritures",
  ].filter((chip): chip is string => Boolean(chip));

  function patchFilters(patch: Partial<TransactionFilters>) {
    onChangeFilters((currentFilters) => ({ ...currentFilters, ...patch }));
  }

  function resetFilters() {
    onChangeFilters(defaultTransactionFilters);
    onChangeSort(defaultTransactionSort);
  }

  function sortBy(key: TransactionSortKey) {
    onChangeSort((currentSort) => toggleSort(currentSort, key));
  }

  function goToPage(nextPage: number) {
    onChangePage(Math.max(1, Math.min(pageCount, nextPage)));
  }

  return (
    <section className="view-stack">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Comme dans Excel</p>
          <h2>Liste des transactions</h2>
        </div>
        <button className="compact-button" onClick={resetFilters} type="button">
          <RotateCcw aria-hidden="true" size={16} />
          Réinitialiser
        </button>
      </div>

      <div className="transaction-filter-panel">
        <label className="search-field">
          Recherche
          <span>
            <Search aria-hidden="true" size={17} />
            <input
              value={filters.search}
              onChange={(event) => patchFilters({ search: event.target.value })}
              placeholder="Description, montant, catégorie, compte, tag..."
            />
          </span>
        </label>
        <label>
          Mois
          <select value={filters.month} onChange={(event) => patchFilters({ month: event.target.value })}>
            <option value="all">Tous les mois</option>
            {months.map((month) => (
              <option key={month} value={month}>
                {formatMonthLabel(month)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Catégorie
          <select
            value={filters.categoryId}
            onChange={(event) => patchFilters({ categoryId: event.target.value })}
          >
            <option value="all">Toutes les catégories</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Compte
          <select
            value={filters.accountId}
            onChange={(event) => patchFilters({ accountId: event.target.value })}
          >
            <option value="all">Tous les comptes</option>
            {accounts.map((account) => (
              <option key={account} value={account}>
                {account}
              </option>
            ))}
          </select>
        </label>
        <label className="toggle-line inline-toggle">
          <input
            checked={filters.onlyExpenses}
            onChange={(event) => patchFilters({ onlyExpenses: event.target.checked })}
            type="checkbox"
          />
          Sorties uniquement
        </label>
      </div>

      <div className="transaction-result-summary">
        <MetricCard
          label={pluralize(transactions.length, "Transaction", "Transactions")}
          value={formatNumber(transactions.length)}
        />
        <MetricCard label="Balance" value={formatAmount(totals.balanceCents)} />
      </div>

      <div className="active-filter-row" aria-label="Filtres actifs">
        {activeFilterChips.map((chip) => (
          <span key={chip}>{chip}</span>
        ))}
      </div>

      <div className="transaction-table-toolbar">
        <div className="table-range-summary">
          <strong>{formatCount(transactions.length, "écriture")}</strong>
          <span>
            {transactions.length > 0
              ? `${formatNumber(firstVisibleRow)} - ${formatNumber(pageEndIndex)} ${pluralize(
                  visibleRowCount,
                  "affichée",
                  "affichées",
                )}`
              : "Aucune ligne affichée"}
          </span>
        </div>
        <div className="pagination-controls" aria-label="Pagination des transactions">
          <button
            aria-label="Première page"
            className="page-icon-button"
            disabled={currentPage === 1}
            onClick={() => goToPage(1)}
            title="Première page"
            type="button"
          >
            <ChevronsLeft aria-hidden="true" size={17} />
          </button>
          <button
            aria-label="Page précédente"
            className="page-icon-button"
            disabled={currentPage === 1}
            onClick={() => goToPage(currentPage - 1)}
            title="Page précédente"
            type="button"
          >
            <ChevronLeft aria-hidden="true" size={17} />
          </button>
          <span className="page-status">
            Page {formatNumber(currentPage)} / {formatNumber(pageCount)}
          </span>
          <button
            aria-label="Page suivante"
            className="page-icon-button"
            disabled={currentPage === pageCount}
            onClick={() => goToPage(currentPage + 1)}
            title="Page suivante"
            type="button"
          >
            <ChevronRight aria-hidden="true" size={17} />
          </button>
          <button
            aria-label="Dernière page"
            className="page-icon-button"
            disabled={currentPage === pageCount}
            onClick={() => goToPage(pageCount)}
            title="Dernière page"
            type="button"
          >
            <ChevronsRight aria-hidden="true" size={17} />
          </button>
        </div>
      </div>

      <div className="dense-table-shell">
        <table className="dense-table">
          <thead>
            <tr>
              <SortableHeader label="Date" onClick={() => sortBy("date")} sort={sort} sortKey="date" />
              <SortableHeader label="Mois" onClick={() => sortBy("month")} sort={sort} sortKey="month" />
              <SortableHeader label="Description" onClick={() => sortBy("description")} sort={sort} sortKey="description" />
              <SortableHeader label="Compte" onClick={() => sortBy("account")} sort={sort} sortKey="account" />
              <SortableHeader label="Catégorie" onClick={() => sortBy("category")} sort={sort} sortKey="category" />
              <th>Sous-cat.</th>
              <th>Tags</th>
              <SortableHeader label="Montant" onClick={() => sortBy("amount")} sort={sort} sortKey="amount" align="right" />
            </tr>
          </thead>
          <tbody>
            {displayedTransactions.length > 0 ? (
              displayedTransactions.map((transaction) => (
                <tr key={transaction.id}>
                  <td className="date-cell">{formatDate(transaction.date)}</td>
                  <td>{transaction.monthLabel}</td>
                  <td className="description-cell">{transaction.description}</td>
                  <td>{transaction.accountId}</td>
                  <td>
                    <span className="category-pill">{transaction.categoryName}</span>
                  </td>
                  <td>{transaction.subcategoryName ?? ""}</td>
                  <td className="tag-cell">{transaction.tags.join(", ")}</td>
                  <td className={transaction.amountCents < 0 ? "amount-cell outflow" : "amount-cell inflow"}>
                    {formatAmount(transaction.amountCents)}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td className="empty-table-state" colSpan={8}>
                  Aucune transaction pour ces filtres.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

    </section>
  );
}

function SortableHeader({
  align,
  label,
  onClick,
  sort,
  sortKey,
}: {
  align?: "right";
  label: string;
  onClick: () => void;
  sort: TransactionSort;
  sortKey: TransactionSortKey;
}) {
  const active = sort.key === sortKey;
  const direction = active ? (sort.direction === "asc" ? "↑" : "↓") : "";

  return (
    <th className={align === "right" ? "right-header" : undefined}>
      <button className={`sort-button ${active ? "is-active" : ""}`} onClick={onClick} type="button">
        {label}
        <span>{direction}</span>
      </button>
    </th>
  );
}

function MetricCard({ label, muted, value }: { label: string; muted?: boolean; value: string }) {
  return (
    <article className={`metric-card ${muted ? "is-muted" : ""}`}>
      <span>{label}</span>
      <strong>{value}</strong>
    </article>
  );
}

function InsightCard({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <article className="insight-card">
      <span className="insight-icon">{icon}</span>
      <span>{label}</span>
      <strong>{value}</strong>
    </article>
  );
}

function Metric({ label, value, tone }: { label: string; value: number; tone: "warning" | "success" | "neutral" }) {
  return (
    <div className={`metric metric-${tone}`}>
      <span>{label}</span>
      <strong>{formatNumber(value)}</strong>
    </div>
  );
}


function createTransactionEditDraft(transaction: BudgetTransaction): TransactionEditDraft {
  return {
    accountId: transaction.accountId,
    amountValue: formatAmountInputValue(transaction.amountCents),
    beneficiary: transaction.beneficiary ?? "",
    categoryId: transaction.categoryId,
    customFields: transaction.customFields ? { ...transaction.customFields } : {},
    date: transaction.date,
    description: transaction.description,
    originalBankLabel: transaction.originalBankLabel ?? "",
    subcategoryId: transaction.subcategoryId ?? "",
    tagsValue: transaction.tags.join(", "),
  };
}

function createTransactionBatchEditDraft(
  transactions: BudgetTransaction[],
): TransactionBatchEditDraft {
  if (transactions.length === 0) {
    return defaultTransactionBatchEditDraft;
  }

  const commonAmountCents = getCommonTransactionValue(
    transactions,
    (transaction) => transaction.amountCents,
  );
  const commonCategoryId = getCommonTransactionValue(
    transactions,
    (transaction) => transaction.categoryId,
  );
  const commonTags = getCommonTransactionValue(
    transactions,
    (transaction) => transaction.tags,
    areTagListsEqual,
  );

  return {
    ...defaultTransactionBatchEditDraft,
    accountId:
      getCommonTransactionValue(transactions, (transaction) => transaction.accountId) ?? "",
    amountValue:
      commonAmountCents === undefined ? "" : formatAmountInputValue(commonAmountCents),
    beneficiary:
      getCommonTransactionValue(transactions, (transaction) => transaction.beneficiary ?? "") ?? "",
    categoryId: commonCategoryId ?? "",
    date: getCommonTransactionValue(transactions, (transaction) => transaction.date) ?? "",
    description:
      getCommonTransactionValue(transactions, (transaction) => transaction.description) ?? "",
    subcategoryId: commonCategoryId
      ? getCommonTransactionValue(transactions, (transaction) => transaction.subcategoryId ?? "") ?? ""
      : "",
    tagsReplaceValue: commonTags ? commonTags.join(", ") : "",
  };
}

function mergeTransactionBatchEditDraftWithCommonValues(
  currentDraft: TransactionBatchEditDraft,
  commonDraft: TransactionBatchEditDraft,
): TransactionBatchEditDraft {
  const enabledFields = currentDraft.enabledFields;

  return {
    ...commonDraft,
    enabledFields,
    accountId: enabledFields.includes("accountId") ? currentDraft.accountId : commonDraft.accountId,
    amountValue: enabledFields.includes("amountCents")
      ? currentDraft.amountValue
      : commonDraft.amountValue,
    beneficiary: enabledFields.includes("beneficiary")
      ? currentDraft.beneficiary
      : commonDraft.beneficiary,
    categoryId: enabledFields.includes("categoryId")
      ? currentDraft.categoryId
      : commonDraft.categoryId,
    date: enabledFields.includes("date") ? currentDraft.date : commonDraft.date,
    description: enabledFields.includes("description")
      ? currentDraft.description
      : commonDraft.description,
    subcategoryId: enabledFields.includes("subcategoryId")
      ? currentDraft.subcategoryId
      : commonDraft.subcategoryId,
    tagsAddValue: enabledFields.includes("tagsAdd")
      ? currentDraft.tagsAddValue
      : commonDraft.tagsAddValue,
    tagsReplaceValue: enabledFields.includes("tagsReplace")
      ? currentDraft.tagsReplaceValue
      : commonDraft.tagsReplaceValue,
  };
}

function getCommonTransactionValue<T>(
  transactions: BudgetTransaction[],
  getValue: (transaction: BudgetTransaction) => T,
  areEqual: (left: T, right: T) => boolean = Object.is,
): T | undefined {
  if (transactions.length === 0) {
    return undefined;
  }

  const firstValue = getValue(transactions[0]);
  return transactions.every((transaction) => areEqual(getValue(transaction), firstValue))
    ? firstValue
    : undefined;
}

function areTagListsEqual(left: string[], right: string[]): boolean {
  if (left.length !== right.length) {
    return false;
  }

  return left.every((tag, index) => tag === right[index]);
}

function createManualBudgetTransaction({
  categories,
  filters,
  trackedAccounts,
}: {
  categories: CategoryDefinition[];
  filters: OverviewFilters;
  trackedAccounts: string[];
}): BudgetTransaction {
  const selectedSubcategory = findSelectedManualSubcategory(categories, filters.subcategoryKeys);
  const selectedCategory = getDefaultManualCategory(categories, filters.categoryIds);
  const category =
    selectedCategory && (!selectedSubcategory || selectedSubcategory.category.id === selectedCategory.id)
      ? selectedCategory
      : (selectedSubcategory?.category ??
        selectedCategory ??
        categories.find((candidate) => !candidate.archived) ??
        categories[0]);
  const subcategoryId =
    getDefaultManualSubcategoryId(category, filters.subcategoryKeys) ??
    (selectedSubcategory?.category.id === category?.id ? selectedSubcategory.subcategory.id : undefined);
  const date = getDefaultManualTransactionDate(filters);
  const accountId =
    getFirstSelectedManualFilterValue(filters.accountIds, trackedAccounts) ??
    trackedAccounts[0] ??
    "Compte manuel";

  return {
    id: createManualTransactionId(),
    accountId,
    amountCents: 0,
    beneficiary: undefined,
    categoryId: category?.id ?? "",
    date,
    description: "Nouvelle transaction",
    source: "Saisie manuelle",
    sourcePeriodKey: date.slice(0, 7),
    sourcePeriodLabel: formatMonthLabel(date),
    sourceRowCount: 1,
    subcategoryId,
    tags: getDefaultManualTags(filters.tags),
  };
}

function createManualTransactionId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `manual-${crypto.randomUUID()}`;
  }

  return `manual-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function getDefaultManualCategory(
  categories: CategoryDefinition[],
  selectedCategoryIds: string[],
): CategoryDefinition | undefined {
  const categoryIds = categories.map((category) => category.id);
  const selectedCategoryId = getFirstSelectedManualFilterValue(selectedCategoryIds, categoryIds);
  return categories.find((category) => category.id === selectedCategoryId);
}

function findSelectedManualSubcategory(
  categories: CategoryDefinition[],
  selectedSubcategoryKeys: string[],
): { category: CategoryDefinition; subcategory: SubcategoryDefinition } | undefined {
  if (isNoFilterSelection(selectedSubcategoryKeys) || selectedSubcategoryKeys.length === 0) {
    return undefined;
  }

  for (const key of selectedSubcategoryKeys) {
    const [categoryId, subcategoryId] = key.split("::");
    const category = categories.find((candidate) => candidate.id === categoryId);
    const subcategory = category?.subcategories.find((candidate) => candidate.id === subcategoryId);
    if (category && subcategory) {
      return { category, subcategory };
    }
  }

  return undefined;
}

function getDefaultManualSubcategoryId(
  category: CategoryDefinition | undefined,
  selectedSubcategoryKeys: string[],
): string | undefined {
  if (!category || isNoFilterSelection(selectedSubcategoryKeys) || selectedSubcategoryKeys.length === 0) {
    return undefined;
  }

  const selectedKey = selectedSubcategoryKeys.find((key) => key.startsWith(`${category.id}::`));
  const subcategoryId = selectedKey?.split("::")[1];
  return category.subcategories.some((subcategory) => subcategory.id === subcategoryId)
    ? subcategoryId
    : undefined;
}

function getDefaultManualTags(selectedTags: string[]): string[] {
  return isNoFilterSelection(selectedTags) ? [] : selectedTags;
}

function getDefaultManualTransactionDate(
  filters: OverviewFilters,
  referenceDate = new Date(),
): string {
  const today = formatDateInputValue(referenceDate);
  const selectedMonth = getFirstManualFilterValue(filters.monthKeys);

  if (selectedMonth && /^\d{4}-\d{2}$/.test(selectedMonth)) {
    return today.startsWith(selectedMonth) ? today : `${selectedMonth}-01`;
  }

  const selectedYear = getFirstManualFilterValue(filters.yearKeys);
  if (selectedYear && /^\d{4}$/.test(selectedYear)) {
    return today.startsWith(`${selectedYear}-`) ? today : `${selectedYear}-01-01`;
  }

  return today;
}

function formatDateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getFirstSelectedManualFilterValue(
  selectedValues: string[],
  allowedValues: string[],
): string | undefined {
  if (isNoFilterSelection(selectedValues) || selectedValues.length === 0) {
    return undefined;
  }

  const allowedValueSet = new Set(allowedValues);
  return selectedValues.find((value) => allowedValueSet.has(value));
}

function getFirstManualFilterValue(selectedValues: string[]): string | undefined {
  return isNoFilterSelection(selectedValues) || selectedValues.length === 0
    ? undefined
    : selectedValues[0];
}

function ensureManualTransactionVisibleInOverviewFilters(
  filters: OverviewFilters,
  transaction: BudgetTransaction,
): OverviewFilters {
  const subcategoryKey = transaction.subcategoryId
    ? getSubcategoryKey(transaction.categoryId, transaction.subcategoryId)
    : undefined;

  return {
    yearKeys: ensureOverviewFilterIncludesValue(filters.yearKeys, getBudgetYearKey(transaction)),
    monthKeys: ensureOverviewFilterIncludesValue(filters.monthKeys, getBudgetMonthKey(transaction)),
    accountIds: ensureOverviewFilterIncludesValue(filters.accountIds, transaction.accountId),
    categoryIds: ensureOverviewFilterIncludesValue(filters.categoryIds, transaction.categoryId),
    subcategoryKeys: subcategoryKey
      ? ensureOverviewFilterIncludesValue(filters.subcategoryKeys, subcategoryKey)
      : clearNoFilterSelection(filters.subcategoryKeys),
    tags:
      transaction.tags.length > 0
        ? transaction.tags.reduce(ensureOverviewFilterIncludesValue, filters.tags)
        : clearNoFilterSelection(filters.tags),
  };
}

function ensureOverviewFilterIncludesValue(selectedValues: string[], value: string): string[] {
  if (!value) {
    return clearNoFilterSelection(selectedValues);
  }
  if (isNoFilterSelection(selectedValues)) {
    return [value];
  }
  if (selectedValues.length === 0 || selectedValues.includes(value)) {
    return selectedValues;
  }
  return [...selectedValues, value];
}

function clearNoFilterSelection(selectedValues: string[]): string[] {
  return isNoFilterSelection(selectedValues) ? [] : selectedValues;
}

function parseTagsInput(value: string): string[] {
  const seenTags = new Set<string>();
  return value
    .split(",")
    .map((tag) => tag.trim())
    .filter((tag) => {
      if (!tag || seenTags.has(tag.toLocaleLowerCase("fr-BE"))) {
        return false;
      }
      seenTags.add(tag.toLocaleLowerCase("fr-BE"));
      return true;
    });
}

function getTagSuggestions(tagsValue: string, tagCatalog: string[]): string[] {
  const tagFragment = getCurrentTagFragment(tagsValue);
  const normalizedFragment = normalizeSearch(tagFragment);
  const committedTags = getCommittedTagsBeforeCurrentFragment(tagsValue);
  const committedTagKeys = new Set(committedTags.map((tag) => normalizeSearch(tag)));

  return tagCatalog
    .filter((tag) => {
      const normalizedTag = normalizeSearch(tag);
      return (
        !committedTagKeys.has(normalizedTag) &&
        (!normalizedFragment || normalizedTag.includes(normalizedFragment))
      );
    })
    .slice(0, 8);
}

function getBatchEditFieldLabels(fields: BatchEditField[]): string[] {
  const selectedFields = new Set(fields);
  return batchEditFieldOrder
    .filter((field) => selectedFields.has(field))
    .map(getBatchEditFieldLabel);
}

function getBatchEditFieldLabel(field: BatchEditField): string {
  switch (field) {
    case "accountId":
      return "compte";
    case "amountCents":
      return "montant";
    case "beneficiary":
      return "bénéficiaire";
    case "categoryId":
      return "catégorie";
    case "date":
      return "date";
    case "description":
      return "description";
    case "subcategoryId":
      return "sous-catégorie";
    case "tagsAdd":
      return "tags ajoutés";
    case "tagsReplace":
      return "tags remplacés";
  }
}

function appendTagToTagsInput(tagsValue: string, tag: string): string {
  const hasOpenFragment = !tagsValue.trimEnd().endsWith(",");
  const baseSegments = hasOpenFragment ? tagsValue.split(",").slice(0, -1) : tagsValue.split(",");
  return parseTagsInput([...baseSegments, tag].join(", ")).join(", ");
}

function getCurrentTagFragment(tagsValue: string): string {
  if (tagsValue.trimEnd().endsWith(",")) {
    return "";
  }

  const segments = tagsValue.split(",");
  return segments[segments.length - 1]?.trim() ?? "";
}

function getCommittedTagsBeforeCurrentFragment(tagsValue: string): string[] {
  const segments = tagsValue.split(",");
  const committedSegments = tagsValue.trimEnd().endsWith(",")
    ? segments
    : segments.slice(0, -1);

  return parseTagsInput(committedSegments.join(","));
}


function normalizeSearch(value: string): string {
  return removeDiacritics(value).toLowerCase().trim();
}

function mergeTagCatalog(...tagGroups: string[][]): string[] {
  const tagsByKey = new Map<string, string>();
  for (const tag of tagGroups.flat()) {
    const normalized = tag.replace(/\s+/g, " ").trim();
    if (normalized) {
      tagsByKey.set(normalizeSearch(normalized), normalized);
    }
  }
  return [...tagsByKey.values()].sort((left, right) => left.localeCompare(right, "fr-BE"));
}

function findCategoryByClassificationLabel(
  categoryLabel: string,
  categories: CategoryDefinition[],
): CategoryDefinition | undefined {
  const normalizedLabel = normalizeSearch(categoryLabel);
  return categories.find(
    (category) =>
      normalizeSearch(category.name) === normalizedLabel ||
      normalizeSearch(category.id) === normalizedLabel,
  );
}

function pruneCustomFieldValues(
  values: Record<string, string> | undefined,
  fields: CategoryCustomFieldDefinition[],
): Record<string, string> | undefined {
  if (!values) {
    return undefined;
  }
  const allowedFieldIds = new Set(fields.map((field) => field.id));
  const prunedValues = Object.fromEntries(
    Object.entries(values).filter(([fieldId]) => allowedFieldIds.has(fieldId)),
  );
  return Object.keys(prunedValues).length > 0 ? prunedValues : undefined;
}
