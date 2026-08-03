import {
  Database,
  Layers3,
  LineChart,
  ListChecks,
  PieChart,
  WalletCards
} from "lucide-react";
import type {
  ReactNode
} from "react";
import { useEffect, useMemo, useState } from "react";
import {
  createCategoryId,
  sanitizeBudgetTransaction,
  type AccountBalanceCheck,
  type BudgetTransaction,
  type CategoryCustomFieldDefinition,
  type CategoryCustomFieldType,
  type CategoryDefinition,
  type MonitoringOptions,
  type ReminderFrequency,
  type SubcategoryDefinition,
} from "./domain/budgetModel";
import {
  budgetExportMimeTypes,
  createBudgetExportFileStem,
  createPrivateDataCsv,
  createPrivateDataWorkbookXlsx,
} from "./domain/exportFiles";
import { buildCategoryBalanceAlerts, buildExpenseReport } from "./domain/financeReports";
import {
  analyzeCsvImport,
  inspectCsvImport,
  type CsvColumnMapping
} from "./domain/transactionCsvImport";
import {
  defaultTransactionSort,
  enrichTransactions,
  getAvailableMonths,
  type EnrichedBudgetTransaction,
  type TransactionSort
} from "./domain/transactionFilters";
import {
  analyzeXlsxImport,
  findDuplicateMatches,
  materializeSpreadsheetImport,
  reassignImportedAccountId,
  resolveImportedAccountIds,
  type ParsedImportTransaction,
  type SpreadsheetImportAnalysis,
} from "./domain/transactionImport";
import { analyzePdfImport } from "./domain/transactionPdfImport";
import {
  confirmReviewDraft,
  createReviewDraft,
  findClassificationCandidates,
  findClassificationSuggestion,
  recordConfirmedClassification,
  type ClassificationLearningResult,
  type ClassificationMemoryEntry,
  type ImportedTransactionDraft,
  type TransactionClassification
} from "./domain/transactionSimilarity";
import {
  buildCustomCategorySummaries
} from "./features/graphs/customFieldGraphModel";
import {
  buildBudgetGraphReport
} from "./features/graphs/graphReport";
import { GraphsView } from "./features/graphs/GraphsView";
import type {
  ConfirmationLearningUndo,
  ConfirmationTransactionUndo,
  ImportReviewKind,
  ImportReviewState,
  ImportedDocument,
  LearningNotice,
  ReviewRow,
  RowStatus
} from "./features/imports/importReviewTypes";
import {
  buildConfirmedImportTransaction,
  buildImportReviewRows,
  classificationFromBudgetTransaction,
  cloneBudgetTransaction,
  cloneClassificationMemoryEntry,
  convertImportReviewRowToNewTransaction,
  copyBytesToArrayBuffer,
  createInitialImportState,
  downloadBlob,
  findBestImportedAccountId,
  findNextImportReviewRowId,
  ignoreImportReviewRow,
  isUnclassifiedCategory,
  makeLearningNotice,
  mergeBalanceChecks,
  rollbackConfirmationLearning,
  rollbackConfirmedImportTransaction,
} from "./features/imports/importReviewModel";
import { ImportReviewView } from "./features/imports/ImportReviewView";
import {
  FILTER_NONE_VALUE,
  areOverviewFiltersEqual,
  buildOverviewOptionScope,
  createAccountFocusOverviewFilters,
  createDefaultOverviewFilters,
  filterAndSortOverviewLedgerTransactions,
  filterInitialBalancesBySelectedAccounts,
  filterOverviewLedgerScope,
  filterOverviewTransactions,
  filterTransactionsBySelectedAccounts,
  getAvailableOverviewAccounts,
  getSubcategoryKey,
  hasNarrowFilterSelection,
  isNoFilterSelection,
  normalizeOverviewFilters,
  uniqueStringValues,
  type OverviewFilters
} from "./features/overview/overviewFilters";
import { buildMonthlyMonitoringSummary } from "./features/overview/monthlyMonitoring";
import {
  AccountBalanceStrip,
  OverviewFilterPanel,
  OverviewView,
} from "./features/overview/OverviewView";
import { CategoriesView } from "./features/settings/SettingsViews";
import {
  areCategoryDefinitionsEqual,
  areTagsEqual,
  buildTagSettingsRows,
  cloneCategoryDefinition,
  deleteImportStateTag,
  getAvailableTags,
  getTagValidationError,
  inferFileKind,
  mergeTagCatalog,
  normalizeCategoryForSave,
  normalizeTagName,
  normalizeUiSearch,
  pruneCustomFieldValues,
  removeTagFromSelectedValues,
  renameImportStateTag,
  replaceTagInList,
  replaceTagInSelectedValues,
  uniqueId,
  updateCategoryFilterAfterDelete,
} from "./features/settings/settingsModel";
import { demoCategories, demoTransactions } from "./modules/demo/demoData";
import {
  createUserDataBundle,
  getUserDataFilePath,
  getUserDataStorageError,
  loadAccountBalanceChecks,
  loadAccountNumbers,
  loadBudgetTransactions,
  loadCategoryCatalog,
  loadClassificationMemory,
  loadInitialAccountBalances,
  loadMonitoringOptions,
  loadTagCatalog,
  loadTagReminderFrequencies,
  loadTrackedAccounts,
  parseUserDataBundle,
  resetCategoryCatalog,
  resetClassificationMemory,
  restoreUserDataBundle,
  saveUserDataBundle,
} from "./modules/userData/userDataStore";
import {
  formatCount,
  formatNumber
} from "./shared/formatters";
import {
  buildTrackedAccountBalances,
  deriveInitialAccountBalances,
  summarizeTransactions,
} from "./domain/accountBalances";

type MainView = "overview" | "graphs" | "categories" | "imports";
type SettingsTab = "categories" | "accounts" | "alerts" | "tags";

type AccountDeleteMode = "transfer" | "delete";
type CategoryDeleteMode = "transfer" | "clear";

interface CustomFieldDraft {
  label: string;
  type: CategoryCustomFieldType;
  unit: string;
  required: boolean;
}

const customFieldTypeOptions: Array<{ label: string; value: CategoryCustomFieldType }> = [
  { label: "Nombre", value: "number" },
  { label: "Texte", value: "text" },
  { label: "Date", value: "date" },
];

const defaultCustomFieldDraft: CustomFieldDraft = {
  label: "",
  type: "number",
  unit: "",
  required: false,
};

export function App() {
  const [activeView, setActiveView] = useState<MainView>("overview");
  const [excludeTransfers, setExcludeTransfers] = useState(true);
  const [overviewFilters, setOverviewFilters] =
    useState<OverviewFilters>(() => createDefaultOverviewFilters());
  const [overviewTransactionSearch, setOverviewTransactionSearch] = useState("");
  const [overviewOnlyExpenses, setOverviewOnlyExpenses] = useState(false);
  const [overviewTransactionSort, setOverviewTransactionSort] =
    useState<TransactionSort>(defaultTransactionSort);
  const [ledgerScrollRequest, setLedgerScrollRequest] = useState(0);
  const [lockedGraphDate, setLockedGraphDate] = useState<string | undefined>();
  const [budgetTransactions, setBudgetTransactions] = useState<BudgetTransaction[]>(() =>
    loadBudgetTransactions(demoTransactions),
  );
  const [accountBalanceChecks, setAccountBalanceChecks] = useState<AccountBalanceCheck[]>(() =>
    loadAccountBalanceChecks(),
  );
  const [accountNumbers, setAccountNumbers] = useState<Record<string, string>>(
    loadAccountNumbers,
  );
  const [initialAccountBalances, setInitialAccountBalances] = useState<Record<string, number>>(() =>
    loadInitialAccountBalances(deriveInitialAccountBalances(accountBalanceChecks)),
  );
  const [trackedAccounts, setTrackedAccounts] = useState<string[]>(() =>
    loadTrackedAccounts(getAvailableOverviewAccounts(demoTransactions)),
  );
  const [categories, setCategories] = useState<CategoryDefinition[]>(() =>
    loadCategoryCatalog(demoCategories),
  );
  const [importState, setImportState] = useState<ImportReviewState>(createInitialImportState);
  const [selectedImportId, setSelectedImportId] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState(demoCategories[0]?.id ?? "");
  const [categorySearch, setCategorySearch] = useState("");
  const [newAccountName, setNewAccountName] = useState("");
  const [newCategoryName, setNewCategoryName] = useState("");
  const [subcategoryDrafts, setSubcategoryDrafts] = useState<Record<string, string>>({});
  const [customFieldDrafts, setCustomFieldDrafts] = useState<Record<string, CustomFieldDraft>>({});
  const [manualTags, setManualTags] = useState<string[]>(() => loadTagCatalog());
  const [monitoringOptions, setMonitoringOptions] = useState<MonitoringOptions>(
    loadMonitoringOptions,
  );
  const [tagReminderFrequencies, setTagReminderFrequencies] = useState<
    Record<string, ReminderFrequency>
  >(loadTagReminderFrequencies);
  const [dataTransferMessage, setDataTransferMessage] = useState(() =>
    getUserDataStorageError(),
  );
  const userDataFilePath = getUserDataFilePath();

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
    () => buildOverviewOptionScope(budgetTransactions, categories, overviewFilters),
    [budgetTransactions, categories, overviewFilters],
  );
  const overviewTransactions = useMemo(
    () => filterOverviewTransactions(budgetTransactions, overviewFilters),
    [budgetTransactions, overviewFilters],
  );
  const graphAnalysisTransactions = useMemo(
    () =>
      excludeTransfers
        ? overviewTransactions.filter((transaction) => transaction.categoryId !== "transfert")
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
    () => filterTransactionsBySelectedAccounts(budgetTransactions, graphSelectedAccountIds),
    [budgetTransactions, graphSelectedAccountIds],
  );
  const graphInitialAccountBalances = useMemo(
    () => filterInitialBalancesBySelectedAccounts(initialAccountBalances, graphSelectedAccountIds),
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
    [categories, graphAccountTransactions, graphAnalysisTransactions, graphInitialAccountBalances, overviewFilters],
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
    [overviewLedgerScopeTransactions, overviewTransactionSearch, overviewTransactionSort],
  );
  const report = useMemo(
    () =>
      buildExpenseReport(overviewTransactions, categories, {
        excludeTransferCategoryIds: excludeTransfers ? ["transfert"] : [],
      }),
    [categories, excludeTransfers, overviewTransactions],
  );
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
  const accountSettingsRows = useMemo(
    () => buildTrackedAccountBalances(budgetTransactions, initialAccountBalances, trackedAccounts),
    [budgetTransactions, initialAccountBalances, trackedAccounts],
  );
  const categoryBalanceAlerts = useMemo(
    () =>
      buildCategoryBalanceAlerts(
        budgetTransactions,
        categories,
        monitoringOptions.balanceAlertToleranceCents,
      ),
    [budgetTransactions, categories, monitoringOptions.balanceAlertToleranceCents],
  );
  const overviewCategoryBalanceAlerts = useMemo(
    () =>
      buildCategoryBalanceAlerts(
        overviewTransactions,
        categories,
        monitoringOptions.balanceAlertToleranceCents,
      ),
    [categories, monitoringOptions.balanceAlertToleranceCents, overviewTransactions],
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

  useEffect(() => {
    saveUserDataBundle(
      createUserDataBundle({
        accountBalanceChecks,
        accountNumbers,
        categories,
        classificationMemory: importState.memoryEntries,
        initialAccountBalances,
        monitoringOptions,
        tags: manualTags,
        tagReminderFrequencies,
        trackedAccounts,
        transactions: budgetTransactions,
      }),
    );
    const storageError = getUserDataStorageError();
    if (storageError) {
      setDataTransferMessage(storageError);
    }
  }, [
    accountBalanceChecks,
    accountNumbers,
    budgetTransactions,
    categories,
    importState.memoryEntries,
    initialAccountBalances,
    manualTags,
    monitoringOptions,
    tagReminderFrequencies,
    trackedAccounts,
  ]);

  useEffect(() => {
    setOverviewFilters((currentFilters) => {
      const normalizedFilters = normalizeOverviewFilters(currentFilters, overviewOptionScope.allValues);
      return areOverviewFiltersEqual(currentFilters, normalizedFilters)
        ? currentFilters
        : normalizedFilters;
    });
  }, [overviewOptionScope]);

  useEffect(() => {
    if (ledgerScrollRequest === 0 || activeView !== "overview") {
      return undefined;
    }

    const timeoutId = window.setTimeout(() => {
      document
        .querySelector<HTMLElement>(".overview-ledger-section")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, [activeView, ledgerScrollRequest]);

  const selectedImportRow =
    importState.rows.find((row) => row.id === selectedImportId) ?? importState.rows[0];
  const pendingImportCount = importState.rows.filter(
    (row) => row.rowStatus === "pending_user_confirmation",
  ).length;
  const confirmedImportCount = importState.rows.filter(
    (row) => row.rowStatus === "confirmed_by_user",
  ).length;
  const analyzedDuplicateCount = importState.analysis
    ? importState.rows.filter((row) => row.importReviewKind !== "new_transaction").length
    : 0;

  function updateBudgetTransaction(nextTransaction: BudgetTransaction) {
    setBudgetTransactions((currentTransactions) =>
      currentTransactions.map((transaction) =>
        transaction.id === nextTransaction.id
          ? sanitizeBudgetTransaction(nextTransaction)
          : transaction,
      ),
    );
  }

  function updateBudgetTransactions(nextTransactions: BudgetTransaction[]) {
    const nextTransactionById = new Map(
      nextTransactions.map((transaction) => [
        transaction.id,
        sanitizeBudgetTransaction(transaction),
      ]),
    );

    setBudgetTransactions((currentTransactions) =>
      currentTransactions.map(
        (transaction) => nextTransactionById.get(transaction.id) ?? transaction,
      ),
    );
  }

  function addBudgetTransaction(nextTransaction: BudgetTransaction) {
    setBudgetTransactions((currentTransactions) => [
      sanitizeBudgetTransaction(nextTransaction),
      ...currentTransactions,
    ]);
  }

  function deleteBudgetTransaction(transactionId: string) {
    setBudgetTransactions((currentTransactions) =>
      currentTransactions.filter((transaction) => transaction.id !== transactionId),
    );
  }

  function deleteBudgetTransactions(transactionIds: string[]) {
    const transactionIdSet = new Set(transactionIds);
    setBudgetTransactions((currentTransactions) =>
      currentTransactions.filter((transaction) => !transactionIdSet.has(transaction.id)),
    );
  }

  function openAccountTransactions(accountId: string) {
    setActiveView("overview");
    setOverviewFilters(createAccountFocusOverviewFilters(accountId, budgetTransactions));
    setOverviewTransactionSearch("");
    setOverviewOnlyExpenses(false);
    setOverviewTransactionSort(defaultTransactionSort);
    setLedgerScrollRequest((currentRequest) => currentRequest + 1);
  }

  function addTagToCatalog(tagName: string) {
    setManualTags((currentTags) => mergeTagCatalog(currentTags, [tagName]));
  }

  function updateTagReminderFrequency(
    tagName: string,
    frequency: ReminderFrequency,
  ) {
    setTagReminderFrequencies((currentFrequencies) => {
      const nextFrequencies = Object.fromEntries(
        Object.entries(currentFrequencies).filter(
          ([currentTag]) => !areTagsEqual(currentTag, tagName),
        ),
      );
      return {
        ...nextFrequencies,
        [tagName]: frequency,
      };
    });
  }

  function renameTagEverywhere(tagName: string, nextTagName: string) {
    const normalizedNextTagName = normalizeTagName(nextTagName);
    if (!normalizedNextTagName) {
      return;
    }

    setManualTags((currentTags) =>
      mergeTagCatalog(currentTags.map((tag) => (areTagsEqual(tag, tagName) ? normalizedNextTagName : tag))),
    );
    setBudgetTransactions((currentTransactions) =>
      currentTransactions.map((transaction) =>
        transaction.tags.some((tag) => areTagsEqual(tag, tagName))
          ? {
              ...transaction,
              tags: replaceTagInList(transaction.tags, tagName, normalizedNextTagName),
            }
          : transaction,
      ),
    );
    setOverviewFilters((currentFilters) => ({
      ...currentFilters,
      tags: replaceTagInSelectedValues(currentFilters.tags, tagName, normalizedNextTagName),
    }));
    setImportState((currentState) => renameImportStateTag(currentState, tagName, normalizedNextTagName));
    setTagReminderFrequencies((currentFrequencies) => {
      const matchingEntry = Object.entries(currentFrequencies).find(([currentTag]) =>
        areTagsEqual(currentTag, tagName),
      );
      const nextFrequencies = Object.fromEntries(
        Object.entries(currentFrequencies).filter(
          ([currentTag]) => !areTagsEqual(currentTag, tagName),
        ),
      );
      return matchingEntry
        ? { ...nextFrequencies, [normalizedNextTagName]: matchingEntry[1] }
        : nextFrequencies;
    });
    setMonitoringOptions((currentOptions) => ({
      ...currentOptions,
      ignoredIrregularTags: currentOptions.ignoredIrregularTags.map((tag) =>
        areTagsEqual(tag, tagName) ? normalizedNextTagName : tag,
      ),
    }));
  }

  function deleteTagEverywhere(tagName: string) {
    setManualTags((currentTags) => currentTags.filter((tag) => !areTagsEqual(tag, tagName)));
    setBudgetTransactions((currentTransactions) =>
      currentTransactions.map((transaction) =>
        transaction.tags.some((tag) => areTagsEqual(tag, tagName))
          ? {
              ...transaction,
              tags: transaction.tags.filter((tag) => !areTagsEqual(tag, tagName)),
            }
          : transaction,
      ),
    );
    setOverviewFilters((currentFilters) => ({
      ...currentFilters,
      tags: removeTagFromSelectedValues(currentFilters.tags, tagName),
    }));
    setImportState((currentState) => deleteImportStateTag(currentState, tagName));
    setTagReminderFrequencies((currentFrequencies) =>
      Object.fromEntries(
        Object.entries(currentFrequencies).filter(
          ([currentTag]) => !areTagsEqual(currentTag, tagName),
        ),
      ),
    );
    setMonitoringOptions((currentOptions) => ({
      ...currentOptions,
      ignoredIrregularTags: currentOptions.ignoredIrregularTags.filter(
        (tag) => !areTagsEqual(tag, tagName),
      ),
    }));
  }

  function addTrackedAccount() {
    const trimmedName = newAccountName.trim();
    if (!trimmedName || trackedAccounts.includes(trimmedName)) {
      return;
    }

    setTrackedAccounts((currentAccounts) =>
      [...currentAccounts, trimmedName].sort((left, right) =>
        left.localeCompare(right, "fr-BE"),
      ),
    );
    setInitialAccountBalances((currentBalances) => ({
      ...currentBalances,
      [trimmedName]: 0,
    }));
    setNewAccountName("");
  }

  function renameTrackedAccount(accountId: string, nextAccountId: string) {
    const trimmedName = nextAccountId.trim();
    if (!trimmedName || trimmedName === accountId || trackedAccounts.includes(trimmedName)) {
      return;
    }

    setTrackedAccounts((currentAccounts) =>
      currentAccounts
        .map((currentAccountId) => (currentAccountId === accountId ? trimmedName : currentAccountId))
        .sort((left, right) => left.localeCompare(right, "fr-BE")),
    );
    setBudgetTransactions((currentTransactions) =>
      currentTransactions.map((transaction) =>
        transaction.accountId === accountId
          ? { ...transaction, accountId: trimmedName }
          : transaction,
      ),
    );
    setInitialAccountBalances((currentBalances) => {
      const { [accountId]: initialBalanceCents = 0, ...remainingBalances } = currentBalances;
      return { ...remainingBalances, [trimmedName]: initialBalanceCents };
    });
    setAccountNumbers((currentNumbers) => {
      const { [accountId]: accountNumber, ...remainingNumbers } = currentNumbers;
      return accountNumber
        ? { ...remainingNumbers, [trimmedName]: accountNumber }
        : remainingNumbers;
    });
    setOverviewFilters((currentFilters) => ({
      ...currentFilters,
      accountIds: uniqueStringValues(
        currentFilters.accountIds.map((currentAccountId) =>
          currentAccountId === accountId ? trimmedName : currentAccountId,
        ),
      ),
    }));
  }

  function deleteTrackedAccount(
    accountId: string,
    mode: AccountDeleteMode,
    targetAccountId?: string,
  ) {
    if (mode === "transfer" && targetAccountId) {
      setBudgetTransactions((currentTransactions) =>
        currentTransactions.map((transaction) =>
          transaction.accountId === accountId
            ? { ...transaction, accountId: targetAccountId }
            : transaction,
        ),
      );
      setOverviewFilters((currentFilters) => ({
        ...currentFilters,
        accountIds: uniqueStringValues(
          currentFilters.accountIds.map((currentAccountId) =>
            currentAccountId === accountId ? targetAccountId : currentAccountId,
          ),
        ),
      }));
      setInitialAccountBalances((currentBalances) => {
        const { [accountId]: transferredBalanceCents = 0, ...remainingBalances } = currentBalances;
        return {
          ...remainingBalances,
          [targetAccountId]: (remainingBalances[targetAccountId] ?? 0) + transferredBalanceCents,
        };
      });
    } else {
      setBudgetTransactions((currentTransactions) =>
        currentTransactions.filter((transaction) => transaction.accountId !== accountId),
      );
      setOverviewFilters((currentFilters) => ({
        ...currentFilters,
        accountIds: currentFilters.accountIds.filter(
          (currentAccountId) => currentAccountId !== accountId,
        ),
      }));
      setInitialAccountBalances((currentBalances) => {
        const { [accountId]: _deletedBalance, ...remainingBalances } = currentBalances;
        return remainingBalances;
      });
    }

    setTrackedAccounts((currentAccounts) =>
      currentAccounts.filter((currentAccountId) => currentAccountId !== accountId),
    );
    setAccountNumbers((currentNumbers) => {
      const { [accountId]: _deletedAccountNumber, ...remainingNumbers } = currentNumbers;
      return remainingNumbers;
    });
  }

  function updateAccountNumber(accountId: string, accountNumber: string) {
    const trimmedNumber = accountNumber.replace(/\s+/g, " ").trim();
    setAccountNumbers((currentNumbers) => {
      if (!trimmedNumber) {
        const { [accountId]: _deletedAccountNumber, ...remainingNumbers } = currentNumbers;
        return remainingNumbers;
      }
      return { ...currentNumbers, [accountId]: trimmedNumber };
    });
  }

  function updateInitialAccountBalance(accountId: string, balanceCents: number) {
    setInitialAccountBalances((currentBalances) => ({
      ...currentBalances,
      [accountId]: balanceCents,
    }));
  }

  function updateClassification(id: string, nextClassification: TransactionClassification) {
    setImportState((state) => ({
      ...state,
      rows: state.rows.map((row) =>
        row.id === id
          ? {
              ...row,
              classification: nextClassification,
              validationStatus: "pending_user_confirmation",
              rowStatus: "pending_user_confirmation",
            }
          : row,
      ),
    }));
  }

  function updateImportDetails(
    id: string,
    patch: Partial<Pick<ReviewRow, "description" | "beneficiary">>,
  ) {
    setImportState((state) => ({
      ...state,
      rows: state.rows.map((row) =>
        row.id === id
          ? {
              ...row,
              ...patch,
              validationStatus: "pending_user_confirmation",
              rowStatus: "pending_user_confirmation",
            }
          : row,
      ),
    }));
  }

  function reassignImportAccount(sourceAccountId: string, targetAccountId: string) {
    setImportState((state) => {
      if (
        !state.analysis ||
        state.rows.some((row) => row.rowStatus === "confirmed_by_user")
      ) {
        return state;
      }
      const analysis = reassignImportedAccountId(
        state.analysis,
        sourceAccountId,
        targetAccountId,
      );
      return {
        ...state,
        analysis,
        rows: buildImportReviewRows(
          analysis.transactions,
          state.memoryEntries,
          budgetTransactions,
          categories,
        ),
        validatedAccountIds: uniqueStringValues([
          ...state.validatedAccountIds.filter(
            (accountId) => accountId !== sourceAccountId,
          ),
          targetAccountId,
        ]),
      };
    });
  }

  function validateImportAccount(accountId: string) {
    setImportState((state) => ({
      ...state,
      validatedAccountIds: uniqueStringValues([
        ...state.validatedAccountIds,
        accountId,
      ]),
    }));
  }

  function updateImportRowAccount(rowId: string, targetAccountId: string) {
    const trimmedTargetAccountId = targetAccountId.trim();
    if (!trimmedTargetAccountId) {
      return;
    }
    setImportState((state) => {
      if (!state.analysis) {
        return state;
      }
      const currentRow = state.rows.find((row) => row.id === rowId);
      if (
        !currentRow ||
        currentRow.rowStatus === "confirmed_by_user" ||
        currentRow.accountId === trimmedTargetAccountId
      ) {
        return state;
      }
      const sourceAccountId = currentRow.accountId;
      const transactions = state.analysis.transactions.map((transaction) =>
        transaction.id === rowId
          ? { ...transaction, accountId: trimmedTargetAccountId }
          : transaction,
      );
      const sourceAccountStillUsed = transactions.some(
        (transaction) => transaction.accountId === sourceAccountId,
      );
      const analysis: SpreadsheetImportAnalysis = {
        ...state.analysis,
        accountBalanceChecks: sourceAccountStillUsed
          ? state.analysis.accountBalanceChecks
          : state.analysis.accountBalanceChecks.map((check) =>
              check.accountId === sourceAccountId
                ? { ...check, accountId: trimmedTargetAccountId }
                : check,
            ),
        initialBalanceProposals: sourceAccountStillUsed
          ? state.analysis.initialBalanceProposals
          : state.analysis.initialBalanceProposals.map((proposal) =>
              proposal.accountId === sourceAccountId
                ? { ...proposal, accountId: trimmedTargetAccountId }
                : proposal,
            ),
        transactions,
      };
      const rebuiltRow = buildImportReviewRows(
        analysis.transactions,
        state.memoryEntries,
        budgetTransactions,
        categories,
      ).find((row) => row.id === rowId);
      if (!rebuiltRow) {
        return state;
      }
      return {
        ...state,
        analysis,
        rows: state.rows.map((row) => (row.id === rowId ? rebuiltRow : row)),
        validatedAccountIds: uniqueStringValues([
          ...state.validatedAccountIds,
          trimmedTargetAccountId,
        ]),
      };
    });
  }

  function useExistingTransactionAsImportTemplate(
    importRowId: string,
    existingTransactionId: string,
  ) {
    const existing = budgetTransactions.find(
      (transaction) => transaction.id === existingTransactionId,
    );
    if (!existing) {
      return;
    }
    const classification = classificationFromBudgetTransaction(existing, categories);
    classification.customFields = undefined;
    setImportState((state) => ({
      ...state,
      rows: state.rows.map((row) =>
        row.id === importRowId
          ? {
              ...row,
              beneficiary: existing.beneficiary,
              classification,
              description: existing.description,
              existingTransactionId: undefined,
              importReviewKind: "new_transaction",
              originalClassification: undefined,
              originalDescription: undefined,
              rowStatus: "pending_user_confirmation",
              suggestion: undefined,
              validationStatus: "pending_user_confirmation",
            }
          : row,
      ),
    }));
  }

  function markImportRowAsExisting(
    importRowId: string,
    existingTransactionId: string,
  ) {
    const existing = budgetTransactions.find(
      (transaction) => transaction.id === existingTransactionId,
    );
    if (!existing) {
      return;
    }
    const classification = classificationFromBudgetTransaction(existing, categories);
    setImportState((state) => ({
      ...state,
      rows: state.rows.map((row) =>
        row.id === importRowId
          ? {
              ...row,
              beneficiary: existing.beneficiary,
              classification,
              description: existing.description,
              existingTransactionId: existing.id,
              importReviewKind: "existing_unchanged",
              originalClassification: classification,
              originalDescription: existing.description,
              rowStatus: "no_change",
              suggestion: undefined,
              validationStatus: "no_change",
            }
          : row,
      ),
    }));
  }

  function prepareExistingTransactionUpdate(
    importRowId: string,
    existingTransactionId: string,
  ) {
    const existing = budgetTransactions.find(
      (transaction) => transaction.id === existingTransactionId,
    );
    if (!existing) {
      return;
    }
    const classification = classificationFromBudgetTransaction(existing, categories);
    setImportState((state) => ({
      ...state,
      rows: state.rows.map((row) =>
        row.id === importRowId
          ? {
              ...row,
              beneficiary: existing.beneficiary,
              classification,
              description: existing.description,
              existingTransactionId: existing.id,
              importReviewKind: "existing_improvement",
              originalClassification: classification,
              originalDescription: existing.description,
              rowStatus: "pending_user_confirmation",
              suggestion: undefined,
              validationStatus: "pending_user_confirmation",
            }
          : row,
      ),
    }));
    setSelectedImportId(importRowId);
  }

  function confirmImportRow(id: string) {
    confirmImportRowWithMode(id, "existing_or_new");
  }

  function confirmImportRowAsNew(id: string) {
    confirmImportRowWithMode(id, "create_new");
  }

  function confirmImportRowWithMode(
    id: string,
    mode: "existing_or_new" | "create_new",
  ) {
    const currentIndex = importState.rows.findIndex((row) => row.id === id);
    const currentRow = importState.rows[currentIndex];
    const rowForConfirmation =
      currentRow && mode === "create_new"
        ? convertImportReviewRowToNewTransaction(currentRow)
        : currentRow;
    const persistedTransaction = rowForConfirmation
      ? buildConfirmedImportTransaction(
          rowForConfirmation,
          importState.analysis,
          budgetTransactions,
          categories,
        )
      : undefined;
    if (
      !currentRow ||
      !importState.validatedAccountIds.includes(currentRow.accountId) ||
      currentRow.rowStatus === "confirmed_by_user" ||
      !currentRow.classification.category.trim() ||
      !persistedTransaction
    ) {
      return;
    }
    const previousTransaction = budgetTransactions.find(
      (transaction) => transaction.id === persistedTransaction.id,
    );
    const transactionUndo: ConfirmationTransactionUndo = previousTransaction
      ? {
          action: "updated",
          previousTransaction: cloneBudgetTransaction(previousTransaction),
          transactionId: persistedTransaction.id,
        }
      : {
          action: "created",
          transactionId: persistedTransaction.id,
        };
    const rowsAfterCurrent = importState.rows.slice(currentIndex + 1);
    const rowsBeforeCurrent = importState.rows.slice(0, currentIndex);
    const nextPendingRow = [...rowsAfterCurrent, ...rowsBeforeCurrent].find(
      (row) => row.rowStatus === "pending_user_confirmation",
    );

    setImportState((state) => {
      const rowToConfirm = state.rows.find((row) => row.id === id);
      if (
        !rowToConfirm ||
        rowToConfirm.rowStatus === "confirmed_by_user" ||
        !rowToConfirm.classification.category.trim()
      ) {
        return state;
      }
      const confirmationRow =
        mode === "create_new"
          ? convertImportReviewRowToNewTransaction(rowToConfirm)
          : rowToConfirm;

      const confirmed = confirmReviewDraft(
        {
          ...confirmationRow,
          validationStatus: "pending_user_confirmation",
          isPersisted: false,
        },
        { confirmedByUser: true },
      );
      const learning = recordConfirmedClassification(confirmed, state.memoryEntries);
      const previousEntry = state.memoryEntries.find(
        (entry) => entry.id === learning.learnedEntry.id,
      );

      return {
        ...state,
        memoryEntries: learning.memoryEntries,
        rows: state.rows.map((row) =>
          row.id === id
            ? {
                ...confirmationRow,
                ...confirmed,
                confirmationLearningUndo: {
                  action: learning.action,
                  learnedEntryId: learning.learnedEntry.id,
                  previousEntry:
                    learning.action === "reinforced" && previousEntry
                      ? cloneClassificationMemoryEntry(previousEntry)
                      : undefined,
                },
                confirmationTransactionUndo: transactionUndo,
                rowStatus: "confirmed_by_user",
              }
            : row,
        ),
        lastLearning: makeLearningNotice(learning),
      };
    });
    setBudgetTransactions((currentTransactions) =>
      transactionUndo.action === "updated"
        ? currentTransactions.map((transaction) =>
            transaction.id === persistedTransaction.id ? persistedTransaction : transaction,
          )
        : [persistedTransaction, ...currentTransactions],
    );
    setSelectedImportId(nextPendingRow?.id ?? id);
  }

  function undoImportConfirmation(id: string) {
    const currentRow = importState.rows.find((row) => row.id === id);
    if (!currentRow || currentRow.rowStatus !== "confirmed_by_user") {
      return;
    }
    setBudgetTransactions((currentTransactions) =>
      rollbackConfirmedImportTransaction(
        currentTransactions,
        currentRow.confirmationTransactionUndo,
      ),
    );
    setImportState((state) => {
      const rowToUndo = state.rows.find((row) => row.id === id);
      if (!rowToUndo || rowToUndo.rowStatus !== "confirmed_by_user") {
        return state;
      }
      return {
        ...state,
        lastLearning: undefined,
        memoryEntries: rollbackConfirmationLearning(
          state.memoryEntries,
          rowToUndo.confirmationLearningUndo,
        ),
        rows: state.rows.map((row) =>
          row.id === id
            ? {
              ...row,
              confirmationLearningUndo: undefined,
              confirmationTransactionUndo: undefined,
              confirmedByUserAt: undefined,
                rowStatus: "pending_user_confirmation",
                validationStatus: "pending_user_confirmation",
              }
            : row,
        ),
      };
    });
    setSelectedImportId(id);
  }

  function rejectImportProposal(id: string) {
    const nextRowId = findNextImportReviewRowId(importState.rows, id);
    setImportState((state) => ({
      ...state,
      rows: state.rows.map((row) =>
        row.id === id ? ignoreImportReviewRow(row) : row,
      ),
    }));
    setSelectedImportId(nextRowId ?? id);
  }

  function skipExistingImportRow(id: string) {
    rejectImportProposal(id);
  }

  function restoreImportSuggestion(id: string) {
    setImportState((state) => ({
      ...state,
      rows: buildImportReviewRows(
        state.analysis?.transactions ?? [],
        state.memoryEntries,
        budgetTransactions,
        categories,
      ).map((rebuiltRow) => {
        const currentRow = state.rows.find((row) => row.id === rebuiltRow.id);
        return rebuiltRow.id === id ? rebuiltRow : currentRow ?? rebuiltRow;
      }),
    }));
  }

  function resetImportMemory() {
    resetClassificationMemory();
    setImportState((state) => ({
      ...createInitialImportState(),
      documents: state.documents,
      pendingCsvImports: state.pendingCsvImports,
    }));
  }

  async function addImportDocuments(files: FileList | null) {
    if (!files || files.length === 0) {
      return;
    }

    const now = new Date().toISOString();
    const selectedFiles = Array.from(files);
    const documents = selectedFiles.map<ImportedDocument>((file, index) => ({
      id: `document-${Date.now()}-${index}`,
      name: file.name,
      kind: file.type || inferFileKind(file.name),
      sizeBytes: file.size,
      addedAt: now,
      status: "analyzing",
    }));

    setImportState((state) => ({
      ...state,
      analysisError: undefined,
      documents: [...documents, ...state.documents],
    }));

    for (let index = 0; index < selectedFiles.length; index += 1) {
      const file = selectedFiles[index];
      const document = documents[index];
      try {
        const fileData = await file.arrayBuffer();
        if (/\.csv$/i.test(file.name)) {
          const data = new Uint8Array(fileData);
          const inspection = inspectCsvImport(data);
          setImportState((state) => ({
            ...state,
            analysisError: undefined,
            pendingCsvImports: [
              ...state.pendingCsvImports,
              {
                data,
                documentId: document.id,
                fallbackAccountId: findBestImportedAccountId(file.name, trackedAccounts),
                inspection,
                source: file.name,
              },
            ],
            documents: state.documents.map((item) =>
              item.id === document.id
                ? { ...item, status: "awaiting_mapping" }
                : item,
            ),
          }));
          continue;
        }
        const rawAnalysis = /\.pdf$/i.test(file.name)
          ? await analyzePdfImport(
              fileData,
              file.name,
              findBestImportedAccountId(file.name, trackedAccounts),
            )
          : /\.xlsx$/i.test(file.name)
            ? await analyzeXlsxImport(fileData, file.name)
            : undefined;
        if (!rawAnalysis) {
          throw new Error("Formats pris en charge pour l’analyse : PDF bancaire, CSV et XLSX.");
        }
        const analysis = resolveImportedAccountIds(rawAnalysis, accountNumbers);
        if (analysis.transactions.length === 0) {
          throw new Error("Aucune transaction exploitable n’a été détectée.");
        }
        setImportState((state) => ({
          ...state,
          analysis,
          analysisError: undefined,
          rows: buildImportReviewRows(
            analysis.transactions,
            state.memoryEntries,
            budgetTransactions,
            categories,
          ),
          validatedAccountIds: [],
          documents: state.documents.map((item) =>
            item.id === document.id
              ? {
                  ...item,
                  initialBalanceCount: analysis.initialBalanceProposals.length,
                  status: "ready_for_review",
                  transactionCount: analysis.transactions.length,
                }
              : item,
          ),
        }));
      } catch (error) {
        const message = error instanceof Error ? error.message : "Analyse impossible.";
        setImportState((state) => ({
          ...state,
          analysisError: message,
          documents: state.documents.map((item) =>
            item.id === document.id ? { ...item, message, status: "error" } : item,
          ),
        }));
      }
    }
  }

  async function confirmCsvColumnMapping(
    documentId: string,
    mapping: CsvColumnMapping,
  ) {
    const pendingImport = importState.pendingCsvImports.find(
      (pending) => pending.documentId === documentId,
    );
    if (!pendingImport) {
      return;
    }

    setImportState((state) => ({
      ...state,
      analysisError: undefined,
      documents: state.documents.map((document) =>
        document.id === documentId ? { ...document, status: "analyzing" } : document,
      ),
    }));

    try {
      const rawAnalysis = await analyzeCsvImport(
        pendingImport.data,
        pendingImport.source,
        pendingImport.fallbackAccountId,
        mapping,
      );
      const analysis = resolveImportedAccountIds(rawAnalysis, accountNumbers);
      if (analysis.transactions.length === 0) {
        throw new Error(
          "Aucune transaction exploitable avec cette association de colonnes.",
        );
      }
      setImportState((state) => ({
        ...state,
        analysis,
        analysisError: undefined,
        pendingCsvImports: state.pendingCsvImports.filter(
          (pending) => pending.documentId !== documentId,
        ),
        rows: buildImportReviewRows(
          analysis.transactions,
          state.memoryEntries,
          budgetTransactions,
          categories,
        ),
        validatedAccountIds: [],
        documents: state.documents.map((document) =>
          document.id === documentId
            ? {
                ...document,
                initialBalanceCount: analysis.initialBalanceProposals.length,
                status: "ready_for_review",
                transactionCount: analysis.transactions.length,
              }
            : document,
        ),
      }));
    } catch (error) {
      const message = error instanceof Error ? error.message : "Analyse impossible.";
      setImportState((state) => ({
        ...state,
        analysisError: message,
        documents: state.documents.map((document) =>
          document.id === documentId
            ? { ...document, message, status: "awaiting_mapping" }
            : document,
        ),
      }));
    }
  }

  function applyAnalyzedImport(mode: "merge" | "replace") {
    const analysis = importState.analysis;
    if (!analysis) {
      return;
    }
    const materialized = materializeSpreadsheetImport(analysis, categories, budgetTransactions);
    const importedTransactionCount = importState.rows.filter(
      (row) =>
        row.importReviewKind === "new_transaction" &&
        row.rowStatus === "confirmed_by_user",
    ).length;
    const improvedExistingTransactionCount = importState.rows.filter(
      (row) =>
        row.importReviewKind === "existing_improvement" &&
        row.rowStatus === "confirmed_by_user",
    ).length;
    finishAnalyzedImport({
      analysis,
      categories: materialized.categories,
      ignoredTransactionCount: importState.rows.filter(
        (row) =>
          row.rowStatus === "pending_user_confirmation" ||
          row.rowStatus === "proposal_rejected",
      ).length,
      importedTransactionCount,
      improvedExistingTransactionCount,
      memoryEntries: importState.memoryEntries,
      mode,
      transactions: budgetTransactions,
    });
  }

  function confirmAllAnalyzedImport() {
    const analysis = importState.analysis;
    if (
      !analysis ||
      getImportedAccountIds(analysis).some(
        (accountId) => !importState.validatedAccountIds.includes(accountId),
      )
    ) {
      return;
    }
    const materialized = materializeSpreadsheetImport(analysis, categories, budgetTransactions);
    let nextCategories = materialized.categories;
    const pendingRows = importState.rows.filter(
      (row) => row.rowStatus === "pending_user_confirmation",
    );
    let uncategorizedCategory = nextCategories.find((category) =>
      isUnclassifiedCategory(category.name),
    );
    if (pendingRows.some((row) => !row.classification.category.trim()) && !uncategorizedCategory) {
      const usedIds = new Set(nextCategories.map((category) => category.id));
      const baseId = createCategoryId("À classer");
      let categoryId = baseId;
      let suffix = 2;
      while (usedIds.has(categoryId)) {
        categoryId = `${baseId}-${suffix}`;
        suffix += 1;
      }
      uncategorizedCategory = {
        archived: false,
        balanceAlertEnabled: false,
        color: "#68737d",
        customFields: [],
        id: categoryId,
        name: "À classer",
        subcategories: [],
      };
      nextCategories = [...nextCategories, uncategorizedCategory];
    }

    let nextTransactions = [...budgetTransactions];
    let nextMemoryEntries = importState.memoryEntries;
    let newlyImportedTransactionCount = 0;
    let newlyImprovedTransactionCount = 0;
    let failedTransactionCount = 0;

    for (const row of pendingRows) {
      const category = row.classification.category.trim() || uncategorizedCategory?.name || "";
      const rowForConfirmation: ReviewRow = {
        ...row,
        classification: { ...row.classification, category },
        importReviewKind:
          row.importReviewKind === "existing_unchanged"
            ? "existing_improvement"
            : row.importReviewKind,
      };
      const persistedTransaction = buildConfirmedImportTransaction(
        rowForConfirmation,
        analysis,
        nextTransactions,
        nextCategories,
      );
      if (!persistedTransaction || !category) {
        failedTransactionCount += 1;
        continue;
      }

      const existingIndex = nextTransactions.findIndex(
        (transaction) => transaction.id === persistedTransaction.id,
      );
      nextTransactions =
        existingIndex >= 0
          ? nextTransactions.map((transaction, index) =>
              index === existingIndex ? persistedTransaction : transaction,
            )
          : [persistedTransaction, ...nextTransactions];
      if (rowForConfirmation.importReviewKind === "new_transaction") {
        newlyImportedTransactionCount += 1;
      } else {
        newlyImprovedTransactionCount += 1;
      }

      if (!isUnclassifiedCategory(category)) {
        const confirmed = confirmReviewDraft(
          {
            ...rowForConfirmation,
            validationStatus: "pending_user_confirmation",
            isPersisted: false,
          },
          { confirmedByUser: true },
        );
        nextMemoryEntries = recordConfirmedClassification(
          confirmed,
          nextMemoryEntries,
        ).memoryEntries;
      }
    }

    finishAnalyzedImport({
      analysis,
      categories: nextCategories,
      ignoredTransactionCount:
        importState.rows.filter((row) => row.rowStatus === "proposal_rejected").length +
        failedTransactionCount,
      importedTransactionCount:
        importState.rows.filter(
          (row) =>
            row.importReviewKind === "new_transaction" &&
            row.rowStatus === "confirmed_by_user",
        ).length + newlyImportedTransactionCount,
      improvedExistingTransactionCount:
        importState.rows.filter(
          (row) =>
            row.importReviewKind === "existing_improvement" &&
            row.rowStatus === "confirmed_by_user",
        ).length + newlyImprovedTransactionCount,
      memoryEntries: nextMemoryEntries,
      mode: "merge",
      transactions: nextTransactions,
    });
  }

  function finishAnalyzedImport({
    analysis,
    categories: nextCategories,
    ignoredTransactionCount,
    importedTransactionCount,
    improvedExistingTransactionCount,
    memoryEntries,
    mode,
    transactions,
  }: {
    analysis: SpreadsheetImportAnalysis;
    categories: CategoryDefinition[];
    ignoredTransactionCount: number;
    importedTransactionCount: number;
    improvedExistingTransactionCount: number;
    memoryEntries: ClassificationMemoryEntry[];
    mode: "merge" | "replace";
    transactions: BudgetTransaction[];
  }) {
    const duplicateCount = importState.rows.filter(
      (row) => row.importReviewKind !== "new_transaction",
    ).length;
    const proposalBalances = Object.fromEntries(
      analysis.initialBalanceProposals.map((proposal) => [proposal.accountId, proposal.amountCents]),
    );
    const originalBankLabelByExistingId = new Map(
      importState.rows
        .filter(
          (row) =>
            (row.rowStatus === "confirmed_by_user" || row.rowStatus === "no_change") &&
            row.existingTransactionId &&
            row.importedDescription.trim(),
        )
        .map((row) => [row.existingTransactionId as string, row.importedDescription.trim()]),
    );

    setCategories(nextCategories);
    setBudgetTransactions(
      transactions.map((transaction) => {
        const originalBankLabel = originalBankLabelByExistingId.get(transaction.id);
        return originalBankLabel && !transaction.originalBankLabel
          ? { ...transaction, originalBankLabel }
          : transaction;
      }),
    );
    setInitialAccountBalances((currentBalances) =>
      mode === "replace" ? proposalBalances : { ...proposalBalances, ...currentBalances },
    );
    setAccountBalanceChecks((currentChecks) =>
      mode === "replace"
        ? analysis.accountBalanceChecks
        : mergeBalanceChecks(currentChecks, analysis.accountBalanceChecks),
    );
    setTrackedAccounts((currentAccounts) =>
      uniqueStringValues([
        ...(mode === "replace" ? [] : currentAccounts),
        ...analysis.initialBalanceProposals.map((proposal) => proposal.accountId),
        ...analysis.transactions.map((transaction) => transaction.accountId),
      ]),
    );
    setDataTransferMessage(
      mode === "replace"
        ? `${formatNumber(importedTransactionCount)} transactions importées en remplacement.`
        : `${formatNumber(importedTransactionCount)} transactions ajoutées · ${formatNumber(improvedExistingTransactionCount)} existantes améliorées · ${formatNumber(ignoredTransactionCount)} ignorées · ${formatNumber(duplicateCount)} doublons rapprochés.`,
    );
    setImportState((state) => ({
      ...state,
      analysis: undefined,
      analysisError: undefined,
      documents: [],
      memoryEntries,
      pendingCsvImports: [],
      rows: [],
      validatedAccountIds: [],
    }));
    setSelectedImportId("");
  }

  function cancelPendingImport() {
    const confirmedRows = importState.rows
      .filter((row) => row.rowStatus === "confirmed_by_user")
      .sort((left, right) =>
        (right.confirmedByUserAt ?? "").localeCompare(left.confirmedByUserAt ?? ""),
      );
    setBudgetTransactions((currentTransactions) =>
      confirmedRows.reduce(
        (transactions, row) =>
          rollbackConfirmedImportTransaction(
            transactions,
            row.confirmationTransactionUndo,
          ),
        currentTransactions,
      ),
    );
    setImportState((state) => ({
      ...state,
      memoryEntries: confirmedRows.reduce(
        (memoryEntries, row) =>
          rollbackConfirmationLearning(memoryEntries, row.confirmationLearningUndo),
        state.memoryEntries,
      ),
      analysis: undefined,
      analysisError: undefined,
      documents: [],
      pendingCsvImports: [],
      rows: [],
      validatedAccountIds: [],
    }));
    setSelectedImportId("");
    setDataTransferMessage("Import annulé. Aucune transaction n’a été modifiée.");
  }

  function createCurrentUserDataBundle() {
    return createUserDataBundle({
      accountBalanceChecks,
      accountNumbers,
      categories,
      classificationMemory: importState.memoryEntries,
      initialAccountBalances,
      monitoringOptions,
      tags: manualTags,
      tagReminderFrequencies,
      trackedAccounts,
      transactions: budgetTransactions,
    });
  }

  function exportTransactionsCsv() {
    const csv = createPrivateDataCsv(createCurrentUserDataBundle());
    downloadBlob(
      `${createBudgetExportFileStem()}.csv`,
      new Blob([csv], { type: budgetExportMimeTypes.csv }),
    );
    setDataTransferMessage("Export CSV téléchargé.");
  }

  function exportTransactionsXlsx() {
    const workbookBytes = createPrivateDataWorkbookXlsx(createCurrentUserDataBundle());
    downloadBlob(
      `${createBudgetExportFileStem()}.xlsx`,
      new Blob([copyBytesToArrayBuffer(workbookBytes)], { type: budgetExportMimeTypes.xlsx }),
    );
    setDataTransferMessage("Export XLSX téléchargé.");
  }

  function exportUserData() {
    const bundle = createCurrentUserDataBundle();
    downloadBlob(
      "my_budget.dodo",
      new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" }),
    );
    setDataTransferMessage("Backup privé téléchargé.");
  }

  async function importUserData(file: File | undefined) {
    if (!file) {
      return;
    }
    try {
      const bundle = parseUserDataBundle(await file.text());
      restoreUserDataBundle(bundle);
      setAccountBalanceChecks(bundle.accountBalanceChecks);
      setAccountNumbers(bundle.accountNumbers);
      setBudgetTransactions(bundle.transactions);
      setCategories(bundle.categories);
      setInitialAccountBalances(bundle.initialAccountBalances);
      setMonitoringOptions(bundle.monitoringOptions);
      setTrackedAccounts(bundle.trackedAccounts);
      setManualTags(bundle.tags);
      setTagReminderFrequencies(bundle.tagReminderFrequencies);
      setImportState((state) => ({
        ...state,
        memoryEntries: bundle.classificationMemory,
        rows: [],
        validatedAccountIds: [],
      }));
      setSelectedCategoryId(bundle.categories[0]?.id ?? "");
      setOverviewFilters(createDefaultOverviewFilters());
      setDataTransferMessage("Backup privé restauré.");
    } catch {
      setDataTransferMessage("Import impossible : fichier BudgetApp invalide.");
    }
  }

  function resetCategories() {
    resetCategoryCatalog();
    const resetCatalog = demoCategories.map(cloneCategoryDefinition);
    setCategories(resetCatalog);
    setSelectedCategoryId(resetCatalog[0]?.id ?? "");
    setCategorySearch("");
    setSubcategoryDrafts({});
    setCustomFieldDrafts({});
  }

  function addCategory() {
    const trimmedName = newCategoryName.trim();
    if (!trimmedName) {
      return;
    }

    const id = uniqueId(createCategoryId(trimmedName), categories.map((category) => category.id));
    setCategories((currentCategories) => [
      ...currentCategories,
      {
        id,
        name: trimmedName,
        color: "#3158a6",
        archived: false,
        balanceAlertEnabled: false,
        customFields: [],
        reminderFrequency: "none",
        subcategories: [],
      },
    ]);
    setSelectedCategoryId(id);
    setNewCategoryName("");
  }

  function createCategoryFromImport(name: string): string | undefined {
    const trimmedName = name.trim();
    if (!trimmedName) {
      return undefined;
    }
    const existingCategory = categories.find(
      (category) => normalizeUiSearch(category.name) === normalizeUiSearch(trimmedName),
    );
    if (existingCategory) {
      return existingCategory.name;
    }

    const id = uniqueId(createCategoryId(trimmedName), categories.map((category) => category.id));
    setCategories((currentCategories) => [
      ...currentCategories,
      {
        id,
        name: trimmedName,
        color: "#3158a6",
        archived: false,
        balanceAlertEnabled: false,
        customFields: [],
        reminderFrequency: "none",
        subcategories: [],
      },
    ]);
    setSelectedCategoryId(id);
    return trimmedName;
  }

  function createSubcategoryFromImport(
    categoryId: string,
    name: string,
  ): string | undefined {
    const trimmedName = name.trim();
    const category = categories.find((candidate) => candidate.id === categoryId);
    if (!trimmedName || !category) {
      return undefined;
    }
    const existingSubcategory = category.subcategories.find(
      (subcategory) =>
        normalizeUiSearch(subcategory.name) === normalizeUiSearch(trimmedName),
    );
    if (existingSubcategory) {
      return existingSubcategory.name;
    }

    const subcategoryId = uniqueId(
      createCategoryId(trimmedName),
      category.subcategories.map((subcategory) => subcategory.id),
    );
    setCategories((currentCategories) =>
      currentCategories.map((currentCategory) =>
        currentCategory.id === categoryId
          ? {
              ...currentCategory,
              subcategories: [
                ...currentCategory.subcategories,
                { id: subcategoryId, name: trimmedName, archived: false },
              ],
            }
          : currentCategory,
      ),
    );
    return trimmedName;
  }

  function createTagFromImport(name: string): string | undefined {
    const normalizedName = normalizeTagName(name);
    if (!normalizedName) {
      return undefined;
    }
    const existingTag = tagCatalog.find((tag) => areTagsEqual(tag, normalizedName));
    if (existingTag) {
      return existingTag;
    }
    addTagToCatalog(normalizedName);
    return normalizedName;
  }

  function createCategoryFromOverview(name: string): string | undefined {
    const trimmedName = name.trim();
    if (!trimmedName) {
      return undefined;
    }
    const existingCategory = categories.find(
      (category) => normalizeUiSearch(category.name) === normalizeUiSearch(trimmedName),
    );
    if (existingCategory) {
      return existingCategory.id;
    }
    const id = uniqueId(createCategoryId(trimmedName), categories.map((category) => category.id));
    setCategories((currentCategories) => [
      ...currentCategories,
      {
        id,
        name: trimmedName,
        color: "#3158a6",
        archived: false,
        balanceAlertEnabled: false,
        customFields: [],
        reminderFrequency: "none",
        subcategories: [],
      },
    ]);
    return id;
  }

  function createSubcategoryFromOverview(
    categoryId: string,
    name: string,
  ): string | undefined {
    const trimmedName = name.trim();
    const category = categories.find((candidate) => candidate.id === categoryId);
    if (!trimmedName || !category) {
      return undefined;
    }
    const existingSubcategory = category.subcategories.find(
      (subcategory) =>
        normalizeUiSearch(subcategory.name) === normalizeUiSearch(trimmedName),
    );
    if (existingSubcategory) {
      return existingSubcategory.id;
    }
    const subcategoryId = uniqueId(
      createCategoryId(trimmedName),
      category.subcategories.map((subcategory) => subcategory.id),
    );
    setCategories((currentCategories) =>
      currentCategories.map((currentCategory) =>
        currentCategory.id === categoryId
          ? {
              ...currentCategory,
              subcategories: [
                ...currentCategory.subcategories,
                { id: subcategoryId, name: trimmedName, archived: false },
              ],
            }
          : currentCategory,
      ),
    );
    return subcategoryId;
  }

  function updateCategory(
    categoryId: string,
    patch: Partial<
      Pick<CategoryDefinition, "name" | "color" | "archived" | "balanceAlertEnabled" | "customFields" | "reminderFrequency">
    >,
  ) {
    setCategories((currentCategories) =>
      currentCategories.map((category) =>
        category.id === categoryId ? { ...category, ...patch } : category,
      ),
    );
  }

  function saveCategory(nextCategory: CategoryDefinition) {
    setCategories((currentCategories) =>
      currentCategories.map((category) =>
        category.id === nextCategory.id ? cloneCategoryDefinition(nextCategory) : category,
      ),
    );
    setSelectedCategoryId(nextCategory.id);
  }

  function deleteCategory(
    categoryId: string,
    mode: CategoryDeleteMode,
    targetCategoryId?: string,
  ) {
    const transferTargetId = mode === "transfer" ? targetCategoryId : undefined;
    const nextCategories = categories.filter((category) => category.id !== categoryId);

    setCategories(nextCategories);
    setMonitoringOptions((currentOptions) => ({
      ...currentOptions,
      ignoredIrregularCategoryIds:
        currentOptions.ignoredIrregularCategoryIds.filter(
          (ignoredCategoryId) => ignoredCategoryId !== categoryId,
        ),
    }));
    setSelectedCategoryId(
      transferTargetId && nextCategories.some((category) => category.id === transferTargetId)
        ? transferTargetId
        : nextCategories[0]?.id ?? "",
    );

    setBudgetTransactions((currentTransactions) =>
      currentTransactions.map((transaction) => {
        if (transaction.categoryId !== categoryId) {
          return transaction;
        }

        return {
          ...transaction,
          categoryId: transferTargetId ?? "",
          customFields: undefined,
          subcategoryId: undefined,
        };
      }),
    );

    setOverviewFilters((currentFilters) => ({
      ...currentFilters,
      categoryIds: updateCategoryFilterAfterDelete(
        currentFilters.categoryIds,
        categoryId,
        transferTargetId,
      ),
      subcategoryKeys: currentFilters.subcategoryKeys.filter(
        (subcategoryKey) => !subcategoryKey.startsWith(`${categoryId}::`),
      ),
    }));
  }

  function addCustomField(categoryId: string) {
    const draft = customFieldDrafts[categoryId] ?? defaultCustomFieldDraft;
    const trimmedLabel = draft.label.trim();
    if (!trimmedLabel) {
      return;
    }

    setCategories((currentCategories) =>
      currentCategories.map((category) => {
        if (category.id !== categoryId) {
          return category;
        }

        const customFields = category.customFields ?? [];
        const fieldId = uniqueId(
          createCategoryId(trimmedLabel),
          customFields.map((field) => field.id),
        );
        return {
          ...category,
          customFields: [
            ...customFields,
            {
              id: fieldId,
              label: trimmedLabel,
              type: draft.type,
              unit: draft.unit.trim() || undefined,
              required: draft.required,
            },
          ],
        };
      }),
    );
    setCustomFieldDrafts((currentDrafts) => ({
      ...currentDrafts,
      [categoryId]: { ...defaultCustomFieldDraft },
    }));
  }

  function updateCustomField(
    categoryId: string,
    fieldId: string,
    patch: Partial<Pick<CategoryCustomFieldDefinition, "label" | "type" | "unit" | "required">>,
  ) {
    setCategories((currentCategories) =>
      currentCategories.map((category) =>
        category.id === categoryId
          ? {
              ...category,
              customFields: (category.customFields ?? []).map((field) =>
                field.id === fieldId
                  ? {
                      ...field,
                      ...patch,
                      unit: patch.unit === "" ? undefined : patch.unit ?? field.unit,
                    }
                  : field,
              ),
            }
          : category,
      ),
    );
  }

  function removeCustomField(categoryId: string, fieldId: string) {
    setCategories((currentCategories) =>
      currentCategories.map((category) =>
        category.id === categoryId
          ? {
              ...category,
              customFields: (category.customFields ?? []).filter((field) => field.id !== fieldId),
            }
          : category,
      ),
    );
  }

  function addSubcategory(categoryId: string) {
    const trimmedName = (subcategoryDrafts[categoryId] ?? "").trim();
    if (!trimmedName) {
      return;
    }

    setCategories((currentCategories) =>
      currentCategories.map((category) => {
        if (category.id !== categoryId) {
          return category;
        }

        const subcategoryId = uniqueId(
          createCategoryId(trimmedName),
          category.subcategories.map((subcategory) => subcategory.id),
        );
        return {
          ...category,
          subcategories: [
            ...category.subcategories,
            { id: subcategoryId, name: trimmedName, archived: false },
          ],
        };
      }),
    );
    setSubcategoryDrafts((currentDrafts) => ({ ...currentDrafts, [categoryId]: "" }));
  }

  function deleteSubcategory(categoryId: string, subcategoryId: string) {
    const category = categories.find((candidate) => candidate.id === categoryId);
    const subcategory = category?.subcategories.find(
      (candidate) => candidate.id === subcategoryId,
    );
    setCategories((currentCategories) =>
      currentCategories.map((category) =>
        category.id === categoryId
          ? {
              ...category,
              subcategories: category.subcategories.filter(
                (subcategory) => subcategory.id !== subcategoryId,
              ),
            }
          : category,
      ),
    );
    setBudgetTransactions((currentTransactions) =>
      currentTransactions.map((transaction) =>
        transaction.categoryId === categoryId &&
        transaction.subcategoryId === subcategoryId
          ? { ...transaction, subcategoryId: undefined }
          : transaction,
      ),
    );
    setOverviewFilters((currentFilters) => ({
      ...currentFilters,
      subcategoryKeys: currentFilters.subcategoryKeys.filter(
        (key) => key !== getSubcategoryKey(categoryId, subcategoryId),
      ),
    }));
    if (category && subcategory) {
      setImportState((currentState) => ({
        ...currentState,
        memoryEntries: currentState.memoryEntries.map((entry) =>
          normalizeUiSearch(entry.classification.category) ===
            normalizeUiSearch(category.name) &&
          normalizeUiSearch(entry.classification.subcategory ?? "") ===
            normalizeUiSearch(subcategory.name)
            ? {
                ...entry,
                classification: {
                  ...entry.classification,
                  subcategory: undefined,
                },
              }
            : entry,
        ),
        rows: currentState.rows.map((row) =>
          normalizeUiSearch(row.classification.category) ===
            normalizeUiSearch(category.name) &&
          normalizeUiSearch(row.classification.subcategory ?? "") ===
            normalizeUiSearch(subcategory.name)
            ? {
                ...row,
                classification: {
                  ...row.classification,
                  subcategory: undefined,
                },
              }
            : row,
        ),
      }));
    }
  }

  function updateSubcategory(
    categoryId: string,
    subcategoryId: string,
    patch: Partial<Pick<SubcategoryDefinition, "name" | "archived" | "reminderFrequency">>,
  ) {
    setCategories((currentCategories) =>
      currentCategories.map((category) =>
        category.id === categoryId
          ? {
              ...category,
              subcategories: category.subcategories.map((subcategory) =>
                subcategory.id === subcategoryId ? { ...subcategory, ...patch } : subcategory,
              ),
            }
          : category,
      ),
    );
  }

  return (
    <main className="app-shell">
      <header className="app-header">
        <div className="app-brand">
          <span className="app-mark" aria-hidden="true">
            <WalletCards size={24} />
          </span>
          <div>
            <p className="eyebrow">BudgetApp · données locales</p>
            <h1>Ton budget, version application</h1>
          </div>
        </div>
        <div className="header-controls">
          <div className="source-chip">
            <Database aria-hidden="true" size={15} />
            {formatCount(budgetTransactions.length, "transaction")} · sauvegarde locale
          </div>
          <nav className="main-nav" aria-label="Navigation principale">
            <NavButton active={activeView === "overview"} icon={<PieChart size={17} />} onClick={() => setActiveView("overview")}>
              Vue générale
            </NavButton>
            <NavButton active={activeView === "graphs"} icon={<LineChart size={17} />} onClick={() => setActiveView("graphs")}>
              Graphes
            </NavButton>
            <NavButton active={activeView === "categories"} icon={<Layers3 size={17} />} onClick={() => setActiveView("categories")}>
              Paramètres
            </NavButton>
            <NavButton active={activeView === "imports"} icon={<ListChecks size={17} />} onClick={() => setActiveView("imports")}>
              Import/export
            </NavButton>
          </nav>
        </div>
      </header>

      {activeView === "overview" || activeView === "graphs" ? (
        <AccountBalanceStrip
          balances={accountBalances}
          monthlySummary={managementSummary}
          onSelectAccount={openAccountTransactions}
        />
      ) : null}

      {activeView === "overview" ? (
        <OverviewView
          availableOptions={overviewOptionScope}
          categoryBalanceAlerts={overviewCategoryBalanceAlerts}
          categories={categories}
          excludeTransfers={excludeTransfers}
          highlightedDate={lockedGraphDate}
          managementSummary={managementSummary}
          onAddTransaction={addBudgetTransaction}
          onChangeFilters={setOverviewFilters}
          onChangeTransactionSearch={setOverviewTransactionSearch}
          onChangeTransactionSort={setOverviewTransactionSort}
          onDeleteTransaction={deleteBudgetTransaction}
          onDeleteTransactions={deleteBudgetTransactions}
          onQuickCreateCategory={createCategoryFromOverview}
          onQuickCreateSubcategory={createSubcategoryFromOverview}
          onQuickCreateTag={createTagFromImport}
          onResetFilters={() => setOverviewFilters(createDefaultOverviewFilters())}
          onToggleOnlyExpenses={setOverviewOnlyExpenses}
          onToggleExcludeTransfers={setExcludeTransfers}
          onUpdateTransaction={updateBudgetTransaction}
          onUpdateTransactions={updateBudgetTransactions}
          onlyExpenses={overviewOnlyExpenses}
          overviewFilters={overviewFilters}
          transactionSearch={overviewTransactionSearch}
          transactionSort={overviewTransactionSort}
          transactionTotals={overviewTransactionTotals}
          transactions={overviewLedgerTransactions}
          report={report}
          tagCatalog={tagCatalog}
          trackedAccounts={trackedAccounts}
        />
      ) : null}

      {activeView === "graphs" ? (
        <GraphsView
          customCategorySummaries={graphCustomCategorySummaries}
          excludeTransfers={excludeTransfers}
          filterPanel={
            <OverviewFilterPanel
              availableOptions={overviewOptionScope}
              categories={categories}
              filters={overviewFilters}
              headingTitle="Périmètre commun"
              onChangeFilters={setOverviewFilters}
              onResetFilters={() => setOverviewFilters(createDefaultOverviewFilters())}
              report={graphCategoryReport}
            />
          }
          graphReport={graphReport}
          lockedDate={lockedGraphDate}
          onChangeLockedDate={setLockedGraphDate}
          onToggleExcludeTransfers={setExcludeTransfers}
        />
      ) : null}

      {activeView === "categories" ? (
        <CategoriesView
          accountNumbers={accountNumbers}
          accountRows={accountSettingsRows}
          categorySearch={categorySearch}
          categoryBalanceAlerts={categoryBalanceAlerts}
          categories={categories}
          customFieldDrafts={customFieldDrafts}
          managementSummary={managementSummary}
          monitoringOptions={monitoringOptions}
          newAccountName={newAccountName}
          newCategoryName={newCategoryName}
          onAddAccount={addTrackedAccount}
          onAddCategory={addCategory}
          onAddCustomField={addCustomField}
          onAddSubcategory={addSubcategory}
          onAddTag={addTagToCatalog}
          onChangeNewAccountName={setNewAccountName}
          onChangeNewCategoryName={setNewCategoryName}
          onChangeSearch={setCategorySearch}
          onDeleteAccount={deleteTrackedAccount}
          onDeleteCategory={deleteCategory}
          onDeleteSubcategory={deleteSubcategory}
          onDeleteTag={deleteTagEverywhere}
          onRemoveCustomField={removeCustomField}
          onRenameTag={renameTagEverywhere}
          onRenameAccount={renameTrackedAccount}
          onResetCategories={resetCategories}
          onSaveCategory={saveCategory}
          onSelectCategory={setSelectedCategoryId}
          onUpdateCategory={updateCategory}
          onUpdateCustomField={updateCustomField}
          onUpdateInitialBalance={updateInitialAccountBalance}
          onUpdateAccountNumber={updateAccountNumber}
          onUpdateMonitoringOptions={setMonitoringOptions}
          onUpdateSubcategory={updateSubcategory}
          onUpdateTagReminderFrequency={updateTagReminderFrequency}
          selectedCategoryId={selectedCategoryId}
          setCustomFieldDrafts={setCustomFieldDrafts}
          setSubcategoryDrafts={setSubcategoryDrafts}
          subcategoryDrafts={subcategoryDrafts}
          tagCatalog={tagCatalog}
          tagReminderFrequencies={tagReminderFrequencies}
          transactions={budgetTransactions}
        />
      ) : null}

      {activeView === "imports" ? (
        <ImportReviewView
          categories={categories}
          confirmedCount={confirmedImportCount}
          duplicateCount={analyzedDuplicateCount}
          existingTransactions={budgetTransactions}
          importState={importState}
          importedTransactionCount={budgetTransactions.length}
          onAddDocuments={addImportDocuments}
          onApplyImport={applyAnalyzedImport}
          onCancelImport={cancelPendingImport}
          onConfirmCsvMapping={confirmCsvColumnMapping}
          onConfirm={confirmImportRow}
          onConfirmAll={confirmAllAnalyzedImport}
          onConfirmAsNew={confirmImportRowAsNew}
          onExportCsv={exportTransactionsCsv}
          onExportUserData={exportUserData}
          onExportXlsx={exportTransactionsXlsx}
          onImportUserData={importUserData}
          onMarkAsExisting={markImportRowAsExisting}
          onQuickCreateCategory={createCategoryFromImport}
          onQuickCreateSubcategory={createSubcategoryFromImport}
          onQuickCreateTag={createTagFromImport}
          onReassignImportAccount={reassignImportAccount}
          onPrepareExistingUpdate={prepareExistingTransactionUpdate}
          onReject={rejectImportProposal}
          onSkipExisting={skipExistingImportRow}
          onResetMemory={resetImportMemory}
          onRestore={restoreImportSuggestion}
          onSelect={setSelectedImportId}
          onUseExistingAsTemplate={useExistingTransactionAsImportTemplate}
          onUpdateClassification={updateClassification}
          onUpdateDetails={updateImportDetails}
          onUpdateImportRowAccount={updateImportRowAccount}
          onUndoConfirmation={undoImportConfirmation}
          onValidateImportAccount={validateImportAccount}
          pendingCount={pendingImportCount}
          selectedRow={selectedImportRow}
          tagCatalog={tagCatalog}
          transferMessage={dataTransferMessage}
          trackedAccounts={trackedAccounts}
          userDataFilePath={userDataFilePath}
        />
      ) : null}
    </main>
  );
}

function getImportedAccountIds(analysis: SpreadsheetImportAnalysis): string[] {
  return uniqueStringValues([
    ...analysis.transactions.map((transaction) => transaction.accountId),
    ...analysis.initialBalanceProposals.map((proposal) => proposal.accountId),
  ]);
}

function NavButton({
  active,
  children,
  icon,
  onClick,
}: {
  active: boolean;
  children: ReactNode;
  icon: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      aria-current={active ? "page" : undefined}
      className={`nav-button ${active ? "is-active" : ""}`}
      onClick={onClick}
      type="button"
    >
      {icon}
      {children}
    </button>
  );
}
