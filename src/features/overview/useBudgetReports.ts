import { useMemo } from "react";
import type {
  BudgetTransaction,
  CategoryDefinition,
  MonitoringOptions,
  ReminderFrequency,
} from "../../domain/budgetModel";
import {
  buildTrackedAccountBalances,
  summarizeTransactions,
} from "../../domain/accountBalances";
import {
  buildCategoryBalanceAlerts,
  buildExpenseReport,
} from "../../domain/financeReports";
import {
  enrichTransactions,
  getAvailableMonths,
  type TransactionSort,
} from "../../domain/transactionFilters";
import { buildCustomCategorySummaries } from "../graphs/customFieldGraphModel";
import { buildBudgetGraphReport } from "../graphs/graphReport";
import { getAvailableTags, mergeTagCatalog } from "../settings/settingsModel";
import { buildMonthlyMonitoringSummary } from "./monthlyMonitoring";
import {
  buildOverviewOptionScope,
  filterAndSortOverviewLedgerTransactions,
  filterInitialBalancesBySelectedAccounts,
  filterOverviewLedgerScope,
  filterOverviewTransactions,
  filterTransactionsBySelectedAccounts,
  hasNarrowFilterSelection,
  isNoFilterSelection,
  type OverviewFilters,
} from "./overviewFilters";

interface BudgetReportOptions {
  budgetTransactions: BudgetTransaction[];
  categories: CategoryDefinition[];
  initialAccountBalances: Record<string, number>;
  trackedAccounts: string[];
  manualTags: string[];
  overviewFilters: OverviewFilters;
  overviewOnlyExpenses: boolean;
  overviewTransactionSearch: string;
  overviewTransactionSort: TransactionSort;
  excludeTransfers: boolean;
  monitoringOptions: MonitoringOptions;
  tagReminderFrequencies: Record<string, ReminderFrequency>;
}

/**
 * Analyses follow the overview filters and transfer preference. The ledger also
 * applies its own search, expense toggle and sort; those never alter analyses.
 * Account balances retain full history, including transfers and initial balances.
 */
export function useBudgetReports({
  budgetTransactions,
  categories,
  initialAccountBalances,
  trackedAccounts,
  manualTags,
  overviewFilters,
  overviewOnlyExpenses,
  overviewTransactionSearch,
  overviewTransactionSort,
  excludeTransfers,
  monitoringOptions,
  tagReminderFrequencies,
}: BudgetReportOptions) {
  const enrichedTransactions = useMemo(
    () => enrichTransactions(budgetTransactions, categories),
    [budgetTransactions, categories],
  );
  const availableMonths = useMemo(
    () => getAvailableMonths(budgetTransactions),
    [budgetTransactions],
  );
  const transactionTagCatalog = useMemo(
    () => getAvailableTags(budgetTransactions),
    [budgetTransactions],
  );
  const tagCatalog = useMemo(
    () => mergeTagCatalog(transactionTagCatalog, manualTags),
    [manualTags, transactionTagCatalog],
  );
  const overviewOptionScope = useMemo(
    () =>
      buildOverviewOptionScope(budgetTransactions, categories, overviewFilters),
    [budgetTransactions, categories, overviewFilters],
  );
  const overviewTransactions = useMemo(
    () => filterOverviewTransactions(budgetTransactions, overviewFilters),
    [budgetTransactions, overviewFilters],
  );
  const graphAnalysisTransactions = useMemo(
    () =>
      excludeTransfers
        ? overviewTransactions.filter(
            (transaction) => transaction.categoryId !== "transfert",
          )
        : overviewTransactions,
    [excludeTransfers, overviewTransactions],
  );
  const graphSelectedAccountIds = useMemo(() => {
    if (isNoFilterSelection(overviewFilters.accountIds)) {
      return overviewFilters.accountIds;
    }
    return hasNarrowFilterSelection(overviewFilters.accountIds)
      ? overviewFilters.accountIds
      : overviewOptionScope.accountIds;
  }, [overviewFilters.accountIds, overviewOptionScope.accountIds]);
  const graphAccountTransactions = useMemo(
    () =>
      filterTransactionsBySelectedAccounts(
        budgetTransactions,
        graphSelectedAccountIds,
      ),
    [budgetTransactions, graphSelectedAccountIds],
  );
  const graphInitialAccountBalances = useMemo(
    () =>
      filterInitialBalancesBySelectedAccounts(
        initialAccountBalances,
        graphSelectedAccountIds,
      ),
    [graphSelectedAccountIds, initialAccountBalances],
  );
  const graphReport = useMemo(
    () =>
      buildBudgetGraphReport(
        graphAccountTransactions,
        graphAnalysisTransactions,
        graphInitialAccountBalances,
        categories,
        overviewFilters,
      ),
    [
      categories,
      graphAccountTransactions,
      graphAnalysisTransactions,
      graphInitialAccountBalances,
      overviewFilters,
    ],
  );
  const graphCustomCategorySummaries = useMemo(
    () =>
      buildCustomCategorySummaries(
        graphAnalysisTransactions,
        categories,
        hasNarrowFilterSelection(overviewFilters.categoryIds)
          ? overviewFilters.categoryIds
          : [],
        graphReport.monthKeys,
      ),
    [
      categories,
      graphAnalysisTransactions,
      graphReport.monthKeys,
      overviewFilters.categoryIds,
    ],
  );
  const graphCategoryReport = useMemo(
    () =>
      buildExpenseReport(overviewTransactions, categories, {
        excludeTransferCategoryIds: excludeTransfers ? ["transfert"] : [],
      }),
    [categories, excludeTransfers, overviewTransactions],
  );
  const monitoringTransactions = useMemo(
    () =>
      filterOverviewTransactions(budgetTransactions, {
        ...overviewFilters,
        monthKeys: [],
        yearKeys: [],
      }),
    [budgetTransactions, overviewFilters],
  );
  const overviewLedgerScopeTransactions = useMemo(
    () =>
      filterOverviewLedgerScope(enrichedTransactions, overviewFilters, {
        excludeCategoryIds: [],
        onlyExpenses: overviewOnlyExpenses,
      }),
    [enrichedTransactions, overviewFilters, overviewOnlyExpenses],
  );
  const overviewLedgerTransactions = useMemo(
    () =>
      filterAndSortOverviewLedgerTransactions(
        overviewLedgerScopeTransactions,
        overviewTransactionSearch,
        overviewTransactionSort,
      ),
    [
      overviewLedgerScopeTransactions,
      overviewTransactionSearch,
      overviewTransactionSort,
    ],
  );
  const report = graphCategoryReport;
  const overviewTransactionTotals = useMemo(
    () => summarizeTransactions(overviewLedgerTransactions),
    [overviewLedgerTransactions],
  );
  const accountBalances = useMemo(
    () =>
      buildTrackedAccountBalances(
        budgetTransactions,
        initialAccountBalances,
        trackedAccounts,
      ),
    [budgetTransactions, initialAccountBalances, trackedAccounts],
  );
  const accountSettingsRows = accountBalances;
  const categoryBalanceAlerts = useMemo(
    () =>
      buildCategoryBalanceAlerts(
        budgetTransactions,
        categories,
        monitoringOptions.balanceAlertToleranceCents,
      ),
    [
      budgetTransactions,
      categories,
      monitoringOptions.balanceAlertToleranceCents,
    ],
  );
  const overviewCategoryBalanceAlerts = useMemo(
    () =>
      buildCategoryBalanceAlerts(
        overviewTransactions,
        categories,
        monitoringOptions.balanceAlertToleranceCents,
      ),
    [
      categories,
      monitoringOptions.balanceAlertToleranceCents,
      overviewTransactions,
    ],
  );
  const managementSummary = useMemo(
    () =>
      buildMonthlyMonitoringSummary(monitoringTransactions, categories, {
        allTransactions: budgetTransactions,
        availableMonthKeys: availableMonths,
        excludeCategoryIds: excludeTransfers ? ["transfert"] : [],
        initialAccountBalances,
        monitoringOptions,
        selectedAccountIds: hasNarrowFilterSelection(overviewFilters.accountIds)
          ? overviewFilters.accountIds
          : trackedAccounts,
        selectedMonthKeys: hasNarrowFilterSelection(overviewFilters.monthKeys)
          ? overviewFilters.monthKeys
          : [],
        tagReminderFrequencies,
      }),
    [
      availableMonths,
      budgetTransactions,
      categories,
      excludeTransfers,
      initialAccountBalances,
      monitoringOptions,
      overviewFilters.accountIds,
      overviewFilters.monthKeys,
      monitoringTransactions,
      tagReminderFrequencies,
      trackedAccounts,
    ],
  );

  return {
    tagCatalog,
    overviewOptionScope,
    graphReport,
    graphCustomCategorySummaries,
    graphCategoryReport,
    overviewLedgerTransactions,
    report,
    overviewTransactionTotals,
    accountBalances,
    accountSettingsRows,
    categoryBalanceAlerts,
    overviewCategoryBalanceAlerts,
    managementSummary,
  };
}
