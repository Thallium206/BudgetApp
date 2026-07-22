import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  CircleAlert,
  Database,
  FileDown,
  FileSpreadsheet,
  FileUp,
  FolderPlus,
  Layers3,
  LineChart,
  ListChecks,
  PieChart,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Tags,
  WalletCards,
  X,
} from "lucide-react";
import type { CSSProperties, Dispatch, MouseEvent as ReactMouseEvent, ReactNode, SetStateAction } from "react";
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { demoCategories, demoTransactions } from "./modules/demo/demoData";
import {
  createUserDataBundle,
  loadAccountBalanceChecks,
  loadBudgetTransactions,
  loadCategoryCatalog,
  loadClassificationMemory,
  loadInitialAccountBalances,
  loadTagCatalog,
  loadTrackedAccounts,
  parseUserDataBundle,
  resetCategoryCatalog,
  resetClassificationMemory,
  saveBudgetTransactions,
  saveAccountBalanceChecks,
  saveCategoryCatalog,
  saveClassificationMemory,
  saveInitialAccountBalances,
  saveTagCatalog,
  saveTrackedAccounts,
  saveUserDataBundle,
} from "./modules/userData/userDataStore";
import {
  createCategoryId,
  type AccountBalanceCheck,
  type BudgetTransaction,
  type CategoryDefinition,
  type CategoryCustomFieldDefinition,
  type CategoryCustomFieldType,
  type SubcategoryDefinition,
} from "./domain/budgetModel";
import { buildDailyAccountBalanceTimeline } from "./domain/accountBalanceTimeline";
import {
  budgetExportMimeTypes,
  createBudgetExportFileStem,
  createPrivateDataCsv,
  createPrivateDataWorkbookXlsx,
} from "./domain/exportFiles";
import {
  buildBudgetManagementSummary,
  buildCategoryBalanceAlerts,
  buildExpenseReport,
  type AccountBalanceRow,
  type BudgetManagementSummary,
  type CategoryBalanceAlert,
  type ExpenseReport,
} from "./domain/financeReports";
import {
  defaultTransactionFilters,
  defaultTransactionSort,
  enrichTransactions,
  formatMonthLabel,
  getAvailableMonths,
  toggleSort,
  type EnrichedBudgetTransaction,
  type TransactionFilters,
  type TransactionSort,
  type TransactionSortKey,
} from "./domain/transactionFilters";
import {
  confirmReviewDraft,
  createReviewDraft,
  findClassificationSuggestion,
  recordConfirmedClassification,
  type ClassificationLearningResult,
  type ClassificationMemoryEntry,
  type ImportedTransactionDraft,
  type ReviewTransactionDraft,
  type TransactionClassification,
} from "./domain/transactionSimilarity";

type MainView = "overview" | "graphs" | "categories" | "imports";
type SettingsTab = "categories" | "accounts" | "alerts" | "tags";
type RowStatus = "pending_user_confirmation" | "confirmed_by_user" | "proposal_rejected";

interface ReviewRow extends Omit<ReviewTransactionDraft, "validationStatus"> {
  validationStatus: RowStatus;
  rowStatus: RowStatus;
  confirmedByUserAt?: string;
}

interface LearningNotice {
  action: "created" | "reinforced";
  beneficiary: string;
  category: string;
  confirmationCount: number;
}

interface ImportReviewState {
  memoryEntries: ClassificationMemoryEntry[];
  rows: ReviewRow[];
  documents: ImportedDocument[];
  lastLearning?: LearningNotice;
}

interface ImportedDocument {
  id: string;
  name: string;
  kind: string;
  sizeBytes: number;
  addedAt: string;
  status: "queued" | "ready_for_review";
}

interface TransactionTotals {
  expenseCents: number;
  incomeCents: number;
  balanceCents: number;
}

interface GraphDailyPoint {
  active: boolean;
  accountBalanceCents: number;
  categoryDetails: GraphDailyCategoryDetail[];
  date: string;
  dailyMovementCents: number;
  dayOfMonth: number;
  expenseCents: number;
  incomeCents: number;
  monthKey: string;
  transactionDetails: GraphDailyTransactionDetail[];
  transactionCount: number;
}

interface GraphDailyCategoryDetail {
  categoryId: string;
  categoryName: string;
  color: string;
  expenseCents: number;
  incomeCents: number;
  netCents: number;
  transactionCount: number;
}

interface GraphDailyTransactionDetail {
  accountId: string;
  amountCents: number;
  categoryName: string;
  description: string;
  id: string;
  tags: string[];
}

interface GraphExpenseSeries {
  categoryId: string;
  categoryName: string;
  color: string;
  totalExpenseCents: number;
}

interface GraphMonthSummary {
  activeDayCount: number;
  averageDailyExpenseCents: number;
  dayCount: number;
  deltaAverageNetCents: number;
  deltaPreviousNetCents?: number;
  expenseCents: number;
  incomeCents: number;
  monthKey: string;
  netCents: number;
  transactionCount: number;
}

interface GraphCategoryMonthRow {
  averageNetCents: number;
  categoryId: string;
  categoryName: string;
  color: string;
  monthNetCents: number[];
  totalNetCents: number;
  transactionCount: number;
}

interface BudgetGraphReport {
  averageDailyNetCents: number;
  averageDailyExpenseCents: number;
  averageMonthlyExpenseCents: number;
  averageMonthlyNetCents: number;
  categoryRows: GraphCategoryMonthRow[];
  dailyPoints: GraphDailyPoint[];
  maxAccountBalanceAbsCents: number;
  maxDailyExpenseCents: number;
  maxDailyMovementAbsCents: number;
  monthKeys: string[];
  monthSummaries: GraphMonthSummary[];
  totalExpenseCents: number;
  totalIncomeCents: number;
  totalNetCents: number;
  transactionCount: number;
}

interface OverviewFilters {
  yearKeys: string[];
  monthKeys: string[];
  accountIds: string[];
  categoryIds: string[];
  subcategoryKeys: string[];
  tags: string[];
}

interface OverviewSubcategoryOption {
  key: string;
  categoryId: string;
  subcategoryId: string;
  categoryName: string;
  subcategoryName: string;
}

interface OverviewFilterStats {
  expenseCents: number;
  incomeCents: number;
  netCents: number;
  transactionCount: number;
}

interface OverviewOptionStats {
  accountIds: Map<string, OverviewFilterStats>;
  categoryIds: Map<string, OverviewFilterStats>;
  current: OverviewFilterStats;
  monthKeys: Map<string, OverviewFilterStats>;
  subcategoryKeys: Map<string, OverviewFilterStats>;
  tags: Map<string, OverviewFilterStats>;
  yearKeys: Map<string, OverviewFilterStats>;
}

type OverviewFilterValueCatalog = Record<keyof OverviewFilters, string[]>;

interface OverviewFilterOption {
  label: string;
  stats?: OverviewFilterStats;
  value: string;
}

interface OverviewOptionScope {
  yearKeys: string[];
  monthKeys: string[];
  accountIds: string[];
  allValues: OverviewFilterValueCatalog;
  categoryIds: Set<string>;
  subcategories: OverviewSubcategoryOption[];
  tags: string[];
  stats: OverviewOptionStats;
}

type AccountDeleteMode = "transfer" | "delete";
type CategoryDeleteMode = "transfer" | "clear";

interface AccountSettingsRow {
  accountId: string;
  balanceCents: number;
  expenseCents: number;
  incomeCents: number;
  initialBalanceCents: number;
  lastTransactionDate?: string;
  transactionCount: number;
}

interface TransactionEditDraft {
  accountId: string;
  amountValue: string;
  beneficiary: string;
  categoryId: string;
  customFields: Record<string, string>;
  date: string;
  description: string;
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

interface CustomFieldDraft {
  label: string;
  type: CategoryCustomFieldType;
  unit: string;
  required: boolean;
}

interface TagSettingsRow {
  categoryCount: number;
  categoryNames: string[];
  lastTransactionDate?: string;
  netCents: number;
  tag: string;
  transactionCount: number;
}

const euroFormatter = new Intl.NumberFormat("fr-BE", {
  style: "currency",
  currency: "EUR",
  signDisplay: "always",
});

const compactEuroFormatter = new Intl.NumberFormat("fr-BE", {
  currency: "EUR",
  maximumFractionDigits: 0,
  signDisplay: "exceptZero",
  style: "currency",
});

const percentFormatter = new Intl.NumberFormat("fr-BE", {
  maximumFractionDigits: 1,
  style: "percent",
});

const TRANSACTION_PAGE_SIZE = 50;
const OVERVIEW_LEDGER_MIN_TABLE_HEIGHT_PX = 1240;
const GRAPH_AXIS_WIDTH_PX = 58;
const GRAPH_DAY_STEP_WIDTH = 29;
const GRAPH_LINE_CHART_HEIGHT = 184;
const GRAPH_LINE_CHART_PADDING = 12;
const GRAPH_LINE_CHART_TOP_OFFSET = 14;
const GRAPH_CATEGORY_DETAIL_MIN_WIDTH_PX = 320;
const GRAPH_CATEGORY_DETAIL_COLUMN_WIDTH_PX = 230;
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
const FILTER_NONE_VALUE = "__budget_filter_none__";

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
  const [dataTransferMessage, setDataTransferMessage] = useState("");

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
  const graphCategoryReport = useMemo(
    () =>
      buildExpenseReport(overviewTransactions, categories, {
        excludeTransferCategoryIds: excludeTransfers ? ["transfert"] : [],
      }),
    [categories, excludeTransfers, overviewTransactions],
  );
  const overviewTrendTransactions = useMemo(
    () =>
      filterOverviewTransactions(budgetTransactions, {
        ...overviewFilters,
        monthKeys: isNoFilterSelection(overviewFilters.monthKeys)
          ? overviewFilters.monthKeys
          : [],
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
    () => buildCategoryBalanceAlerts(budgetTransactions, categories),
    [budgetTransactions, categories],
  );
  const overviewCategoryBalanceAlerts = useMemo(
    () => buildCategoryBalanceAlerts(overviewTransactions, categories),
    [categories, overviewTransactions],
  );
  const managementSummary = useMemo(
    () =>
      buildBudgetManagementSummary(overviewTrendTransactions, categories, {
        availableMonthKeys: availableMonths,
        selectedMonthKeys: overviewFilters.monthKeys,
        excludeCategoryIds: excludeTransfers ? ["transfert"] : [],
      }),
    [availableMonths, categories, excludeTransfers, overviewFilters.monthKeys, overviewTrendTransactions],
  );

  useEffect(() => {
    saveClassificationMemory(importState.memoryEntries);
  }, [importState.memoryEntries]);

  useEffect(() => {
    saveCategoryCatalog(categories);
  }, [categories]);

  useEffect(() => {
    saveBudgetTransactions(budgetTransactions);
  }, [budgetTransactions]);

  useEffect(() => {
    saveAccountBalanceChecks(accountBalanceChecks);
  }, [accountBalanceChecks]);

  useEffect(() => {
    saveInitialAccountBalances(initialAccountBalances);
  }, [initialAccountBalances]);

  useEffect(() => {
    saveTrackedAccounts(trackedAccounts);
  }, [trackedAccounts]);

  useEffect(() => {
    saveTagCatalog(manualTags);
  }, [manualTags]);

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

  function updateBudgetTransaction(nextTransaction: BudgetTransaction) {
    setBudgetTransactions((currentTransactions) =>
      currentTransactions.map((transaction) =>
        transaction.id === nextTransaction.id ? nextTransaction : transaction,
      ),
    );
  }

  function updateBudgetTransactions(nextTransactions: BudgetTransaction[]) {
    const nextTransactionById = new Map(
      nextTransactions.map((transaction) => [transaction.id, transaction]),
    );

    setBudgetTransactions((currentTransactions) =>
      currentTransactions.map(
        (transaction) => nextTransactionById.get(transaction.id) ?? transaction,
      ),
    );
  }

  function addBudgetTransaction(nextTransaction: BudgetTransaction) {
    setBudgetTransactions((currentTransactions) => [nextTransaction, ...currentTransactions]);
  }

  function deleteBudgetTransaction(transactionId: string) {
    setBudgetTransactions((currentTransactions) =>
      currentTransactions.filter((transaction) => transaction.id !== transactionId),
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

  function confirmImportRow(id: string) {
    setImportState((state) => {
      const rowToConfirm = state.rows.find((row) => row.id === id);
      if (!rowToConfirm || !rowToConfirm.classification.category.trim()) {
        return state;
      }

      const confirmed = confirmReviewDraft(
        {
          ...rowToConfirm,
          validationStatus: "pending_user_confirmation",
          isPersisted: false,
        },
        { confirmedByUser: true },
      );
      const learning = recordConfirmedClassification(confirmed, state.memoryEntries);

      return {
        memoryEntries: learning.memoryEntries,
        documents: state.documents,
        rows: state.rows.map((row) =>
          row.id === id
            ? {
                ...confirmed,
                rowStatus: "confirmed_by_user",
              }
            : row,
        ),
        lastLearning: makeLearningNotice(learning),
      };
    });
  }

  function rejectImportProposal(id: string) {
    setImportState((state) => ({
      ...state,
      rows: state.rows.map((row) =>
        row.id === id
          ? {
              ...row,
              classification: { category: "", tags: [] },
              validationStatus: "proposal_rejected",
              rowStatus: "proposal_rejected",
              suggestion: undefined,
            }
          : row,
      ),
    }));
  }

  function restoreImportSuggestion(id: string) {
    setImportState((state) => ({
      ...state,
      rows: state.rows.map((row) => {
        if (row.id !== id) {
          return row;
        }
        const suggestion = findClassificationSuggestion(row, state.memoryEntries);
        return {
          ...createReviewDraft(row, suggestion),
          rowStatus: "pending_user_confirmation",
        };
      }),
    }));
  }

  function resetImportMemory() {
    resetClassificationMemory();
    setImportState((state) => ({
      ...createInitialImportState(),
      documents: state.documents,
    }));
  }

  function addImportDocuments(files: FileList | null) {
    if (!files || files.length === 0) {
      return;
    }

    const now = new Date().toISOString();
    const documents = Array.from(files).map<ImportedDocument>((file, index) => ({
      id: `document-${Date.now()}-${index}`,
      name: file.name,
      kind: file.type || inferFileKind(file.name),
      sizeBytes: file.size,
      addedAt: now,
      status: "queued",
    }));

    setImportState((state) => ({
      ...state,
      documents: [...documents, ...state.documents],
    }));
  }

  function createCurrentUserDataBundle() {
    return createUserDataBundle({
      accountBalanceChecks,
      categories,
      classificationMemory: importState.memoryEntries,
      initialAccountBalances,
      tags: manualTags,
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
      `budgetapp-${new Date().toISOString().slice(0, 10)}.budgetapp.json`,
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
      saveUserDataBundle(bundle);
      setAccountBalanceChecks(bundle.accountBalanceChecks);
      setBudgetTransactions(bundle.transactions);
      setCategories(bundle.categories);
      setInitialAccountBalances(bundle.initialAccountBalances);
      setTrackedAccounts(bundle.trackedAccounts);
      setManualTags(bundle.tags);
      setImportState((state) => ({
        ...state,
        memoryEntries: bundle.classificationMemory,
        rows: buildReviewRows([], bundle.classificationMemory),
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
    const resetCatalog = loadCategoryCatalog(demoCategories);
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
        subcategories: [],
      },
    ]);
    setSelectedCategoryId(id);
    setNewCategoryName("");
  }

  function updateCategory(
    categoryId: string,
    patch: Partial<
      Pick<CategoryDefinition, "name" | "color" | "archived" | "balanceAlertEnabled" | "customFields">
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

  function updateSubcategory(
    categoryId: string,
    subcategoryId: string,
    patch: Partial<Pick<SubcategoryDefinition, "name" | "archived">>,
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
        <AccountBalanceStrip balances={accountBalances} onSelectAccount={openAccountTransactions} />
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
          availableOptions={overviewOptionScope}
          categories={categories}
          excludeTransfers={excludeTransfers}
          filters={overviewFilters}
          graphReport={graphReport}
          lockedDate={lockedGraphDate}
          onChangeFilters={setOverviewFilters}
          onChangeLockedDate={setLockedGraphDate}
          onResetFilters={() => setOverviewFilters(createDefaultOverviewFilters())}
          onToggleExcludeTransfers={setExcludeTransfers}
          report={graphCategoryReport}
        />
      ) : null}

      {activeView === "categories" ? (
        <CategoriesView
          accountRows={accountSettingsRows}
          categorySearch={categorySearch}
          categoryBalanceAlerts={categoryBalanceAlerts}
          categories={categories}
          customFieldDrafts={customFieldDrafts}
          managementSummary={managementSummary}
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
          onUpdateSubcategory={updateSubcategory}
          selectedCategoryId={selectedCategoryId}
          setCustomFieldDrafts={setCustomFieldDrafts}
          setSubcategoryDrafts={setSubcategoryDrafts}
          subcategoryDrafts={subcategoryDrafts}
          tagCatalog={tagCatalog}
          transactions={budgetTransactions}
        />
      ) : null}

      {activeView === "imports" ? (
        <ImportReviewView
          categories={categories}
          confirmedCount={confirmedImportCount}
          importState={importState}
          importedTransactionCount={budgetTransactions.length}
          onAddDocuments={addImportDocuments}
          onConfirm={confirmImportRow}
          onExportCsv={exportTransactionsCsv}
          onExportUserData={exportUserData}
          onExportXlsx={exportTransactionsXlsx}
          onImportUserData={importUserData}
          onReject={rejectImportProposal}
          onResetMemory={resetImportMemory}
          onRestore={restoreImportSuggestion}
          onSelect={setSelectedImportId}
          onUpdateClassification={updateClassification}
          pendingCount={pendingImportCount}
          selectedRow={selectedImportRow}
          tagCatalog={tagCatalog}
          transferMessage={dataTransferMessage}
        />
      ) : null}
    </main>
  );
}

function AccountBalanceStrip({
  balances,
  onSelectAccount,
}: {
  balances: AccountBalanceRow[];
  onSelectAccount: (accountId: string) => void;
}) {
  const totalBalance = balances.reduce((sum, balance) => sum + balance.balanceCents, 0);
  const maxFlow = Math.max(
    1,
    ...balances.map((balance) => Math.max(balance.incomeCents, balance.expenseCents)),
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
        <small>{formatCount(balances.length, "compte suivi", "comptes suivis")}</small>
      </article>
      {balances.map((balance) => (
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
          <div className="balance-flow" aria-hidden="true">
            <span style={{ width: `${Math.max((balance.incomeCents / maxFlow) * 100, 4)}%` }} />
            <span style={{ width: `${Math.max((balance.expenseCents / maxFlow) * 100, 4)}%` }} />
          </div>
          <small>
            {formatCount(balance.transactionCount, "mouvement")} ·{" "}
            {balance.balancePeriodLabel ? `base ${balance.balancePeriodLabel}` : "historique complet"} · dernier{" "}
            {balance.lastTransactionDate ? formatDate(balance.lastTransactionDate) : "n/a"}
          </small>
        </button>
      ))}
    </section>
  );
}

function OverviewView({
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
  managementSummary: BudgetManagementSummary;
  onAddTransaction: (nextTransaction: BudgetTransaction) => void;
  onChangeFilters: Dispatch<SetStateAction<OverviewFilters>>;
  onChangeTransactionSearch: (nextSearch: string) => void;
  onChangeTransactionSort: Dispatch<SetStateAction<TransactionSort>>;
  onDeleteTransaction: (transactionId: string) => void;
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
              <h2>Solde net par catégorie</h2>
            </div>
            <span className="section-note">Les remboursements et avances sont compensés dans le solde.</span>
          </div>
          <div className="category-report" ref={categoryReportRef}>
            {report.rows.length > 0 ? (
              report.rows.map((row) => (
                <article className="report-row" key={row.categoryId}>
                  <div className="report-row-main">
                    <span className="color-dot" style={{ backgroundColor: row.color }} />
                    <div>
                      <h3>{row.categoryName}</h3>
                      <p>
                        {formatCount(row.transactionCount, "mouvement")} ·{" "}
                        {percentFormatter.format(row.share)}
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

function GraphsView({
  availableOptions,
  categories,
  excludeTransfers,
  filters,
  graphReport,
  lockedDate,
  onChangeFilters,
  onChangeLockedDate,
  onResetFilters,
  onToggleExcludeTransfers,
  report,
}: {
  availableOptions: OverviewOptionScope;
  categories: CategoryDefinition[];
  excludeTransfers: boolean;
  filters: OverviewFilters;
  graphReport: BudgetGraphReport;
  lockedDate?: string;
  onChangeFilters: Dispatch<SetStateAction<OverviewFilters>>;
  onChangeLockedDate: (date: string | undefined) => void;
  onResetFilters: () => void;
  onToggleExcludeTransfers: (nextValue: boolean) => void;
  report: ExpenseReport;
}) {
  return (
    <section className="view-stack graphs-view">
      <div className="overview-control-strip">
        <label className="toggle-line fancy-toggle">
          <input
            checked={excludeTransfers}
            onChange={(event) => onToggleExcludeTransfers(event.target.checked)}
            type="checkbox"
          />
          <span>Exclure les transferts des analyses par catégorie</span>
        </label>
      </div>

      <OverviewFilterPanel
        availableOptions={availableOptions}
        categories={categories}
        filters={filters}
        headingTitle="Périmètre commun"
        onChangeFilters={onChangeFilters}
        onResetFilters={onResetFilters}
        report={report}
      />

      <div className="graph-metric-grid">
        <MetricCard label="Mouvements nets" value={formatAmount(graphReport.totalNetCents)} />
        <MetricCard label="Moyenne mensuelle" value={formatAmount(graphReport.averageMonthlyNetCents)} />
        <MetricCard label="Moyenne/jour" value={formatAmount(graphReport.averageDailyNetCents)} />
        <MetricCard label="Transactions" value={formatNumber(graphReport.transactionCount)} />
      </div>

      <section className="report-section graph-timeline-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Chronologie</p>
            <h2>Rythme mensuel du solde</h2>
          </div>
          <span className="section-note">
            {formatCount(graphReport.monthKeys.length, "mois")} ·{" "}
            {formatCount(graphReport.transactionCount, "transaction")}
          </span>
        </div>

        <DailyExpenseTimeline
          lockedDate={lockedDate}
          onChangeLockedDate={onChangeLockedDate}
          report={graphReport}
        />
      </section>

      <div className="graph-table-grid">
        <MonthlyComparisonTable report={graphReport} />
        <CategoryMonthMatrix report={graphReport} />
      </div>
    </section>
  );
}

function DailyExpenseTimeline({
  lockedDate,
  onChangeLockedDate,
  report,
}: {
  lockedDate?: string;
  onChangeLockedDate: (date: string | undefined) => void;
  report: BudgetGraphReport;
}) {
  const [hoveredPointDate, setHoveredPointDate] = useState<string | undefined>();
  const lockedDayOfMonth = lockedDate ? Number(lockedDate.slice(8, 10)) : undefined;
  const selectedPoint = useMemo(() => {
    const matchingPoint = report.dailyPoints.find((point) => point.date === hoveredPointDate);
    return matchingPoint ?? getDefaultGraphMonthPoint(report.dailyPoints);
  }, [report.dailyPoints, hoveredPointDate]);

  useEffect(() => {
    if (
      hoveredPointDate &&
      !report.dailyPoints.some((point) => point.date === hoveredPointDate)
    ) {
      setHoveredPointDate(undefined);
    }
  }, [report.dailyPoints, hoveredPointDate]);

  useEffect(() => {
    if (
      lockedDate !== undefined &&
      !report.dailyPoints.some((point) => point.date === lockedDate)
    ) {
      onChangeLockedDate(undefined);
    }
  }, [lockedDate, onChangeLockedDate, report.dailyPoints]);

  if (report.monthSummaries.length === 0) {
    return (
      <p className="quiet-management-state">
        Aucune donnée à afficher pour le périmètre sélectionné.
      </p>
    );
  }

  const dailyPointsByMonth = groupGraphDailyPointsByMonth(report.dailyPoints);
  const categorySeries = buildGraphExpenseCategorySeries(report.dailyPoints);
  const detailedExpenseCents = categorySeries.reduce(
    (total, series) => total + series.totalExpenseCents,
    0,
  );
  const graphScaleMaxCents = getSignedGraphScaleMaxCents(
    Math.max(report.maxAccountBalanceAbsCents, report.maxDailyMovementAbsCents),
  );
  const graphScaleTicks = getSignedGraphScaleTicks(graphScaleMaxCents);
  const maxDayColumnCount = Math.max(
    ...report.monthSummaries.map((month) => month.dayCount),
    1,
  );
  const selectedDate = selectedPoint?.date;
  const selectedPointsByMonth = new Map<string, GraphDailyPoint | undefined>(
    report.monthSummaries.map((month): [string, GraphDailyPoint | undefined] => {
      const dailyPoints = dailyPointsByMonth.get(month.monthKey) ?? [];
      return [
        month.monthKey,
        getGraphSelectedPointForMonth(dailyPoints, selectedPoint, lockedDayOfMonth),
      ];
    }),
  );
  const maxExpenseCategoryCount = Math.max(
    0,
    ...report.dailyPoints.map((point) => getGraphExpenseCategoryCount(point)),
  );
  const categoryColumnCount = getGraphCategoryColumnCount(maxExpenseCategoryCount);
  const detailColumnWidth = getGraphCategoryDetailWidthPx(categoryColumnCount);

  function previewPoint(point: GraphDailyPoint) {
    if (lockedDayOfMonth === undefined) {
      setHoveredPointDate(point.date);
    }
  }

  function lockPoint(point: GraphDailyPoint) {
    onChangeLockedDate(point.date);
    setHoveredPointDate(point.date);
  }

  return (
    <>
      <GraphSeriesLegend
        categorySeries={categorySeries}
        lockedDayOfMonth={lockedDayOfMonth}
        onClearLockedDay={() => onChangeLockedDate(undefined)}
        totalExpenseCents={detailedExpenseCents}
      />
      <div className="graph-scroll-shell" aria-label="Rythme mensuel du solde par mois">
        <div className="graph-timeline">
          {report.monthSummaries.map((month) => {
            const dailyPoints = dailyPointsByMonth.get(month.monthKey) ?? [];
            const monthSelectedPoint = selectedPointsByMonth.get(month.monthKey);
            const chartWidth = Math.max(maxDayColumnCount * GRAPH_DAY_STEP_WIDTH, 1);
            const dayColumnTemplate = `repeat(${maxDayColumnCount}, ${GRAPH_DAY_STEP_WIDTH}px)`;
            const chartPoints = dailyPoints.map((point, index) => ({
              ...point,
              x: index * GRAPH_DAY_STEP_WIDTH + GRAPH_DAY_STEP_WIDTH / 2,
            }));
            const accountBalancePolylinePoints = chartPoints
              .map(
                (point) =>
                  `${point.x},${getSignedGraphLineY(point.accountBalanceCents, graphScaleMaxCents)}`,
              )
              .join(" ");
            const zeroY = getSignedGraphLineY(0, graphScaleMaxCents);

            return (
              <article className="graph-month-group" key={month.monthKey}>
                <header className="graph-month-header">
                  <div>
                    <h3>{formatMonthLabel(month.monthKey)}</h3>
                    <span>
                      vs moyenne {formatSignedAmount(month.deltaAverageNetCents)} ·{" "}
                      {formatNumber(month.activeDayCount)}/{formatNumber(month.dayCount)} jours actifs
                    </span>
                  </div>
                  <div className="graph-month-total">
                    <small>Mouvement net du mois</small>
                    <strong className={getSignedAmountToneClass(month.netCents)}>
                      {formatAmount(month.netCents)}
                    </strong>
                  </div>
                </header>

                <div
                  className="graph-month-body"
                  style={
                    {
                      "--graph-detail-width": `${detailColumnWidth}px`,
                    } as CSSProperties
                  }
                >
                  <GraphInlineDayDetailPanel
                    categoryColumnCount={categoryColumnCount}
                    lockedDayOfMonth={lockedDayOfMonth}
                    monthLabel={formatMonthLabel(month.monthKey)}
                    point={monthSelectedPoint}
                  />

                  <div className="graph-chart-column">
                    <GraphPointSummaryStrip
                      lockedDayOfMonth={lockedDayOfMonth}
                      point={monthSelectedPoint}
                    />

                    <div
                      className="graph-day-grid"
                      style={
                        {
                          "--graph-axis-width": `${GRAPH_AXIS_WIDTH_PX}px`,
                          gridTemplateColumns: `${GRAPH_AXIS_WIDTH_PX}px ${dayColumnTemplate}`,
                        } as CSSProperties
                      }
                    >
                    <div className="graph-axis-spacer" aria-hidden="true">
                      {graphScaleTicks.map((tick) => (
                        <span
                          className="graph-axis-label"
                          key={tick}
                          style={{
                            top: `${
                              GRAPH_LINE_CHART_TOP_OFFSET +
                              getSignedGraphLineY(tick, graphScaleMaxCents)
                            }px`,
                          }}
                        >
                          {formatCompactAmount(tick)}
                        </span>
                      ))}
                    </div>
                    <div className="graph-scale-layer" aria-hidden="true">
                      {graphScaleTicks.map((tick) => (
                        <span
                          className="graph-scale-tick"
                          key={tick}
                          style={{
                            top: `${
                              GRAPH_LINE_CHART_TOP_OFFSET +
                              getSignedGraphLineY(tick, graphScaleMaxCents)
                            }px`,
                          }}
                        />
                      ))}
                    </div>
                    <div
                      className="graph-weekend-layer"
                      style={{ gridTemplateColumns: dayColumnTemplate } as CSSProperties}
                      aria-hidden="true"
                    >
                      {Array.from({ length: maxDayColumnCount }, (_, index) => {
                        const point = dailyPoints[index];
                        return (
                          <span
                            className={point && isWeekendDate(point.date) ? "is-weekend" : ""}
                            key={`${month.monthKey}-weekend-${index}`}
                          />
                        );
                      })}
                    </div>
                    <svg
                      aria-label={`Solde des comptes et mouvements quotidiens pour ${formatMonthLabel(
                        month.monthKey,
                      )}`}
                      className="graph-line-svg"
                      preserveAspectRatio="none"
                      role="img"
                      viewBox={`0 0 ${chartWidth} ${GRAPH_LINE_CHART_HEIGHT}`}
                    >
                      <line
                        className="graph-zero-line-svg"
                        x1={0}
                        x2={chartWidth}
                        y1={zeroY}
                        y2={zeroY}
                      />
                      {chartPoints.map((point) =>
                        point.dailyMovementCents !== 0 ? (
                          <line
                            className={`graph-daily-movement-bar ${
                              point.dailyMovementCents > 0 ? "is-positive" : "is-negative"
                            }`}
                            key={`${point.date}-daily-movement`}
                            x1={point.x}
                            x2={point.x}
                            y1={zeroY}
                            y2={getSignedGraphLineY(point.dailyMovementCents, graphScaleMaxCents)}
                          />
                        ) : null,
                      )}
                      {accountBalancePolylinePoints ? (
                        <polyline className="graph-line-path graph-total-line-path" points={accountBalancePolylinePoints} />
                      ) : null}
                      {chartPoints.map((point) => (
                        <circle
                          className={`graph-line-point ${point.dailyMovementCents !== 0 ? "has-movement" : ""} ${
                            isGraphPointSelected(point, selectedDate, lockedDayOfMonth) ? "is-selected" : ""
                          }`}
                          cx={point.x}
                          cy={getSignedGraphLineY(point.accountBalanceCents, graphScaleMaxCents)}
                          key={point.date}
                          r={point.dailyMovementCents !== 0 ? 3.8 : 2.3}
                        />
                      ))}
                    </svg>
                    {dailyPoints.map((point) => {
                      const isWeekend = isWeekendDate(point.date);
                      const title = `${formatDate(point.date)} · mouvement du jour ${formatAmount(
                        point.dailyMovementCents,
                      )} · solde des comptes ${formatAmount(point.accountBalanceCents)} · ${formatCount(
                        point.transactionCount,
                        "transaction",
                      )}`;

                      return (
                        <button
                          aria-pressed={isGraphPointSelected(point, selectedDate, lockedDayOfMonth)}
                          aria-label={title}
                          className={`graph-day ${point.dailyMovementCents !== 0 ? "has-movement" : ""} ${
                            isWeekend ? "is-weekend" : ""
                          } ${isGraphPointSelected(point, selectedDate, lockedDayOfMonth) ? "is-selected" : ""}`}
                          key={point.date}
                          onClick={() => lockPoint(point)}
                          onFocus={() => previewPoint(point)}
                          onMouseEnter={() => previewPoint(point)}
                          onMouseMove={() => previewPoint(point)}
                          onPointerEnter={() => previewPoint(point)}
                          type="button"
                        >
                          <span className="graph-day-label">{point.dayOfMonth}</span>
                        </button>
                      );
                    })}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </>
  );
}

function GraphSeriesLegend({
  categorySeries,
  lockedDayOfMonth,
  onClearLockedDay,
  totalExpenseCents,
}: {
  categorySeries: GraphExpenseSeries[];
  lockedDayOfMonth?: number;
  onClearLockedDay: () => void;
  totalExpenseCents: number;
}) {
  const visibleCategorySeries = categorySeries.slice(0, 8);
  const hiddenCategoryCount = Math.max(0, categorySeries.length - visibleCategorySeries.length);

  return (
    <div className="graph-legend-panel">
      <div className="graph-reading-legend" aria-label="Légende du graphe">
        <span className="graph-reading-legend-item">
          <span className="graph-legend-mark account-balance" />
          <span>Solde total des comptes</span>
        </span>
        <span className="graph-reading-legend-item">
          <span className="graph-legend-mark movement-positive" />
          <span>Mouvement du jour positif</span>
        </span>
        <span className="graph-reading-legend-item">
          <span className="graph-legend-mark movement-negative" />
          <span>Mouvement du jour négatif</span>
        </span>
        <span className="graph-reading-legend-item">
          <span className="graph-legend-mark zero" />
          <span>Ligne zéro</span>
        </span>
        <span className="graph-reading-legend-item">
          <span className="graph-legend-mark weekend" />
          <span>Week-end</span>
        </span>
        {lockedDayOfMonth !== undefined ? (
          <button className="graph-day-lock-button" onClick={onClearLockedDay} type="button">
            Jour {formatNumber(lockedDayOfMonth)} verrouillé · déverrouiller
          </button>
        ) : (
          <span className="graph-reading-legend-item is-muted">Clic sur un jour = verrouiller</span>
        )}
      </div>

      <p className="graph-math-note">
        <strong>Mouvement du jour</strong> = entrées + sorties du jour. <strong>Solde des comptes</strong> =
        solde de la veille + mouvement du jour, sur tout l'historique des comptes sélectionnés. Les lignes
        « Début » servent de soldes d'ouverture et ne sont pas comptées comme mouvements.
      </p>

      <div className="graph-series-legend" aria-label="Dépenses par catégorie dans le périmètre">
        <span className="graph-series-legend-item is-total">
          <span className="graph-series-line-swatch" />
          <span>Dépenses détaillées</span>
          <small>{formatAmount(-totalExpenseCents)}</small>
        </span>
        {visibleCategorySeries.map((series) => (
          <span className="graph-series-legend-item" key={series.categoryId}>
            <span className="graph-series-line-swatch" style={{ backgroundColor: series.color }} />
            <span>{series.categoryName}</span>
            <small>{formatAmount(-series.totalExpenseCents)}</small>
          </span>
        ))}
        {hiddenCategoryCount > 0 ? (
          <span className="graph-series-legend-item is-muted">
            + {formatCount(hiddenCategoryCount, "catégorie")}
          </span>
        ) : null}
      </div>
    </div>
  );
}

function GraphPointSummaryStrip({
  lockedDayOfMonth,
  point,
}: {
  lockedDayOfMonth?: number;
  point?: GraphDailyPoint;
}) {
  if (!point) {
    return (
      <div className="graph-point-summary-strip is-empty" aria-live="polite">
        <strong>
          {lockedDayOfMonth === undefined
            ? "Survolez un jour"
            : `Jour ${formatNumber(lockedDayOfMonth)} absent ce mois`}
        </strong>
      </div>
    );
  }

  return (
    <div className="graph-point-summary-strip" aria-live="polite">
      <span>
        <small>Date</small>
        <strong>{formatDate(point.date)}</strong>
      </span>
      <span>
        <small>Mouvement du jour</small>
        <strong className={getSignedAmountToneClass(point.dailyMovementCents)}>
          {formatAmount(point.dailyMovementCents)}
        </strong>
      </span>
      <span>
        <small>Solde des comptes</small>
        <strong className={getSignedAmountToneClass(point.accountBalanceCents)}>
          {formatAmount(point.accountBalanceCents)}
        </strong>
      </span>
      <span className="graph-transaction-count">
        <small>{formatCount(point.transactionCount, "transaction")}</small>
      </span>
    </div>
  );
}

function GraphInlineDayDetailPanel({
  categoryColumnCount,
  lockedDayOfMonth,
  monthLabel,
  point,
}: {
  categoryColumnCount: number;
  lockedDayOfMonth?: number;
  monthLabel: string;
  point?: GraphDailyPoint;
}) {
  const categoryColumnStyle = {
    "--graph-category-column-count": categoryColumnCount,
  } as CSSProperties;

  if (!point) {
    return (
      <section className="graph-inline-detail-panel" style={categoryColumnStyle}>
        <header className="graph-inline-detail-header">
          <div className="graph-inline-detail-title">
            <span>{monthLabel}</span>
            <h3>Dépenses du jour</h3>
          </div>
          <span>Aucune date</span>
        </header>
        <p className="quiet-management-state">
          {lockedDayOfMonth === undefined
            ? "Survolez un jour."
            : `Pas de jour ${formatNumber(lockedDayOfMonth)} pour ce mois.`}
        </p>
      </section>
    );
  }

  const expenseCategories = getGraphExpenseCategories(point);

  return (
    <section className="graph-inline-detail-panel" style={categoryColumnStyle} aria-live="polite">
      <header className="graph-inline-detail-header">
        <div className="graph-inline-detail-title">
          <span>{monthLabel}</span>
          <h3>Dépenses du jour</h3>
        </div>
        <span>{formatCount(expenseCategories.length, "catégorie")}</span>
      </header>

      <div className="graph-inline-detail-content">
        <div className="graph-inline-detail-block">
          {expenseCategories.length > 0 ? (
            <div className="graph-detail-category-list">
              {expenseCategories.map((category) => {
                const expenseAmountCents = -category.expenseCents;
                const share =
                  point.expenseCents > 0 ? category.expenseCents / point.expenseCents : 0;

                return (
                  <article className="graph-detail-category-row" key={category.categoryId}>
                    <div className="graph-detail-category-main">
                      <span className="graph-tooltip-label">
                        <span className="color-dot" style={{ backgroundColor: category.color }} />
                        {category.categoryName}
                      </span>
                      <strong className={getSignedAmountToneClass(expenseAmountCents)}>
                        {formatAmount(expenseAmountCents)}
                      </strong>
                    </div>
                    <div className="graph-detail-category-bar" aria-hidden="true">
                      <span
                        style={{
                          backgroundColor: category.color,
                          width: `${Math.max(share * 100, 2)}%`,
                        }}
                      />
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <p className="quiet-management-state">Aucune dépense catégorisée.</p>
          )}
        </div>

      </div>
    </section>
  );
}

function MonthlyComparisonTable({ report }: { report: BudgetGraphReport }) {
  return (
    <section className="report-section graph-table-section">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Comparatif</p>
          <h2>Synthèse mensuelle</h2>
        </div>
        <span className="section-note">Mouvements signés, rythme moyen et écarts.</span>
      </div>

      <div className="graph-table-scroll">
        <table className="dense-table graph-comparison-table">
          <thead>
            <tr>
              <th>Mois</th>
              <th className="right-header">Mouvement net</th>
              <th className="right-header">Moy./jour</th>
              <th className="right-header">Vs mois précédent</th>
              <th className="right-header">Vs moyenne</th>
              <th className="right-header">Jours actifs</th>
              <th className="right-header">Transactions</th>
            </tr>
          </thead>
          <tbody>
            {report.monthSummaries.length > 0 ? (
              report.monthSummaries.map((month) => (
                <tr key={month.monthKey}>
                  <th scope="row">{formatMonthLabel(month.monthKey)}</th>
                  <td className={`amount-cell ${getSignedAmountToneClass(month.netCents)}`}>
                    {formatAmount(month.netCents)}
                  </td>
                  <td className={`amount-cell ${getSignedAmountToneClass(Math.round(month.netCents / Math.max(month.dayCount, 1)))}`}>
                    {formatAmount(Math.round(month.netCents / Math.max(month.dayCount, 1)))}
                  </td>
                  <td
                    className={`amount-cell ${
                      month.deltaPreviousNetCents === undefined
                        ? ""
                        : getSignedAmountToneClass(month.deltaPreviousNetCents)
                    }`}
                  >
                    {month.deltaPreviousNetCents === undefined
                      ? "—"
                      : formatSignedAmount(month.deltaPreviousNetCents)}
                  </td>
                  <td className={`amount-cell ${getSignedAmountToneClass(month.deltaAverageNetCents)}`}>
                    {formatSignedAmount(month.deltaAverageNetCents)}
                  </td>
                  <td className="amount-cell">
                    {formatNumber(month.activeDayCount)}/{formatNumber(month.dayCount)}
                  </td>
                  <td className="amount-cell">{formatNumber(month.transactionCount)}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td className="empty-table-state" colSpan={7}>
                  Aucun mois à comparer pour ces filtres.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function CategoryMonthMatrix({ report }: { report: BudgetGraphReport }) {
  return (
    <section className="report-section graph-table-section">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Tableau croisé</p>
          <h2>Net par catégorie et par mois</h2>
        </div>
        <span className="section-note">Colonnes mois + moyenne + total.</span>
      </div>

      <div className="graph-table-scroll">
        <table className="dense-table graph-month-matrix">
          <thead>
            <tr>
              <th>Catégorie</th>
              {report.monthKeys.map((monthKey) => (
                <th className="right-header" key={monthKey}>
                  {formatShortMonthLabel(monthKey)}
                </th>
              ))}
              <th className="right-header">Moyenne</th>
              <th className="right-header">Total</th>
            </tr>
          </thead>
          <tbody>
            {report.categoryRows.length > 0 ? (
              report.categoryRows.map((row) => (
                <tr key={row.categoryId}>
                  <th scope="row">
                    <span className="graph-category-label">
                      <span className="color-dot" style={{ backgroundColor: row.color }} />
                      <span>
                        {row.categoryName}
                        <small>{formatCount(row.transactionCount, "transaction")}</small>
                      </span>
                    </span>
                  </th>
                  {row.monthNetCents.map((amountCents, index) => (
                    <td
                      className={`amount-cell ${getSignedAmountToneClass(amountCents)}`}
                      key={`${row.categoryId}-${report.monthKeys[index]}`}
                    >
                      {amountCents === 0 ? "—" : formatAmount(amountCents)}
                    </td>
                  ))}
                  <td className={`amount-cell ${getSignedAmountToneClass(row.averageNetCents)}`}>
                    {formatAmount(row.averageNetCents)}
                  </td>
                  <td className={`amount-cell ${getSignedAmountToneClass(row.totalNetCents)}`}>
                    {formatAmount(row.totalNetCents)}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td className="empty-table-state" colSpan={report.monthKeys.length + 3}>
                  Aucune catégorie à comparer pour ces filtres.
                </td>
              </tr>
            )}
          </tbody>
          {report.monthKeys.length > 0 ? (
            <tfoot>
              <tr>
                <th scope="row">Total net</th>
                {report.monthSummaries.map((month) => (
                  <td className={`amount-cell ${getSignedAmountToneClass(month.netCents)}`} key={month.monthKey}>
                    {formatAmount(month.netCents)}
                  </td>
                ))}
                <td className={`amount-cell ${getSignedAmountToneClass(report.averageMonthlyNetCents)}`}>
                  {formatAmount(report.averageMonthlyNetCents)}
                </td>
                <td className={`amount-cell ${getSignedAmountToneClass(report.totalNetCents)}`}>
                  {formatAmount(report.totalNetCents)}
                </td>
              </tr>
            </tfoot>
          ) : null}
        </table>
      </div>
    </section>
  );
}

function OverviewFilterPanel({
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
  const [isExpanded, setIsExpanded] = useState(false);
  const activeFilterCount = countOverviewFilters(filters);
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
          <button
            aria-label={`${isExpanded ? "Masquer" : "Afficher"} les filtres (${formatCount(activeFilterCount, "critère")})`}
            aria-expanded={isExpanded}
            className="compact-button filter-toggle-button"
            onClick={() => setIsExpanded((currentValue) => !currentValue)}
            type="button"
          >
            <SlidersHorizontal aria-hidden="true" size={16} />
            {isExpanded ? "Masquer" : "Afficher"}
            <span className="filter-count-badge">{activeFilterCount}</span>
          </button>
        </div>
      </div>

      {isExpanded ? (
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
      ) : (
        <p className="filter-collapsed-hint">
          {formatCount(activeFilterCount, "critère actif", "critères actifs")} · affiche les
          filtres pour modifier le périmètre.
        </p>
      )}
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

function OverviewManagementPanel({ summary }: { summary: BudgetManagementSummary }) {
  const hasPreviousComparison = summary.previousMonthCount > 0;
  const previousDeltaLabel =
    !hasPreviousComparison
      ? "pas de comparaison disponible"
      : `${formatSignedAmount(summary.previousDeltaCents)} vs ${summary.previousPeriodLabel}`;
  const recentAverageDetail =
    summary.recentAverageMonthCount === 0
      ? "pas assez d'historique disponible"
      : `${formatNumber(summary.recentAverageMonthCount)} ${pluralize(
          summary.recentAverageMonthCount,
          "dernier mois",
          "derniers mois",
        )} avant référence`;

  return (
    <section className="management-panel">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Pilotage</p>
          <h2>À surveiller pour gérer le mois</h2>
        </div>
        <span className="section-note">Sorties nettes · référence: {summary.referencePeriodLabel}</span>
      </div>

      <div className="management-grid">
        <ManagementCard
          label="Sorties nettes"
          value={formatAmount(-summary.currentExpenseCents)}
          detail={previousDeltaLabel}
          help="Total des catégories qui restent négatives après compensation des remboursements. Les transferts internes peuvent être exclus des analyses."
          tone={summary.previousDeltaCents > 0 ? "warning" : "good"}
        />
        <ManagementCard
          label="Période précédente"
          value={formatAmount(-summary.previousExpenseCents)}
          detail={hasPreviousComparison ? summary.previousPeriodLabel : "aucun mois précédent dans le fichier"}
          help="Même durée juste avant la période de référence. Exemple: si juillet est sélectionné, la période précédente est juin."
        />
        <ManagementCard
          label="Moyenne nette"
          value={formatAmount(-summary.recentAverageExpenseCents)}
          detail={recentAverageDetail}
          help="Moyenne des sorties nettes des derniers mois disponibles avant la période de référence."
        />
        <ManagementCard
          label="Prévision nette"
          value={formatAmount(-summary.forecastExpenseCents)}
          detail={summary.forecastMonthLabel}
          help="Estimation du prochain mois, calculée depuis le rythme récent et la même période l'an dernier quand elle existe."
          tone="forecast"
        />
      </div>

      <div className="management-alert-list">
        {summary.alerts.length > 0 ? (
          summary.alerts.map((alert) => (
            <article className={`management-alert-card alert-${alert.tone}`} key={alert.id}>
              <span
                className="management-alert-dot"
                style={{ backgroundColor: alert.categoryColor ?? undefined }}
              />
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
    setBatchError("");
    setDeleteConfirmationId(null);
    setEditDraft(null);
    setEditError("");
    setExpandedTransactionId(null);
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
      subcategoryId: editDraft.subcategoryId || undefined,
      tags: parseTagsInput(editDraft.tagsValue),
    };

    onUpdateTransaction(nextTransaction);
    setDeleteConfirmationId(null);
    setEditDraft(createTransactionEditDraft(nextTransaction));
    setEditError("");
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
              placeholder="Description, compte, catégorie, tag..."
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
        <MetricCard label="Solde net" value={formatAmount(totals.balanceCents)} />
        <MetricCard
          label={pluralize(transactions.length, "Mouvement", "Mouvements")}
          value={formatNumber(transactions.length)}
        />
      </div>

      {highlightedDate ? (
        <div className="graph-date-highlight-note" role="status">
          <CalendarDays aria-hidden="true" size={15} />
          <span>
            Jour verrouillÃ© : {formatDate(highlightedDate)} Â·{" "}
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
            <button className="secondary-button" onClick={clearTransactionSelection} type="button">
              Vider
            </button>
          ) : null}
        </div>
      </div>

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
                        <span className="category-pill">{transaction.categoryName}</span>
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
        <label>
          Catégorie
          <select
            onChange={(event) => onPatchDraft({ categoryId: event.target.value })}
            value={draft.categoryId}
          >
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Sous-catégorie
          <select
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
              placeholder="Description, catégorie, compte, tag..."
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
        <MetricCard label="Solde net" value={formatAmount(totals.balanceCents)} />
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

function AccountSettingsPanel({
  accountRows,
  newAccountName,
  onAddAccount,
  onChangeNewAccountName,
  onDeleteAccount,
  onRenameAccount,
  onUpdateInitialBalance,
}: {
  accountRows: AccountSettingsRow[];
  newAccountName: string;
  onAddAccount: () => void;
  onChangeNewAccountName: (name: string) => void;
  onDeleteAccount: (
    accountId: string,
    mode: AccountDeleteMode,
    targetAccountId?: string,
  ) => void;
  onRenameAccount: (accountId: string, nextAccountId: string) => void;
  onUpdateInitialBalance: (accountId: string, balanceCents: number) => void;
}) {
  const [accountDrafts, setAccountDrafts] = useState<Record<string, string>>({});
  const [initialBalanceDrafts, setInitialBalanceDrafts] = useState<Record<string, string>>({});
  const [deleteDraft, setDeleteDraft] = useState<{
    accountId: string;
    mode: AccountDeleteMode;
    targetAccountId: string;
  } | null>(null);
  const [accountError, setAccountError] = useState("");
  const accountIds = accountRows.map((row) => row.accountId);

  useEffect(() => {
    setAccountDrafts((currentDrafts) =>
      accountRows.reduce<Record<string, string>>((nextDrafts, row) => {
        nextDrafts[row.accountId] = currentDrafts[row.accountId] ?? row.accountId;
        return nextDrafts;
      }, {}),
    );
  }, [accountRows]);

  useEffect(() => {
    setInitialBalanceDrafts((currentDrafts) =>
      accountRows.reduce<Record<string, string>>((nextDrafts, row) => {
        nextDrafts[row.accountId] =
          currentDrafts[row.accountId] ?? formatAmountInputValue(row.initialBalanceCents);
        return nextDrafts;
      }, {}),
    );
  }, [accountRows]);

  function saveAccountName(accountId: string) {
    const nextName = (accountDrafts[accountId] ?? "").trim();
    const initialBalanceCents = parseAmountInputToCents(initialBalanceDrafts[accountId] ?? "");
    if (!nextName) {
      setAccountError("Le nom de la banque ne peut pas être vide.");
      return;
    }
    if (nextName !== accountId && accountIds.includes(nextName)) {
      setAccountError("Une banque avec ce nom existe déjà.");
      return;
    }
    if (initialBalanceCents === undefined) {
      setAccountError("La valeur initiale doit être un montant valide.");
      return;
    }

    onUpdateInitialBalance(accountId, initialBalanceCents);
    onRenameAccount(accountId, nextName);
    setAccountError("");
  }

  function openDelete(accountId: string) {
    const fallbackTarget = accountIds.find((candidate) => candidate !== accountId) ?? "";
    setDeleteDraft({
      accountId,
      mode: fallbackTarget ? "transfer" : "delete",
      targetAccountId: fallbackTarget,
    });
    setAccountError("");
  }

  function confirmDelete() {
    if (!deleteDraft) {
      return;
    }
    if (deleteDraft.mode === "transfer" && !deleteDraft.targetAccountId) {
      setAccountError("Choisis une banque de destination pour transférer les transactions.");
      return;
    }

    onDeleteAccount(deleteDraft.accountId, deleteDraft.mode, deleteDraft.targetAccountId);
    setDeleteDraft(null);
    setAccountError("");
  }

  return (
    <section className="settings-panel account-settings-panel">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Banques</p>
          <h2>Banques et valeurs initiales</h2>
        </div>
        <span className="section-note">
          Solde courant = valeur initiale + toutes les transactions du compte.
        </span>
      </div>

      <div className="account-add-row">
        <label>
          Nouvelle banque
          <input
            onChange={(event) => onChangeNewAccountName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                onAddAccount();
              }
            }}
            placeholder="Ex. Belfius, Revolut..."
            value={newAccountName}
          />
        </label>
        <button className="primary-button" onClick={onAddAccount} type="button">
          <FolderPlus aria-hidden="true" size={18} />
          Ajouter
        </button>
      </div>

      {accountError ? <p className="transaction-edit-error">{accountError}</p> : null}

      <div className="account-settings-list">
        {accountRows.map((row) => {
          const deleteOpen = deleteDraft?.accountId === row.accountId;
          const transferTargets = accountIds.filter((accountId) => accountId !== row.accountId);
          return (
            <article className="account-settings-row" key={row.accountId}>
              <div className="account-settings-main">
                <label>
                  Banque
                  <input
                    onChange={(event) =>
                      setAccountDrafts((currentDrafts) => ({
                        ...currentDrafts,
                        [row.accountId]: event.target.value,
                      }))
                    }
                    value={accountDrafts[row.accountId] ?? row.accountId}
                  />
                </label>
                <label>
                  Valeur initiale
                  <input
                    inputMode="decimal"
                    onChange={(event) =>
                      setInitialBalanceDrafts((currentDrafts) => ({
                        ...currentDrafts,
                        [row.accountId]: event.target.value,
                      }))
                    }
                    value={
                      initialBalanceDrafts[row.accountId] ??
                      formatAmountInputValue(row.initialBalanceCents)
                    }
                  />
                </label>
                <div className="account-settings-stats">
                  <span>{formatCount(row.transactionCount, "transaction")}</span>
                  <span>Solde courant : {formatAmount(row.balanceCents)}</span>
                  <span>
                    Dernière: {row.lastTransactionDate ? formatDate(row.lastTransactionDate) : "n/a"}
                  </span>
                </div>
                <div className="account-settings-actions">
                  <button
                    className="secondary-button"
                    disabled={
                      (accountDrafts[row.accountId] ?? row.accountId).trim() === row.accountId &&
                      parseAmountInputToCents(initialBalanceDrafts[row.accountId] ?? "") ===
                        row.initialBalanceCents
                    }
                    onClick={() => saveAccountName(row.accountId)}
                    type="button"
                  >
                    Enregistrer
                  </button>
                  <button
                    className="delete-transaction-button"
                    onClick={() => openDelete(row.accountId)}
                    type="button"
                  >
                    Supprimer
                  </button>
                </div>
              </div>

              {deleteOpen ? (
                <div className="account-delete-panel">
                  <strong>
                    Que faire {row.transactionCount === 1 ? "de la transaction" : "des transactions"} de{" "}
                    {row.accountId} ?
                  </strong>
                  <label className="radio-line">
                    <input
                      checked={deleteDraft.mode === "transfer"}
                      disabled={transferTargets.length === 0}
                      onChange={() =>
                        setDeleteDraft({
                          ...deleteDraft,
                          mode: "transfer",
                          targetAccountId: transferTargets[0] ?? "",
                        })
                      }
                      type="radio"
                    />
                    Transférer vers une autre banque
                  </label>
                  {deleteDraft.mode === "transfer" ? (
                    <label>
                      Banque de destination
                      <select
                        onChange={(event) =>
                          setDeleteDraft({ ...deleteDraft, targetAccountId: event.target.value })
                        }
                        value={deleteDraft.targetAccountId}
                      >
                        {transferTargets.map((accountId) => (
                          <option key={accountId} value={accountId}>
                            {accountId}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : null}
                  <label className="radio-line danger">
                    <input
                      checked={deleteDraft.mode === "delete"}
                      onChange={() =>
                        setDeleteDraft({
                          ...deleteDraft,
                          mode: "delete",
                          targetAccountId: "",
                        })
                      }
                      type="radio"
                  />
                    Supprimer définitivement{" "}
                    {row.transactionCount === 1 ? "la transaction de cette banque" : "les transactions de cette banque"}
                  </label>
                  <div className="transaction-edit-actions">
                    <button
                      className="secondary-button"
                      onClick={() => setDeleteDraft(null)}
                      type="button"
                    >
                      Annuler
                    </button>
                    <button
                      className="delete-transaction-button"
                      onClick={confirmDelete}
                      type="button"
                    >
                      Valider la suppression
                    </button>
                  </div>
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
    </section>
  );
}

function CategoriesView({
  accountRows,
  categoryBalanceAlerts,
  categorySearch,
  categories,
  customFieldDrafts,
  managementSummary,
  newAccountName,
  newCategoryName,
  onAddAccount,
  onAddCategory,
  onAddCustomField,
  onAddSubcategory,
  onAddTag,
  onChangeNewAccountName,
  onChangeSearch,
  onChangeNewCategoryName,
  onDeleteAccount,
  onDeleteCategory,
  onDeleteTag,
  onRemoveCustomField,
  onRenameTag,
  onRenameAccount,
  onResetCategories,
  onSaveCategory,
  onSelectCategory,
  onUpdateCategory,
  onUpdateCustomField,
  onUpdateInitialBalance,
  onUpdateSubcategory,
  selectedCategoryId,
  setCustomFieldDrafts,
  setSubcategoryDrafts,
  subcategoryDrafts,
  tagCatalog,
  transactions,
}: {
  accountRows: AccountSettingsRow[];
  categoryBalanceAlerts: CategoryBalanceAlert[];
  categorySearch: string;
  categories: CategoryDefinition[];
  customFieldDrafts: Record<string, CustomFieldDraft>;
  managementSummary: BudgetManagementSummary;
  newAccountName: string;
  newCategoryName: string;
  onAddAccount: () => void;
  onAddCategory: () => void;
  onAddCustomField: (categoryId: string) => void;
  onAddSubcategory: (categoryId: string) => void;
  onAddTag: (tagName: string) => void;
  onChangeNewAccountName: (name: string) => void;
  onChangeSearch: (search: string) => void;
  onChangeNewCategoryName: (name: string) => void;
  onDeleteAccount: (
    accountId: string,
    mode: AccountDeleteMode,
    targetAccountId?: string,
  ) => void;
  onDeleteCategory: (
    categoryId: string,
    mode: CategoryDeleteMode,
    targetCategoryId?: string,
  ) => void;
  onDeleteTag: (tagName: string) => void;
  onRemoveCustomField: (categoryId: string, fieldId: string) => void;
  onRenameTag: (tagName: string, nextTagName: string) => void;
  onRenameAccount: (accountId: string, nextAccountId: string) => void;
  onResetCategories: () => void;
  onSaveCategory: (category: CategoryDefinition) => void;
  onSelectCategory: (categoryId: string) => void;
  onUpdateCategory: (
    categoryId: string,
    patch: Partial<
      Pick<CategoryDefinition, "name" | "color" | "archived" | "balanceAlertEnabled" | "customFields">
    >,
  ) => void;
  onUpdateCustomField: (
    categoryId: string,
    fieldId: string,
    patch: Partial<Pick<CategoryCustomFieldDefinition, "label" | "type" | "unit" | "required">>,
  ) => void;
  onUpdateInitialBalance: (accountId: string, balanceCents: number) => void;
  onUpdateSubcategory: (
    categoryId: string,
    subcategoryId: string,
    patch: Partial<Pick<SubcategoryDefinition, "name" | "archived">>,
  ) => void;
  selectedCategoryId: string;
  setCustomFieldDrafts: Dispatch<SetStateAction<Record<string, CustomFieldDraft>>>;
  setSubcategoryDrafts: Dispatch<SetStateAction<Record<string, string>>>;
  subcategoryDrafts: Record<string, string>;
  tagCatalog: string[];
  transactions: BudgetTransaction[];
}) {
  const [activeSettingsTab, setActiveSettingsTab] = useState<SettingsTab>("categories");
  const [isResetCategoriesOpen, setIsResetCategoriesOpen] = useState(false);
  const normalizedSearch = normalizeUiSearch(categorySearch);
  const filteredCategories = categories.filter((category) =>
    normalizeUiSearch(
      [
        category.name,
        category.subcategories.map((subcategory) => subcategory.name).join(" "),
        (category.customFields ?? []).map((field) => field.label).join(" "),
      ].join(" "),
    ).includes(normalizedSearch),
  );
  const selectedCategory =
    categories.find((category) => category.id === selectedCategoryId) ?? categories[0];
  const [categoryDraft, setCategoryDraft] = useState<CategoryDefinition | null>(() =>
    selectedCategory ? cloneCategoryDefinition(selectedCategory) : null,
  );
  const [categoryError, setCategoryError] = useState("");
  const [deleteDraft, setDeleteDraft] = useState<{
    categoryId: string;
    mode: CategoryDeleteMode;
    targetCategoryId: string;
  } | null>(null);
  const selectedCategoryAlert = selectedCategory
    ? categoryBalanceAlerts.find((alert) => alert.categoryId === selectedCategory.id)
    : undefined;
  const editedCategory = categoryDraft?.id === selectedCategory?.id ? categoryDraft : selectedCategory;
  const selectedCustomFields = editedCategory?.customFields ?? [];
  const selectedCustomFieldDraft = editedCategory
    ? customFieldDrafts[editedCategory.id] ?? defaultCustomFieldDraft
    : defaultCustomFieldDraft;
  const categoryTransactionCount = editedCategory
    ? transactions.filter((transaction) => transaction.categoryId === editedCategory.id).length
    : 0;
  const categoryTransferTargets = editedCategory
    ? categories.filter((category) => category.id !== editedCategory.id)
    : [];
  const categoryDeleteOpen = Boolean(
    editedCategory && deleteDraft?.categoryId === editedCategory.id,
  );
  const hasCategoryDraftChanges = Boolean(
    selectedCategory &&
      editedCategory &&
      !areCategoryDefinitionsEqual(selectedCategory, editedCategory),
  );

  useEffect(() => {
    setCategoryDraft(selectedCategory ? cloneCategoryDefinition(selectedCategory) : null);
    setCategoryError("");
    setDeleteDraft(null);
  }, [selectedCategory]);

  function patchCustomFieldDraft(categoryId: string, patch: Partial<CustomFieldDraft>) {
    setCustomFieldDrafts((currentDrafts) => ({
      ...currentDrafts,
      [categoryId]: {
        ...(currentDrafts[categoryId] ?? defaultCustomFieldDraft),
        ...patch,
      },
    }));
  }

  function patchCategoryDraft(patch: Partial<CategoryDefinition>) {
    setCategoryDraft((currentDraft) =>
      currentDraft ? { ...currentDraft, ...patch } : currentDraft,
    );
    setCategoryError("");
  }

  function patchDraftCustomField(
    fieldId: string,
    patch: Partial<Pick<CategoryCustomFieldDefinition, "label" | "type" | "unit" | "required">>,
  ) {
    setCategoryDraft((currentDraft) =>
      currentDraft
        ? {
            ...currentDraft,
            customFields: (currentDraft.customFields ?? []).map((field) =>
              field.id === fieldId
                ? {
                    ...field,
                    ...patch,
                    unit: patch.unit === "" ? undefined : patch.unit ?? field.unit,
                  }
                : field,
            ),
          }
        : currentDraft,
    );
    setCategoryError("");
  }

  function removeDraftCustomField(fieldId: string) {
    setCategoryDraft((currentDraft) =>
      currentDraft
        ? {
            ...currentDraft,
            customFields: (currentDraft.customFields ?? []).filter((field) => field.id !== fieldId),
          }
        : currentDraft,
    );
    setCategoryError("");
  }

  function addDraftCustomField(categoryId: string) {
    const draft = customFieldDrafts[categoryId] ?? defaultCustomFieldDraft;
    const trimmedLabel = draft.label.trim();
    if (!trimmedLabel) {
      return;
    }

    setCategoryDraft((currentDraft) => {
      if (!currentDraft) {
        return currentDraft;
      }

      const customFields = currentDraft.customFields ?? [];
      const fieldId = uniqueId(
        createCategoryId(trimmedLabel),
        customFields.map((field) => field.id),
      );
      return {
        ...currentDraft,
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
    });
    setCustomFieldDrafts((currentDrafts) => ({
      ...currentDrafts,
      [categoryId]: { ...defaultCustomFieldDraft },
    }));
    setCategoryError("");
  }

  function patchDraftSubcategory(
    subcategoryId: string,
    patch: Partial<Pick<SubcategoryDefinition, "name" | "archived">>,
  ) {
    setCategoryDraft((currentDraft) =>
      currentDraft
        ? {
            ...currentDraft,
            subcategories: currentDraft.subcategories.map((subcategory) =>
              subcategory.id === subcategoryId ? { ...subcategory, ...patch } : subcategory,
            ),
          }
        : currentDraft,
    );
    setCategoryError("");
  }

  function addDraftSubcategory(categoryId: string) {
    const trimmedName = (subcategoryDrafts[categoryId] ?? "").trim();
    if (!trimmedName) {
      return;
    }

    setCategoryDraft((currentDraft) => {
      if (!currentDraft) {
        return currentDraft;
      }

      const subcategoryId = uniqueId(
        createCategoryId(trimmedName),
        currentDraft.subcategories.map((subcategory) => subcategory.id),
      );
      return {
        ...currentDraft,
        subcategories: [
          ...currentDraft.subcategories,
          { id: subcategoryId, name: trimmedName, archived: false },
        ],
      };
    });
    setSubcategoryDrafts((currentDrafts) => ({ ...currentDrafts, [categoryId]: "" }));
    setCategoryError("");
  }

  function saveCategoryDraft() {
    if (!editedCategory) {
      return;
    }

    const normalizedCategory = normalizeCategoryForSave(editedCategory);
    if (!normalizedCategory.name) {
      setCategoryError("Le nom de la catégorie ne peut pas être vide.");
      return;
    }
    if (
      categories.some(
        (category) =>
          category.id !== normalizedCategory.id &&
          normalizeUiSearch(category.name) === normalizeUiSearch(normalizedCategory.name),
      )
    ) {
      setCategoryError("Une catégorie avec ce nom existe déjà.");
      return;
    }
    if (normalizedCategory.subcategories.some((subcategory) => !subcategory.name)) {
      setCategoryError("Toutes les sous-catégories doivent avoir un nom.");
      return;
    }
    if ((normalizedCategory.customFields ?? []).some((field) => !field.label)) {
      setCategoryError("Tous les champs personnalisés doivent avoir un libellé.");
      return;
    }

    onSaveCategory(normalizedCategory);
    setCategoryDraft(cloneCategoryDefinition(normalizedCategory));
    setCategoryError("");
  }

  function resetCategoryDraft() {
    setCategoryDraft(selectedCategory ? cloneCategoryDefinition(selectedCategory) : null);
    setCategoryError("");
    setDeleteDraft(null);
  }

  function openDeleteCategory() {
    if (!editedCategory) {
      return;
    }
    const fallbackTarget = categories.find((category) => category.id !== editedCategory.id)?.id ?? "";
    setDeleteDraft({
      categoryId: editedCategory.id,
      mode: fallbackTarget ? "transfer" : "clear",
      targetCategoryId: fallbackTarget,
    });
    setCategoryError("");
  }

  function confirmDeleteCategory() {
    if (!deleteDraft) {
      return;
    }
    if (deleteDraft.mode === "transfer" && !deleteDraft.targetCategoryId) {
      setCategoryError("Choisis une catégorie de destination ou sélectionne \"Aucune catégorie\".");
      return;
    }

    onDeleteCategory(
      deleteDraft.categoryId,
      deleteDraft.mode,
      deleteDraft.mode === "transfer" ? deleteDraft.targetCategoryId : undefined,
    );
    setDeleteDraft(null);
    setCategoryError("");
  }

  return (
    <section className="view-stack">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Paramétrage local</p>
          <h2>Paramètres</h2>
        </div>
        <button
          className="compact-button danger"
          onClick={() => setIsResetCategoriesOpen(true)}
          type="button"
        >
          <RotateCcw aria-hidden="true" size={16} />
          Réinitialiser les catégories
        </button>
      </div>

      {isResetCategoriesOpen ? (
        <div className="inline-confirmation-panel" role="alert">
          <div>
            <strong>Restaurer les catégories par défaut ?</strong>
            <p>Les catégories personnalisées seront remplacées. Les transactions restent intactes.</p>
          </div>
          <div className="inline-confirmation-actions">
            <button
              className="secondary-button"
              onClick={() => setIsResetCategoriesOpen(false)}
              type="button"
            >
              Annuler
            </button>
            <button
              className="delete-transaction-button"
              onClick={() => {
                onResetCategories();
                setIsResetCategoriesOpen(false);
              }}
              type="button"
            >
              Restaurer
            </button>
          </div>
        </div>
      ) : null}

      <div className="settings-tabs" role="tablist" aria-label="Sections des paramètres">
        <SettingsTabButton
          active={activeSettingsTab === "categories"}
          onClick={() => setActiveSettingsTab("categories")}
        >
          Catégories
        </SettingsTabButton>
        <SettingsTabButton
          active={activeSettingsTab === "accounts"}
          onClick={() => setActiveSettingsTab("accounts")}
        >
          Banques
        </SettingsTabButton>
        <SettingsTabButton
          active={activeSettingsTab === "alerts"}
          onClick={() => setActiveSettingsTab("alerts")}
        >
          Alertes
        </SettingsTabButton>
        <SettingsTabButton
          active={activeSettingsTab === "tags"}
          onClick={() => setActiveSettingsTab("tags")}
        >
          Tags
        </SettingsTabButton>
      </div>

      {activeSettingsTab === "accounts" ? (
        <AccountSettingsPanel
          accountRows={accountRows}
          newAccountName={newAccountName}
          onAddAccount={onAddAccount}
          onChangeNewAccountName={onChangeNewAccountName}
          onDeleteAccount={onDeleteAccount}
          onRenameAccount={onRenameAccount}
          onUpdateInitialBalance={onUpdateInitialBalance}
        />
      ) : null}

      {activeSettingsTab === "categories" ? (
        <>
      <div className="section-heading">
        <div>
          <p className="eyebrow">Classement</p>
          <h2>Catégories et sous-catégories</h2>
        </div>
      </div>

      <div className="category-toolbar">
        <label className="search-field">
          Recherche
          <span>
            <Search aria-hidden="true" size={17} />
            <input
              value={categorySearch}
              onChange={(event) => onChangeSearch(event.target.value)}
              placeholder="Catégorie ou sous-catégorie"
            />
          </span>
        </label>
        <label>
          Nouvelle catégorie
          <input
            value={newCategoryName}
            onChange={(event) => onChangeNewCategoryName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                onAddCategory();
              }
            }}
            placeholder="Ex. Santé, Vacances, Animaux..."
          />
        </label>
        <button className="primary-button" onClick={onAddCategory} type="button">
          <FolderPlus aria-hidden="true" size={18} />
          Ajouter
        </button>
      </div>

      <div className="category-management">
        <aside className="category-list-panel" aria-label="Liste des catégories">
          {filteredCategories.length > 0 ? (
            filteredCategories.map((category) => (
              <button
                className={`category-list-row ${selectedCategory?.id === category.id ? "is-selected" : ""}`}
                key={category.id}
                onClick={() => onSelectCategory(category.id)}
                type="button"
              >
                <span className="color-dot" style={{ backgroundColor: category.color }} />
                <span>
                  <strong>{category.name}</strong>
                  <small>
                    {formatCount(category.subcategories.length, "sous-cat.", "sous-cat.")} ·{" "}
                    {(category.customFields ?? []).length > 0
                      ? `${formatCount((category.customFields ?? []).length, "champ")} · `
                      : ""}
                    {category.archived ? "archivée" : "active"}
                    {category.balanceAlertEnabled ? " · solde 0" : ""}
                  </small>
                </span>
              </button>
            ))
          ) : (
            <p className="empty-panel-state">Aucune catégorie trouvée.</p>
          )}
        </aside>

        {editedCategory ? (
          <article className={`category-detail-panel ${editedCategory.archived ? "is-archived" : ""}`}>
            <div className="category-detail-header">
              <span className="color-dot large" style={{ backgroundColor: editedCategory.color }} />
              <div>
                <p className="eyebrow">Catégorie sélectionnée</p>
                <h3>{editedCategory.name || "Catégorie sans nom"}</h3>
              </div>
              <div className="category-detail-actions">
                <label className="checkbox-field">
                  <input
                    checked={editedCategory.archived}
                    onChange={(event) => patchCategoryDraft({ archived: event.target.checked })}
                    type="checkbox"
                  />
                  Archivée
                </label>
                <button
                  className="secondary-button"
                  disabled={!hasCategoryDraftChanges}
                  onClick={resetCategoryDraft}
                  type="button"
                >
                  Annuler
                </button>
                <button
                  className="primary-button"
                  disabled={!hasCategoryDraftChanges}
                  onClick={saveCategoryDraft}
                  type="button"
                >
                  Enregistrer
                </button>
                <button className="delete-transaction-button" onClick={openDeleteCategory} type="button">
                  Supprimer
                </button>
              </div>
            </div>

            {categoryError ? <p className="transaction-edit-error">{categoryError}</p> : null}

            <div className="category-preview-strip">
              <span style={{ backgroundColor: editedCategory.color }} />
              <strong>{editedCategory.name || "Catégorie sans nom"}</strong>
              <small>
                {formatCount(editedCategory.subcategories.length, "sous-catégorie")} ·{" "}
                {formatCount(selectedCustomFields.length, "champ")} ·{" "}
                {editedCategory.archived ? "archivée" : "active"} ·{" "}
                {formatCount(categoryTransactionCount, "transaction")}
              </small>
            </div>

            {categoryDeleteOpen && deleteDraft ? (
              <div className="category-delete-panel">
                <div>
                  <strong>Supprimer {editedCategory.name || "cette catégorie"} ?</strong>
                  <p>
                    {formatCount(categoryTransactionCount, "transaction")}{" "}
                    {pluralize(categoryTransactionCount, "utilise", "utilisent")} cette catégorie.
                    Choisis ce {pluralize(categoryTransactionCount, "qu'elle devient", "qu'elles deviennent")} avant de confirmer.
                  </p>
                </div>
                <label className="radio-line">
                  <input
                    checked={deleteDraft.mode === "transfer"}
                    disabled={categoryTransferTargets.length === 0}
                    onChange={() =>
                      setDeleteDraft({
                        ...deleteDraft,
                        mode: "transfer",
                        targetCategoryId: categoryTransferTargets[0]?.id ?? "",
                      })
                    }
                    type="radio"
                  />
                  Transférer vers une autre catégorie
                </label>
                {deleteDraft.mode === "transfer" ? (
                  <label>
                    Catégorie de destination
                    <select
                      onChange={(event) =>
                        setDeleteDraft({ ...deleteDraft, targetCategoryId: event.target.value })
                      }
                      value={deleteDraft.targetCategoryId}
                    >
                      {categoryTransferTargets.map((category) => (
                        <option key={category.id} value={category.id}>
                          {category.name}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}
                <label className="radio-line danger">
                  <input
                    checked={deleteDraft.mode === "clear"}
                    onChange={() =>
                      setDeleteDraft({
                        ...deleteDraft,
                        mode: "clear",
                        targetCategoryId: "",
                      })
                    }
                    type="radio"
                  />
                  Ne transférer nulle part, remettre{" "}
                  {pluralize(categoryTransactionCount, "cette transaction", "ces transactions")} en “Sans catégorie”
                </label>
                <div className="transaction-edit-actions">
                  <button
                    className="secondary-button"
                    onClick={() => setDeleteDraft(null)}
                    type="button"
                  >
                    Annuler
                  </button>
                  <button
                    className="delete-transaction-button"
                    onClick={confirmDeleteCategory}
                    type="button"
                  >
                    Valider la suppression
                  </button>
                </div>
              </div>
            ) : null}

            <div className="category-detail-grid">
              <label>
                Nom
                <input
                  value={editedCategory.name}
                  onChange={(event) => patchCategoryDraft({ name: event.target.value })}
                />
              </label>
              <label className="color-input">
                Couleur
                <input
                  type="color"
                  value={editedCategory.color}
                  onChange={(event) => patchCategoryDraft({ color: event.target.value })}
                />
              </label>
            </div>

            <div className={`balance-alert-setting ${selectedCategoryAlert ? "has-warning" : ""}`}>
              <label className="checkbox-field">
                <input
                  checked={Boolean(editedCategory.balanceAlertEnabled)}
                  onChange={(event) =>
                    patchCategoryDraft({ balanceAlertEnabled: event.target.checked })
                  }
                  type="checkbox"
                />
                Alerte si le total net n'est pas à 0
              </label>
              <small>
                {editedCategory.balanceAlertEnabled
                  ? selectedCategoryAlert
                    ? `Écart actuel: ${formatAmount(selectedCategoryAlert.balanceCents)}`
                    : "Équilibrée actuellement."
                  : "Aucune alerte de solde pour cette catégorie."}
                </small>
            </div>

            <section className="custom-field-panel">
              <div className="section-heading compact-heading">
                <div>
                  <p className="eyebrow">Données suivies</p>
                  <h3>Champs de transaction</h3>
                </div>
              </div>

              <div className="custom-field-list">
                {selectedCustomFields.length > 0 ? (
                  selectedCustomFields.map((field) => (
                    <div className="custom-field-editor" key={field.id}>
                      <label>
                        Libellé
                        <input
                          value={field.label}
                          onChange={(event) =>
                            patchDraftCustomField(field.id, {
                              label: event.target.value,
                            })
                          }
                        />
                      </label>
                      <label>
                        Type
                        <select
                          value={field.type}
                          onChange={(event) =>
                            patchDraftCustomField(field.id, {
                              type: event.target.value as CategoryCustomFieldType,
                            })
                          }
                        >
                          {customFieldTypeOptions.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Unité
                        <input
                          value={field.unit ?? ""}
                          onChange={(event) =>
                            patchDraftCustomField(field.id, {
                              unit: event.target.value,
                            })
                          }
                          placeholder="Ex. L, km, €/L"
                        />
                      </label>
                      <label className="checkbox-field compact">
                        <input
                          checked={Boolean(field.required)}
                          onChange={(event) =>
                            patchDraftCustomField(field.id, {
                              required: event.target.checked,
                            })
                          }
                          type="checkbox"
                        />
                        Requis
                      </label>
                      <button
                        aria-label={`Supprimer ${field.label}`}
                        className="secondary-button icon-only"
                        onClick={() => removeDraftCustomField(field.id)}
                        title="Supprimer"
                        type="button"
                      >
                        <X aria-hidden="true" size={16} />
                      </button>
                    </div>
                  ))
                ) : (
                  <p className="empty-panel-state">Aucun champ de suivi.</p>
                )}
              </div>

              <div className="add-custom-field-row">
                <input
                  value={selectedCustomFieldDraft.label}
                  onChange={(event) =>
                    patchCustomFieldDraft(editedCategory.id, { label: event.target.value })
                  }
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      addDraftCustomField(editedCategory.id);
                    }
                  }}
                  placeholder="Ex. Kilométrage compteur"
                />
                <select
                  value={selectedCustomFieldDraft.type}
                  onChange={(event) =>
                    patchCustomFieldDraft(editedCategory.id, {
                      type: event.target.value as CategoryCustomFieldType,
                    })
                  }
                >
                  {customFieldTypeOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <input
                  value={selectedCustomFieldDraft.unit}
                  onChange={(event) =>
                    patchCustomFieldDraft(editedCategory.id, { unit: event.target.value })
                  }
                  placeholder="Unité"
                />
                <label className="checkbox-field compact">
                  <input
                    checked={selectedCustomFieldDraft.required}
                    onChange={(event) =>
                      patchCustomFieldDraft(editedCategory.id, {
                        required: event.target.checked,
                      })
                    }
                    type="checkbox"
                  />
                  Requis
                </label>
                <button
                  className="secondary-button"
                  disabled={!selectedCustomFieldDraft.label.trim()}
                  onClick={() => addDraftCustomField(editedCategory.id)}
                  type="button"
                >
                  <FolderPlus aria-hidden="true" size={16} />
                  Ajouter
                </button>
              </div>
            </section>

            <section className="subcategory-panel">
              <div className="section-heading compact-heading">
                <div>
                  <p className="eyebrow">Classement fin</p>
                  <h3>Sous-catégories</h3>
                </div>
              </div>

              <div className="subcategory-list refined">
                {editedCategory.subcategories.map((subcategory) => (
                  <div className="subcategory-editor" key={subcategory.id}>
                    <input
                      value={subcategory.name}
                      onChange={(event) =>
                        patchDraftSubcategory(subcategory.id, {
                          name: event.target.value,
                        })
                      }
                    />
                    <label className="checkbox-field compact">
                      <input
                        checked={subcategory.archived}
                        onChange={(event) =>
                          patchDraftSubcategory(subcategory.id, {
                            archived: event.target.checked,
                          })
                        }
                        type="checkbox"
                      />
                      Archivée
                    </label>
                  </div>
                ))}
              </div>

              <div className="add-subcategory-row">
                <input
                  value={subcategoryDrafts[editedCategory.id] ?? ""}
                  onChange={(event) =>
                    setSubcategoryDrafts((currentDrafts) => ({
                      ...currentDrafts,
                      [editedCategory.id]: event.target.value,
                    }))
                  }
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      addDraftSubcategory(editedCategory.id);
                    }
                  }}
                  placeholder="Ajouter une sous-catégorie"
                />
                <button
                  className="secondary-button"
                  onClick={() => addDraftSubcategory(editedCategory.id)}
                  type="button"
                >
                  Ajouter
                </button>
              </div>
            </section>
          </article>
        ) : null}
      </div>

        </>
      ) : null}

      {activeSettingsTab === "alerts" ? (
        <AlertSettingsPanel
          accountRows={accountRows}
          categoryBalanceAlerts={categoryBalanceAlerts}
          categories={categories}
          managementSummary={managementSummary}
          onUpdateCategory={onUpdateCategory}
        />
      ) : null}

      {activeSettingsTab === "tags" ? (
        <TagSettingsPanel
          categories={categories}
          onAddTag={onAddTag}
          onDeleteTag={onDeleteTag}
          onRenameTag={onRenameTag}
          tagCatalog={tagCatalog}
          transactions={transactions}
        />
      ) : null}
    </section>
  );
}

function SettingsTabButton({
  active,
  children,
  onClick,
}: {
  active: boolean;
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      aria-selected={active}
      className={`settings-tab-button ${active ? "is-active" : ""}`}
      onClick={onClick}
      role="tab"
      type="button"
    >
      {children}
    </button>
  );
}

function AlertSettingsPanel({
  accountRows,
  categoryBalanceAlerts,
  categories,
  managementSummary,
  onUpdateCategory,
}: {
  accountRows: AccountSettingsRow[];
  categoryBalanceAlerts: CategoryBalanceAlert[];
  categories: CategoryDefinition[];
  managementSummary: BudgetManagementSummary;
  onUpdateCategory: (
    categoryId: string,
    patch: Partial<
      Pick<CategoryDefinition, "name" | "color" | "archived" | "balanceAlertEnabled" | "customFields">
    >,
  ) => void;
}) {
  const alertByCategoryId = new Map(
    categoryBalanceAlerts.map((alert) => [alert.categoryId, alert]),
  );
  const monitoredCategories = categories.filter((category) => category.balanceAlertEnabled);
  const negativeAccounts = accountRows.filter((account) => account.balanceCents < 0);
  const paceAlert = managementSummary.alerts.find((alert) => alert.id === "current-above-average");
  const seasonalAlerts = managementSummary.alerts.filter((alert) =>
    alert.id.startsWith("seasonal-"),
  );

  return (
    <section className="settings-panel alert-settings-panel">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Surveillance</p>
          <h2>Alertes</h2>
        </div>
        <span className="section-note">
          {formatCount(categoryBalanceAlerts.length, "alerte active", "alertes actives")}
        </span>
      </div>

      <div className="alert-overview-grid">
        <AlertStatusCard
          detail={formatCount(monitoredCategories.length, "catégorie surveillée", "catégories surveillées")}
          label="Solde net à zéro"
          status={
            categoryBalanceAlerts.length > 0
              ? formatCount(categoryBalanceAlerts.length, "écart")
              : "OK"
          }
          tone={categoryBalanceAlerts.length > 0 ? "warning" : "ok"}
        />
        <AlertStatusCard
          detail={managementSummary.referencePeriodLabel}
          label="Rythme des sorties"
          status={paceAlert ? "Alerte" : "OK"}
          tone={paceAlert ? "warning" : "ok"}
        />
        <AlertStatusCard
          detail={managementSummary.forecastMonthLabel}
          label="Échéances saisonnières"
          status={seasonalAlerts.length > 0 ? `${seasonalAlerts.length} à prévoir` : "OK"}
          tone={seasonalAlerts.length > 0 ? "info" : "ok"}
        />
        <AlertStatusCard
          detail={formatCount(accountRows.length, "compte suivi", "comptes suivis")}
          label="Soldes négatifs"
          status={negativeAccounts.length > 0 ? formatCount(negativeAccounts.length, "compte") : "OK"}
          tone={negativeAccounts.length > 0 ? "warning" : "ok"}
        />
      </div>

      <section className="watch-section">
        <div className="section-heading compact-heading">
          <div>
            <p className="eyebrow">Configurable</p>
            <h3>Catégories à solde net zéro</h3>
          </div>
        </div>
        <div className="category-watch-list">
          {categories
            .slice()
            .sort((left, right) => left.name.localeCompare(right.name, "fr-BE"))
            .map((category) => {
              const alert = alertByCategoryId.get(category.id);
              const enabled = Boolean(category.balanceAlertEnabled);
              return (
                <label
                  className={`category-watch-row ${enabled ? "is-enabled" : ""} ${alert ? "has-alert" : ""}`}
                  key={category.id}
                >
                  <input
                    checked={enabled}
                    onChange={(event) =>
                      onUpdateCategory(category.id, {
                        balanceAlertEnabled: event.target.checked,
                      })
                    }
                    type="checkbox"
                  />
                  <span className="color-dot" style={{ backgroundColor: category.color }} />
                  <span>
                    <strong>{category.name}</strong>
                    <small>
                      {enabled
                        ? alert
                          ? `Écart: ${formatAmount(alert.balanceCents)}`
                          : "Surveillée, équilibrée"
                        : "Non surveillée"}
                    </small>
                  </span>
                </label>
              );
            })}
        </div>
      </section>

      <section className="watch-section">
        <div className="section-heading compact-heading">
          <div>
            <p className="eyebrow">Automatique</p>
            <h3>Alertes de pilotage</h3>
          </div>
        </div>
        <div className="automatic-watch-grid">
          <article className={`watch-card ${paceAlert ? "tone-warning" : "tone-ok"}`}>
            <strong>Sorties nettes élevées</strong>
            <span>{paceAlert?.detail ?? "Rythme récent stable."}</span>
          </article>
          <article className={`watch-card ${seasonalAlerts.length > 0 ? "tone-info" : "tone-ok"}`}>
            <strong>Échéances saisonnières</strong>
            <span>
              {seasonalAlerts.length > 0
                ? seasonalAlerts.map((alert) => alert.title).join(" · ")
                : "Aucune échéance inhabituelle détectée."}
            </span>
          </article>
          <article className={`watch-card ${negativeAccounts.length > 0 ? "tone-warning" : "tone-ok"}`}>
            <strong>Comptes négatifs</strong>
            <span>
              {negativeAccounts.length > 0
                ? negativeAccounts
                    .map((account) => `${account.accountId}: ${formatAmount(account.balanceCents)}`)
                    .join(" · ")
                : "Aucun solde négatif."}
            </span>
          </article>
        </div>
      </section>
    </section>
  );
}

function AlertStatusCard({
  detail,
  label,
  status,
  tone,
}: {
  detail: string;
  label: string;
  status: string;
  tone: "info" | "ok" | "warning";
}) {
  return (
    <article className={`alert-status-card tone-${tone}`}>
      <span>{label}</span>
      <strong>{status}</strong>
      <small>{detail}</small>
    </article>
  );
}

function TagSettingsPanel({
  categories,
  onAddTag,
  onDeleteTag,
  onRenameTag,
  tagCatalog,
  transactions,
}: {
  categories: CategoryDefinition[];
  onAddTag: (tagName: string) => void;
  onDeleteTag: (tagName: string) => void;
  onRenameTag: (tagName: string, nextTagName: string) => void;
  tagCatalog: string[];
  transactions: BudgetTransaction[];
}) {
  const [deleteTagName, setDeleteTagName] = useState<string | null>(null);
  const [expandedCategoryTagName, setExpandedCategoryTagName] = useState<string | null>(null);
  const [newTagName, setNewTagName] = useState("");
  const [tagDrafts, setTagDrafts] = useState<Record<string, string>>({});
  const [tagError, setTagError] = useState("");
  const rows = useMemo(
    () => buildTagSettingsRows(transactions, categories, tagCatalog),
    [categories, tagCatalog, transactions],
  );

  function addTag() {
    const nextTagName = normalizeTagName(newTagName);
    const validationError = getTagValidationError(nextTagName, tagCatalog);
    if (validationError) {
      setTagError(validationError);
      return;
    }

    onAddTag(nextTagName);
    setNewTagName("");
    setTagError("");
  }

  function renameTag(tagName: string) {
    const nextTagName = normalizeTagName(tagDrafts[tagName] ?? tagName);
    const validationError = getTagValidationError(nextTagName, tagCatalog, tagName);
    if (validationError) {
      setTagError(validationError);
      return;
    }

    onRenameTag(tagName, nextTagName);
    setTagDrafts((currentDrafts) => {
      const { [tagName]: _removedDraft, ...nextDrafts } = currentDrafts;
      return nextDrafts;
    });
    setDeleteTagName(null);
    setTagError("");
  }

  function deleteTag(tagName: string) {
    onDeleteTag(tagName);
    setTagDrafts((currentDrafts) => {
      const { [tagName]: _removedDraft, ...nextDrafts } = currentDrafts;
      return nextDrafts;
    });
    setDeleteTagName(null);
    setTagError("");
  }

  return (
    <section className="settings-panel tag-settings-panel">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Classement transversal</p>
          <h2>Tags</h2>
        </div>
        <span className="section-note">{formatCount(rows.length, "tag disponible", "tags disponibles")}</span>
      </div>

      <div className="tag-add-row">
        <label>
          Nouveau tag
          <input
            onChange={(event) => {
              setNewTagName(event.target.value);
              setTagError("");
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                addTag();
              }
            }}
            placeholder="Ex. Remboursement, Fiscalité, Vacances..."
            value={newTagName}
          />
        </label>
        <button className="primary-button" onClick={addTag} type="button">
          <Plus aria-hidden="true" size={17} />
          Ajouter
        </button>
      </div>

      {tagError ? <p className="transaction-edit-error">{tagError}</p> : null}

      <div className="tag-management-list">
        {rows.length > 0 ? (
          rows.map((row) => {
            const draftValue = tagDrafts[row.tag] ?? row.tag;
            const hasDraftChanges = draftValue.trim() !== row.tag;
            const isCategoriesOpen = expandedCategoryTagName === row.tag;
            const isDeleteOpen = deleteTagName === row.tag;

            return (
              <article
                className={`tag-management-row ${row.transactionCount === 0 ? "is-catalog-only" : ""}`}
                key={row.tag}
              >
                <div className="tag-management-main">
                  <span className="tag-token">
                    <Tags aria-hidden="true" size={14} />
                  </span>
                  <div>
                    <strong>{row.tag}</strong>
                    <div className="tag-management-stats">
                      <span>{formatCount(row.transactionCount, "transaction")}</span>
                      <button
                        aria-expanded={isCategoriesOpen}
                        className="tag-stat-button"
                        disabled={row.categoryCount === 0}
                        onClick={() =>
                          setExpandedCategoryTagName((currentTagName) =>
                            currentTagName === row.tag ? null : row.tag,
                          )
                        }
                        type="button"
                      >
                        {formatCount(row.categoryCount, "catégorie")}
                      </button>
                      <span className={getSignedAmountToneClass(row.netCents)}>
                        {formatAmount(row.netCents)}
                      </span>
                      <span>
                        {row.lastTransactionDate
                          ? `Dernier ${formatDate(row.lastTransactionDate)}`
                          : "Catalogue uniquement"}
                      </span>
                    </div>
                  </div>
                </div>

                <label className="tag-rename-field">
                  Nom
                  <input
                    onChange={(event) => {
                      setTagDrafts((currentDrafts) => ({
                        ...currentDrafts,
                        [row.tag]: event.target.value,
                      }));
                      setTagError("");
                    }}
                    value={draftValue}
                  />
                </label>

                <div className="tag-management-actions">
                  <button
                    className="secondary-button"
                    disabled={!hasDraftChanges}
                    onClick={() => renameTag(row.tag)}
                    type="button"
                  >
                    Enregistrer
                  </button>
                  <button
                    className="delete-transaction-button"
                    onClick={() => setDeleteTagName(row.tag)}
                    type="button"
                  >
                    Supprimer
                  </button>
                </div>

                {isCategoriesOpen ? (
                  <div className="tag-category-panel">
                    <strong>Catégories concernées</strong>
                    <div>
                      {row.categoryNames.map((categoryName) => (
                        <span key={categoryName}>{categoryName}</span>
                      ))}
                    </div>
                  </div>
                ) : null}

                {isDeleteOpen ? (
                  <div className="tag-delete-panel">
                    <div>
                      <strong>Supprimer le tag {row.tag} ?</strong>
                      <p>
                        Il sera retiré de {formatCount(row.transactionCount, "transaction")}.
                      </p>
                    </div>
                    <div className="transaction-edit-actions">
                      <button
                        className="secondary-button"
                        onClick={() => setDeleteTagName(null)}
                        type="button"
                      >
                        Annuler
                      </button>
                      <button
                        className="delete-transaction-button"
                        onClick={() => deleteTag(row.tag)}
                        type="button"
                      >
                        Confirmer
                      </button>
                    </div>
                  </div>
                ) : null}
              </article>
            );
          })
        ) : (
          <p className="empty-panel-state">Aucun tag disponible.</p>
        )}
      </div>
    </section>
  );
}

function ImportReviewView({
  categories,
  confirmedCount,
  importState,
  importedTransactionCount,
  onAddDocuments,
  onConfirm,
  onExportCsv,
  onExportUserData,
  onExportXlsx,
  onImportUserData,
  onReject,
  onResetMemory,
  onRestore,
  onSelect,
  onUpdateClassification,
  pendingCount,
  selectedRow,
  tagCatalog,
  transferMessage,
}: {
  categories: CategoryDefinition[];
  confirmedCount: number;
  importState: ImportReviewState;
  importedTransactionCount: number;
  onAddDocuments: (files: FileList | null) => void;
  onConfirm: (id: string) => void;
  onExportCsv: () => void;
  onExportUserData: () => void;
  onExportXlsx: () => void;
  onImportUserData: (file: File | undefined) => void;
  onReject: (id: string) => void;
  onResetMemory: () => void;
  onRestore: (id: string) => void;
  onSelect: (id: string) => void;
  onUpdateClassification: (id: string, classification: TransactionClassification) => void;
  pendingCount: number;
  selectedRow?: ReviewRow;
  tagCatalog: string[];
  transferMessage: string;
}) {
  const [isResetMemoryOpen, setIsResetMemoryOpen] = useState(false);
  const totalConfirmationCount = importState.memoryEntries.reduce(
    (sum, entry) => sum + entry.confirmationCount,
    0,
  );

  return (
    <section className="view-stack">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Import/export</p>
          <h2>Importer, valider et exporter</h2>
        </div>
      </div>

      <div className="snapshot-band">
        <div className="snapshot-copy">
          <p className="eyebrow">Stockage privé local</p>
          <h2>Tes données restent dans ce navigateur</h2>
          <p>
            Télécharge régulièrement un backup privé, notamment avant de changer d’appareil.
          </p>
        </div>
        <div className="snapshot-actions">
          <span className="freshness-pill">
            <CalendarDays aria-hidden="true" size={15} />
            Données locales
          </span>
        </div>
      </div>

      <DataExportPanel
        categoryCount={categories.length}
        onExportCsv={onExportCsv}
        onExportUserData={onExportUserData}
        onExportXlsx={onExportXlsx}
        onImportUserData={onImportUserData}
        tagCount={tagCatalog.length}
        transactionCount={importedTransactionCount}
        transferMessage={transferMessage}
      />

      <div className="section-heading import-section-heading">
        <div>
          <p className="eyebrow">Transactions externes</p>
          <h2>Préparer un nouvel import</h2>
        </div>
        <span className="section-note">Les documents restent locaux jusqu’à validation.</span>
      </div>

      <div className="import-flow-strip" aria-label="Étapes d'importation">
        <FlowStep active icon={<FileUp aria-hidden="true" size={17} />} label="Importer" />
        <FlowStep
          active={importState.documents.length > 0}
          icon={<Sparkles aria-hidden="true" size={17} />}
          label="Analyser"
        />
        <FlowStep
          active={pendingCount > 0}
          icon={<ListChecks aria-hidden="true" size={17} />}
          label="Valider"
        />
      </div>

      <DocumentImportPanel documents={importState.documents} onAddDocuments={onAddDocuments} />

      <div className="topbar-actions import-actions">
        <div className="summary-strip" aria-label="Résumé de validation">
          <Metric label="À confirmer" value={pendingCount} tone="warning" />
          <Metric
            label={pluralize(confirmedCount, "Confirmée", "Confirmées")}
            value={confirmedCount}
            tone="success"
          />
          <Metric
            label={pluralize(importState.memoryEntries.length, "Mémoire", "Mémoires")}
            value={importState.memoryEntries.length}
            tone="neutral"
          />
          <Metric
            label={pluralize(totalConfirmationCount, "Validation", "Validations")}
            value={totalConfirmationCount}
            tone="neutral"
          />
        </div>
        <button
          className="compact-button danger"
          disabled={importState.memoryEntries.length === 0}
          onClick={() => setIsResetMemoryOpen(true)}
          title="Réinitialiser la mémoire de classement"
          type="button"
        >
          <RotateCcw aria-hidden="true" size={16} />
          Réinitialiser la mémoire
        </button>
      </div>

      {isResetMemoryOpen ? (
        <div className="inline-confirmation-panel" role="alert">
          <div>
            <strong>Effacer la mémoire de classement ?</strong>
            <p>Les suggestions apprises seront supprimées. Les transactions restent intactes.</p>
          </div>
          <div className="inline-confirmation-actions">
            <button
              className="secondary-button"
              onClick={() => setIsResetMemoryOpen(false)}
              type="button"
            >
              Annuler
            </button>
            <button
              className="delete-transaction-button"
              onClick={() => {
                onResetMemory();
                setIsResetMemoryOpen(false);
              }}
              type="button"
            >
              Effacer
            </button>
          </div>
        </div>
      ) : null}

      {importState.lastLearning ? (
        <div className="learning-banner" role="status">
          <Database aria-hidden="true" size={18} />
          <span>
            {importState.lastLearning.action === "reinforced" ? "Mémoire renforcée" : "Nouvelle mémoire"} ·{" "}
            {importState.lastLearning.beneficiary} · {importState.lastLearning.category} · confirmée{" "}
            {formatCount(importState.lastLearning.confirmationCount, "fois", "fois")}
          </span>
        </div>
      ) : null}

      <section className={`workspace ${selectedRow ? "" : "is-empty"}`}>
        <div className="transaction-list" aria-label="Transactions importées">
          {importState.rows.length > 0 ? (
            importState.rows.map((row) => (
              <button
                className={`transaction-row ${selectedRow?.id === row.id ? "is-selected" : ""}`}
                key={row.id}
                onClick={() => onSelect(row.id)}
                type="button"
              >
                <span className="transaction-main">
                  <span className="transaction-description">{row.description}</span>
                  <span className="transaction-meta">
                    {row.accountId} · {statusLabel(row.rowStatus)}
                  </span>
                </span>
                <span className={row.amountCents < 0 ? "amount outflow" : "amount inflow"}>
                  {formatAmount(row.amountCents)}
                </span>
              </button>
            ))
          ) : (
            <div className="empty-review-state">
              <FileUp aria-hidden="true" size={22} />
              <strong>Aucune ligne à valider</strong>
              <span>Ajoute un document pour préparer les transactions avant confirmation.</span>
            </div>
          )}
        </div>

        {selectedRow ? (
          <ReviewPanel
            categories={categories}
            row={selectedRow}
            onChange={(classification) => onUpdateClassification(selectedRow.id, classification)}
            onConfirm={() => onConfirm(selectedRow.id)}
            onReject={() => onReject(selectedRow.id)}
            onRestore={() => onRestore(selectedRow.id)}
            tagCatalog={tagCatalog}
          />
        ) : null}
      </section>
    </section>
  );
}

function FlowStep({
  active,
  icon,
  label,
}: {
  active: boolean;
  icon: ReactNode;
  label: string;
}) {
  return (
    <span className={`flow-step ${active ? "is-active" : ""}`}>
      {icon}
      {label}
    </span>
  );
}

function DocumentImportPanel({
  documents,
  onAddDocuments,
}: {
  documents: ImportedDocument[];
  onAddDocuments: (files: FileList | null) => void;
}) {
  return (
    <section className="document-import-panel">
      <label className="document-dropzone">
        <FileUp aria-hidden="true" size={22} />
        <span>
          <strong>Importer des documents</strong>
          <small>CSV, PDF, image, capture d’écran ou Excel</small>
        </span>
        <input
          accept=".csv,.pdf,.png,.jpg,.jpeg,.webp,.xlsx,.xls,image/*,application/pdf,text/csv"
          multiple
          onChange={(event) => {
            onAddDocuments(event.target.files);
            event.currentTarget.value = "";
          }}
          type="file"
        />
      </label>

      <div className="document-queue">
        <div className="queue-heading">
          <h3>{pluralize(documents.length, "Document importé", "Documents importés")}</h3>
          <span>{formatNumber(documents.length)}</span>
        </div>
        {documents.length > 0 ? (
          <div className="document-list">
            {documents.map((document) => (
              <article className="document-row" key={document.id}>
                <div>
                  <strong>{document.name}</strong>
                  <small>
                    {document.kind} · {formatBytes(document.sizeBytes)} ·{" "}
                    {formatDate(document.addedAt.slice(0, 10))}
                  </small>
                </div>
                <span className="status-badge status-pending_user_confirmation">
                  À analyser
                </span>
              </article>
            ))}
          </div>
        ) : (
          <p className="empty-document-state">Aucun document en attente.</p>
        )}
      </div>
    </section>
  );
}

function DataExportPanel({
  categoryCount,
  onExportCsv,
  onExportUserData,
  onExportXlsx,
  onImportUserData,
  tagCount,
  transactionCount,
  transferMessage,
}: {
  categoryCount: number;
  onExportCsv: () => void;
  onExportUserData: () => void;
  onExportXlsx: () => void;
  onImportUserData: (file: File | undefined) => void;
  tagCount: number;
  transactionCount: number;
  transferMessage: string;
}) {
  return (
    <section className="data-export-panel">
      <div className="export-panel-copy">
        <span className="export-icon">
          <FileDown aria-hidden="true" size={20} />
        </span>
        <div>
          <p className="eyebrow">Exportation</p>
          <h3>Exporter les données privées</h3>
          <p>
            Le backup privé est la source unique des exports JSON, CSV et XLSX.
          </p>
        </div>
      </div>

      <div className="export-stats" aria-label="Contenu exportable">
        <span>{formatCount(transactionCount, "transaction")}</span>
        <span>{formatCount(categoryCount, "catégorie")}</span>
        <span>{formatCount(tagCount, "tag")}</span>
      </div>

      <div className="export-actions">
        <label className="secondary-button export-button">
          <FileUp aria-hidden="true" size={16} />
          Restaurer un backup
          <input
            accept=".json,.budgetapp.json,application/json"
            className="visually-hidden"
            onChange={(event) => {
              onImportUserData(event.target.files?.[0]);
              event.target.value = "";
            }}
            type="file"
          />
        </label>
        <button className="primary-button export-button" onClick={onExportUserData} type="button">
          <FileDown aria-hidden="true" size={16} />
          Backup privé
        </button>
        <button
          className="secondary-button export-button"
          onClick={onExportCsv}
          type="button"
        >
          <FileDown aria-hidden="true" size={16} />
          Export CSV
        </button>
        <button
          className="primary-button export-button"
          onClick={onExportXlsx}
          type="button"
        >
          <FileSpreadsheet aria-hidden="true" size={16} />
          Export XLSX
        </button>
      </div>
      {transferMessage ? (
        <p className="export-status-message" role="status">
          <Check aria-hidden="true" size={16} />
          {transferMessage}
        </p>
      ) : null}
    </section>
  );
}

function ReviewPanel({
  categories,
  row,
  tagCatalog,
  onChange,
  onConfirm,
  onReject,
  onRestore,
}: {
  categories: CategoryDefinition[];
  row: ReviewRow;
  tagCatalog: string[];
  onChange: (classification: TransactionClassification) => void;
  onConfirm: () => void;
  onReject: () => void;
  onRestore: () => void;
}) {
  const confidencePercent = row.suggestion ? Math.round(row.suggestion.confidence * 100) : 0;
  const tagsValue = row.classification.tags.join(", ");
  const selectedCategory = findCategoryByClassificationLabel(row.classification.category, categories);
  const customFields = selectedCategory?.customFields ?? [];
  const missingRequiredCustomFieldCount = customFields.filter(
    (field) => field.required && !row.classification.customFields?.[field.id]?.trim(),
  ).length;
  const canConfirm = Boolean(row.classification.category.trim()) && missingRequiredCustomFieldCount === 0;

  function patchClassification(patch: Partial<TransactionClassification>) {
    onChange({
      ...row.classification,
      ...patch,
      tags: patch.tags ?? row.classification.tags,
      customFields: patch.customFields ?? row.classification.customFields,
    });
  }

  function patchCustomFieldValue(fieldId: string, value: string) {
    patchClassification({
      customFields: {
        ...(row.classification.customFields ?? {}),
        [fieldId]: value,
      },
    });
  }

  return (
    <article className="review-panel">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Transaction sélectionnée</p>
          <h2>{row.description}</h2>
        </div>
        <StatusBadge status={row.rowStatus} />
      </div>

      {row.suggestion ? (
        <div className="suggestion-band">
          <div className="suggestion-score">
            <Sparkles aria-hidden="true" size={18} />
            <strong>{confidencePercent} %</strong>
            <span>confiance</span>
          </div>
          <div className="suggestion-details">
            <ul>
              {row.suggestion.reasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
            <div className="score-components" aria-label="Détail du score">
              {row.suggestion.components.map((component) => (
                <div className="score-component" key={component.key}>
                  <span>{component.label}</span>
                  <progress max={100} value={Math.round(component.score * 100)} />
                  <strong>{Math.round(component.score * 100)} %</strong>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="empty-suggestion">
          <CircleAlert aria-hidden="true" size={18} />
          <span>Aucune proposition fiable pour cette ligne.</span>
        </div>
      )}

      <div className="field-grid">
        <label>
          Catégorie
          <input
            value={row.classification.category}
            onChange={(event) => {
              const category = findCategoryByClassificationLabel(event.target.value, categories);
              patchClassification({
                category: event.target.value,
                customFields: pruneCustomFieldValues(
                  row.classification.customFields,
                  category?.customFields ?? [],
                ),
              });
            }}
            placeholder="À compléter"
          />
        </label>
        <label>
          Sous-catégorie
          <input
            value={row.classification.subcategory ?? ""}
            onChange={(event) => patchClassification({ subcategory: event.target.value })}
            placeholder="Optionnel"
          />
        </label>
        <label>
          Bénéficiaire normalisé
          <input
            value={row.classification.normalizedBeneficiary ?? ""}
            onChange={(event) => patchClassification({ normalizedBeneficiary: event.target.value })}
            placeholder="Optionnel"
          />
        </label>
        <div className="tag-editor-field">
          <label>
            Tags
            <input
              value={tagsValue}
              onChange={(event) =>
                patchClassification({
                  tags: parseTagsInput(event.target.value),
                })
              }
              placeholder="Séparés par des virgules"
            />
          </label>
          <TagSuggestionChips
            onPickTag={(tag) =>
              patchClassification({
                tags: parseTagsInput(appendTagToTagsInput(tagsValue, tag)),
              })
            }
            tagCatalog={tagCatalog}
            tagsValue={tagsValue}
          />
        </div>
        <label className="wide-field">
          Note réutilisable
          <textarea
            value={row.classification.note ?? ""}
            onChange={(event) => patchClassification({ note: event.target.value })}
            placeholder="Optionnel"
            rows={3}
          />
        </label>
      </div>

      {customFields.length > 0 ? (
        <section className="transaction-custom-fields">
          <div className="section-heading compact-heading">
            <div>
              <p className="eyebrow">Données suivies</p>
              <h3>{selectedCategory?.name}</h3>
            </div>
          </div>
          <div className="transaction-custom-field-grid">
            {customFields.map((field) => (
              <label key={field.id}>
                {field.label}
                <span className="unit-input">
                  <input
                    inputMode={field.type === "number" ? "decimal" : undefined}
                    onChange={(event) => patchCustomFieldValue(field.id, event.target.value)}
                    placeholder={field.required ? "Requis" : "Optionnel"}
                    type={field.type === "date" ? "date" : "text"}
                    value={row.classification.customFields?.[field.id] ?? ""}
                  />
                  {field.unit ? <small>{field.unit}</small> : null}
                </span>
              </label>
            ))}
          </div>
          {missingRequiredCustomFieldCount > 0 ? (
            <p className="required-field-warning">
              {formatCount(missingRequiredCustomFieldCount, "champ requis", "champs requis")} à compléter.
            </p>
          ) : null}
        </section>
      ) : null}

      <footer className="panel-actions">
        <button className="secondary-button" onClick={onRestore} title="Recalculer la proposition" type="button">
          <RotateCcw aria-hidden="true" size={17} />
          Restaurer
        </button>
        <button className="secondary-button danger" onClick={onReject} type="button">
          <X aria-hidden="true" size={17} />
          Rejeter
        </button>
        <button className="primary-button" disabled={!canConfirm} onClick={onConfirm} type="button">
          <Check aria-hidden="true" size={18} />
          Confirmer
        </button>
      </footer>

      <div className="safety-note">
        <ShieldCheck aria-hidden="true" size={18} />
        <span>Préremplie seulement pour validation; pas d’écriture définitive sans confirmation.</span>
      </div>
    </article>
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

function StatusBadge({ status }: { status: RowStatus }) {
  return <span className={`status-badge status-${status}`}>{statusLabel(status)}</span>;
}

function statusLabel(status: RowStatus): string {
  switch (status) {
    case "confirmed_by_user":
      return "Confirmée";
    case "proposal_rejected":
      return "À classer";
    case "pending_user_confirmation":
      return "À confirmer";
  }
}

function createInitialImportState(): ImportReviewState {
  const memoryEntries = loadClassificationMemory([]);
  return {
    memoryEntries,
    rows: buildReviewRows([], memoryEntries),
    documents: [],
  };
}

function buildReviewRows(
  drafts: ImportedTransactionDraft[],
  memoryEntries: ClassificationMemoryEntry[],
): ReviewRow[] {
  return drafts.map((draft) => {
    const suggestion = findClassificationSuggestion(draft, memoryEntries);
    return {
      ...createReviewDraft(draft, suggestion),
      rowStatus: "pending_user_confirmation",
    };
  });
}

function makeLearningNotice(learning: ClassificationLearningResult): LearningNotice {
  return {
    action: learning.action,
    beneficiary:
      learning.learnedEntry.classification.normalizedBeneficiary ??
      learning.learnedEntry.beneficiary ??
      learning.learnedEntry.description,
    category: learning.learnedEntry.classification.category,
    confirmationCount: learning.learnedEntry.confirmationCount,
  };
}

function downloadBlob(fileName: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

function copyBytesToArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const output = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(output).set(bytes);
  return output;
}

function cloneCategoryDefinition(category: CategoryDefinition): CategoryDefinition {
  return {
    ...category,
    customFields: category.customFields?.map((field) => ({ ...field })) ?? [],
    subcategories: category.subcategories.map((subcategory) => ({ ...subcategory })),
  };
}

function normalizeCategoryForSave(category: CategoryDefinition): CategoryDefinition {
  return {
    ...category,
    color: category.color || "#3158a6",
    customFields: (category.customFields ?? []).map((field) => ({
      ...field,
      label: field.label.trim(),
      unit: field.unit?.trim() || undefined,
    })),
    name: category.name.trim(),
    subcategories: category.subcategories.map((subcategory) => ({
      ...subcategory,
      name: subcategory.name.trim(),
    })),
  };
}

function areCategoryDefinitionsEqual(
  left: CategoryDefinition,
  right: CategoryDefinition,
): boolean {
  return (
    JSON.stringify(normalizeCategoryForSave(left)) ===
    JSON.stringify(normalizeCategoryForSave(right))
  );
}

function updateCategoryFilterAfterDelete(
  values: string[],
  deletedCategoryId: string,
  targetCategoryId?: string,
): string[] {
  if (values.length === 0 || isNoFilterSelection(values)) {
    return values;
  }

  const nextValues = uniqueStringValues(
    values
      .map((categoryId) =>
        categoryId === deletedCategoryId ? targetCategoryId ?? "" : categoryId,
      )
      .filter(Boolean),
  );

  return nextValues.length > 0 ? nextValues : [FILTER_NONE_VALUE];
}

function uniqueId(baseId: string, existingIds: string[]): string {
  if (!existingIds.includes(baseId)) {
    return baseId;
  }

  let suffix = 2;
  while (existingIds.includes(`${baseId}-${suffix}`)) {
    suffix += 1;
  }
  return `${baseId}-${suffix}`;
}

function inferFileKind(fileName: string): string {
  const extension = fileName.split(".").pop()?.toLowerCase();
  switch (extension) {
    case "csv":
      return "CSV";
    case "pdf":
      return "PDF";
    case "png":
    case "jpg":
    case "jpeg":
    case "webp":
      return "Image";
    case "xls":
    case "xlsx":
      return "Excel";
    default:
      return "Document";
  }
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

function formatAmountInputValue(amountCents: number): string {
  return (amountCents / 100).toFixed(2).replace(".", ",");
}

function parseAmountInputToCents(value: string): number | undefined {
  const normalizedValue = value
    .replace(/\s/g, "")
    .replace("€", "")
    .replace(",", ".")
    .trim();

  if (!normalizedValue || !/^[+-]?\d+(\.\d+)?$/.test(normalizedValue)) {
    return undefined;
  }

  const parsedValue = Number(normalizedValue);
  return Number.isFinite(parsedValue) ? Math.round(parsedValue * 100) : undefined;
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
  const normalizedFragment = normalizeUiSearch(tagFragment);
  const committedTags = getCommittedTagsBeforeCurrentFragment(tagsValue);
  const committedTagKeys = new Set(committedTags.map((tag) => normalizeUiSearch(tag)));

  return tagCatalog
    .filter((tag) => {
      const normalizedTag = normalizeUiSearch(tag);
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

function filterOverviewTransactions<T extends BudgetTransaction>(
  transactions: T[],
  filters: OverviewFilters,
): T[] {
  return transactions.filter((transaction) => {
    if (
      isNoFilterSelection(filters.yearKeys) ||
      isNoFilterSelection(filters.monthKeys) ||
      isNoFilterSelection(filters.accountIds) ||
      isNoFilterSelection(filters.categoryIds) ||
      isNoFilterSelection(filters.subcategoryKeys) ||
      isNoFilterSelection(filters.tags)
    ) {
      return false;
    }

    if (
      hasNarrowFilterSelection(filters.yearKeys) &&
      !filters.yearKeys.includes(getBudgetYearKey(transaction))
    ) {
      return false;
    }

    if (
      hasNarrowFilterSelection(filters.monthKeys) &&
      !filters.monthKeys.includes(getBudgetMonthKey(transaction))
    ) {
      return false;
    }

    if (
      hasNarrowFilterSelection(filters.accountIds) &&
      !filters.accountIds.includes(transaction.accountId)
    ) {
      return false;
    }

    if (
      hasNarrowFilterSelection(filters.categoryIds) &&
      !filters.categoryIds.includes(transaction.categoryId)
    ) {
      return false;
    }

    if (hasNarrowFilterSelection(filters.subcategoryKeys)) {
      if (!transaction.subcategoryId) {
        return false;
      }
      if (!filters.subcategoryKeys.includes(getSubcategoryKey(transaction.categoryId, transaction.subcategoryId))) {
        return false;
      }
    }

    if (
      hasNarrowFilterSelection(filters.tags) &&
      !filters.tags.some((tag) => transaction.tags.includes(tag))
    ) {
      return false;
    }

    return true;
  });
}

function filterTransactionsBySelectedAccounts(
  transactions: BudgetTransaction[],
  selectedAccountIds: string[],
): BudgetTransaction[] {
  if (isNoFilterSelection(selectedAccountIds)) {
    return [];
  }
  if (!hasNarrowFilterSelection(selectedAccountIds)) {
    return transactions;
  }

  const selectedAccountIdSet = new Set(selectedAccountIds);
  return transactions.filter((transaction) => selectedAccountIdSet.has(transaction.accountId));
}

function filterInitialBalancesBySelectedAccounts(
  initialBalances: Record<string, number>,
  selectedAccountIds: string[],
): Record<string, number> {
  if (isNoFilterSelection(selectedAccountIds)) {
    return {};
  }
  if (!hasNarrowFilterSelection(selectedAccountIds)) {
    return initialBalances;
  }

  const selectedAccountIdSet = new Set(selectedAccountIds);
  return Object.fromEntries(
    Object.entries(initialBalances).filter(([accountId]) => selectedAccountIdSet.has(accountId)),
  );
}

function filterOverviewLedgerScope(
  transactions: EnrichedBudgetTransaction[],
  filters: OverviewFilters,
  options: { excludeCategoryIds: string[]; onlyExpenses: boolean },
): EnrichedBudgetTransaction[] {
  const excludedCategoryIds = new Set(options.excludeCategoryIds);

  return filterOverviewTransactions(transactions, filters).filter((transaction) => {
    if (excludedCategoryIds.has(transaction.categoryId)) {
      return false;
    }

    if (options.onlyExpenses && transaction.amountCents >= 0) {
      return false;
    }

    return true;
  });
}

function filterAndSortOverviewLedgerTransactions(
  transactions: EnrichedBudgetTransaction[],
  search: string,
  sort: TransactionSort,
): EnrichedBudgetTransaction[] {
  const normalizedSearch = normalizeUiSearch(search);
  const filteredTransactions = normalizedSearch
    ? transactions.filter((transaction) => matchesOverviewLedgerSearch(transaction, normalizedSearch))
    : [...transactions];

  return filteredTransactions.sort((left, right) =>
    compareOverviewLedgerTransactions(left, right, sort),
  );
}

function matchesOverviewLedgerSearch(
  transaction: EnrichedBudgetTransaction,
  normalizedSearch: string,
): boolean {
  const haystack = normalizeUiSearch(
    [
      transaction.description,
      transaction.accountId,
      transaction.categoryName,
      transaction.subcategoryName ?? "",
      transaction.tags.join(" "),
    ].join(" "),
  );

  return haystack.includes(normalizedSearch);
}

function compareOverviewLedgerTransactions(
  left: EnrichedBudgetTransaction,
  right: EnrichedBudgetTransaction,
  sort: TransactionSort,
): number {
  const directionFactor = sort.direction === "asc" ? 1 : -1;
  let comparison = 0;

  switch (sort.key) {
    case "date":
      comparison = left.date.localeCompare(right.date);
      break;
    case "month":
      comparison = left.monthKey.localeCompare(right.monthKey);
      break;
    case "description":
      comparison = left.description.localeCompare(right.description, "fr-BE");
      break;
    case "category":
      comparison = left.categoryName.localeCompare(right.categoryName, "fr-BE");
      break;
    case "account":
      comparison = left.accountId.localeCompare(right.accountId, "fr-BE");
      break;
    case "amount":
      comparison = left.amountCents - right.amountCents;
      break;
  }

  if (comparison !== 0) {
    return comparison * directionFactor;
  }

  return left.id.localeCompare(right.id);
}

function buildBudgetGraphReport(
  accountTransactions: BudgetTransaction[],
  detailTransactions: BudgetTransaction[],
  initialBalances: Record<string, number>,
  categories: CategoryDefinition[],
  filters: OverviewFilters,
): BudgetGraphReport {
  const monthKeys = getGraphMonthKeys(accountTransactions, filters);
  const monthKeySet = new Set(monthKeys);
  const dailyPointByDate = new Map<string, GraphDailyPoint>();
  const monthSummaryByKey = new Map<string, GraphMonthSummary>();
  const categoryById = new Map(categories.map((category) => [category.id, category]));
  const categoryRowById = new Map<
    string,
    Omit<GraphCategoryMonthRow, "averageNetCents" | "totalNetCents"> & {
      totalNetCents: number;
    }
  >();

  for (const monthKey of monthKeys) {
    const dayCount = getDaysInMonth(monthKey);
    monthSummaryByKey.set(monthKey, {
      activeDayCount: 0,
      averageDailyExpenseCents: 0,
      dayCount,
      deltaAverageNetCents: 0,
      expenseCents: 0,
      incomeCents: 0,
      monthKey,
      netCents: 0,
      transactionCount: 0,
    });

    for (let day = 1; day <= dayCount; day += 1) {
      const date = createDateKey(monthKey, day);
      dailyPointByDate.set(date, {
        active: false,
        accountBalanceCents: 0,
        categoryDetails: [],
        date,
        dailyMovementCents: 0,
        dayOfMonth: day,
        expenseCents: 0,
        incomeCents: 0,
        monthKey,
        transactionDetails: [],
        transactionCount: 0,
      });
    }
  }

  for (const transaction of accountTransactions) {
    const monthKey = getBudgetMonthKey(transaction);
    if (!monthKeySet.has(monthKey)) {
      continue;
    }

    const transactionCount = transaction.sourceRowCount ?? 1;
    const date = transaction.date.slice(0, 10);
    const dailyPoint = dailyPointByDate.get(date);
    const monthSummary = monthSummaryByKey.get(monthKey);
    const category = categoryById.get(transaction.categoryId);
    const categoryName = category?.name ?? "Sans catégorie";

    if (dailyPoint) {
      dailyPoint.active = true;
      dailyPoint.transactionCount += transactionCount;
      if (transaction.amountCents >= 0) {
        dailyPoint.incomeCents += transaction.amountCents;
      } else {
        dailyPoint.expenseCents += Math.abs(transaction.amountCents);
      }

      dailyPoint.transactionDetails.push({
        accountId: transaction.accountId,
        amountCents: transaction.amountCents,
        categoryName,
        description: transaction.description,
        id: transaction.id,
        tags: transaction.tags,
      });
    }

    if (monthSummary) {
      monthSummary.netCents += transaction.amountCents;
      monthSummary.transactionCount += transactionCount;
      if (transaction.amountCents >= 0) {
        monthSummary.incomeCents += transaction.amountCents;
      } else {
        monthSummary.expenseCents += Math.abs(transaction.amountCents);
      }
    }
  }

  for (const transaction of detailTransactions) {
    const monthKey = getBudgetMonthKey(transaction);
    if (!monthKeySet.has(monthKey)) {
      continue;
    }

    const transactionCount = transaction.sourceRowCount ?? 1;
    const dailyPoint = dailyPointByDate.get(transaction.date.slice(0, 10));
    const category = categoryById.get(transaction.categoryId);
    const categoryName = category?.name ?? "Sans catÃ©gorie";
    const categoryColor = category?.color ?? "#7b8794";

    if (dailyPoint) {
      const categoryDetail =
        dailyPoint.categoryDetails.find(
          (detail) => detail.categoryId === transaction.categoryId,
        ) ??
        {
          categoryId: transaction.categoryId,
          categoryName,
          color: categoryColor,
          expenseCents: 0,
          incomeCents: 0,
          netCents: 0,
          transactionCount: 0,
        };
      categoryDetail.netCents += transaction.amountCents;
      categoryDetail.transactionCount += transactionCount;
      if (transaction.amountCents >= 0) {
        categoryDetail.incomeCents += transaction.amountCents;
      } else {
        categoryDetail.expenseCents += Math.abs(transaction.amountCents);
      }
      if (!dailyPoint.categoryDetails.includes(categoryDetail)) {
        dailyPoint.categoryDetails.push(categoryDetail);
      }
    }

    const existingCategoryRow =
      categoryRowById.get(transaction.categoryId) ??
      {
        categoryId: transaction.categoryId,
        categoryName,
        color: categoryColor,
        monthNetCents: monthKeys.map(() => 0),
        totalNetCents: 0,
        transactionCount: 0,
      };
    const monthIndex = monthKeys.indexOf(monthKey);
    existingCategoryRow.monthNetCents[monthIndex] += transaction.amountCents;
    existingCategoryRow.totalNetCents += transaction.amountCents;
    existingCategoryRow.transactionCount += transactionCount;
    categoryRowById.set(transaction.categoryId, existingCategoryRow);
  }

  const dailyPoints = [...dailyPointByDate.values()].sort((left, right) =>
    left.date.localeCompare(right.date),
  );
  const balanceByDate = new Map(
    buildDailyAccountBalanceTimeline(
      accountTransactions,
      dailyPoints.map((point) => point.date),
      initialBalances,
    ).map((balance) => [balance.date, balance]),
  );
  for (const point of dailyPoints) {
    const balance = balanceByDate.get(point.date);
    point.accountBalanceCents = balance?.accountBalanceCents ?? 0;
    point.dailyMovementCents = balance?.dailyMovementCents ?? 0;
    point.categoryDetails.sort(
      (left, right) =>
        right.expenseCents - left.expenseCents ||
        Math.abs(right.netCents) - Math.abs(left.netCents) ||
        left.categoryName.localeCompare(right.categoryName, "fr"),
    );
    point.transactionDetails.sort(
      (left, right) => Math.abs(right.amountCents) - Math.abs(left.amountCents),
    );
  }
  const previousMonthKeyByKey = new Map<string, string>();
  [...monthKeys]
    .sort()
    .forEach((monthKey, index, chronologicalMonthKeys) => {
      if (index > 0) {
        previousMonthKeyByKey.set(monthKey, chronologicalMonthKeys[index - 1]);
      }
    });

  const monthSummaries = monthKeys.map((monthKey) => {
    const monthSummary =
      monthSummaryByKey.get(monthKey) ??
      {
        activeDayCount: 0,
        averageDailyExpenseCents: 0,
        dayCount: getDaysInMonth(monthKey),
        deltaAverageNetCents: 0,
        expenseCents: 0,
        incomeCents: 0,
        monthKey,
        netCents: 0,
        transactionCount: 0,
      };

    monthSummary.activeDayCount = dailyPoints.filter(
      (point) => point.monthKey === monthKey && point.active,
    ).length;
    monthSummary.averageDailyExpenseCents =
      monthSummary.dayCount === 0
        ? 0
        : Math.round(monthSummary.expenseCents / monthSummary.dayCount);
    const previousMonthKey = previousMonthKeyByKey.get(monthKey);
    monthSummary.deltaPreviousNetCents =
      previousMonthKey === undefined
        ? undefined
        : monthSummary.netCents - (monthSummaryByKey.get(previousMonthKey)?.netCents ?? 0);

    return monthSummary;
  });
  const totalExpenseCents = monthSummaries.reduce((sum, month) => sum + month.expenseCents, 0);
  const totalIncomeCents = monthSummaries.reduce((sum, month) => sum + month.incomeCents, 0);
  const totalNetCents = monthSummaries.reduce((sum, month) => sum + month.netCents, 0);
  const totalDayCount = monthSummaries.reduce((sum, month) => sum + month.dayCount, 0);
  const averageMonthlyExpenseCents =
    monthSummaries.length === 0 ? 0 : Math.round(totalExpenseCents / monthSummaries.length);
  const averageMonthlyNetCents =
    monthSummaries.length === 0 ? 0 : Math.round(totalNetCents / monthSummaries.length);
  const averageDailyExpenseCents =
    totalDayCount === 0 ? 0 : Math.round(totalExpenseCents / totalDayCount);
  const averageDailyNetCents =
    totalDayCount === 0 ? 0 : Math.round(totalNetCents / totalDayCount);

  for (const monthSummary of monthSummaries) {
    monthSummary.deltaAverageNetCents = monthSummary.netCents - averageMonthlyNetCents;
  }

  const categoryRows = [...categoryRowById.values()]
    .map((row) => ({
      ...row,
      averageNetCents:
        monthKeys.length === 0 ? 0 : Math.round(row.totalNetCents / monthKeys.length),
    }))
    .filter((row) => row.totalNetCents !== 0)
    .sort((left, right) => Math.abs(right.totalNetCents) - Math.abs(left.totalNetCents));

  return {
    averageDailyNetCents,
    averageDailyExpenseCents,
    averageMonthlyExpenseCents,
    averageMonthlyNetCents,
    categoryRows,
    dailyPoints,
    maxAccountBalanceAbsCents: dailyPoints.reduce(
      (maxBalance, point) => Math.max(maxBalance, Math.abs(point.accountBalanceCents)),
      0,
    ),
    maxDailyExpenseCents: dailyPoints.reduce(
      (maxExpense, point) => Math.max(maxExpense, point.expenseCents),
      0,
    ),
    maxDailyMovementAbsCents: dailyPoints.reduce(
      (maxMovement, point) => Math.max(maxMovement, Math.abs(point.dailyMovementCents)),
      0,
    ),
    monthKeys,
    monthSummaries,
    totalExpenseCents,
    totalIncomeCents,
    totalNetCents,
    transactionCount: monthSummaries.reduce((sum, month) => sum + month.transactionCount, 0),
  };
}

function getGraphMonthKeys(
  transactions: BudgetTransaction[],
  filters: OverviewFilters,
): string[] {
  if (isNoFilterSelection(filters.yearKeys) || isNoFilterSelection(filters.monthKeys)) {
    return [];
  }

  if (hasNarrowFilterSelection(filters.monthKeys)) {
    return [...filters.monthKeys]
      .filter((monthKey) => /^\d{4}-\d{2}$/.test(monthKey))
      .sort((left, right) => right.localeCompare(left));
  }

  return getAvailableMonths(transactions).sort((left, right) => right.localeCompare(left));
}

function getDaysInMonth(monthKey: string): number {
  const [year, month] = monthKey.split("-").map(Number);
  if (!year || !month) {
    return 0;
  }

  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function createDateKey(monthKey: string, day: number): string {
  return `${monthKey}-${String(day).padStart(2, "0")}`;
}

function groupGraphDailyPointsByMonth(points: GraphDailyPoint[]): Map<string, GraphDailyPoint[]> {
  const pointsByMonth = new Map<string, GraphDailyPoint[]>();

  for (const point of points) {
    const monthPoints = pointsByMonth.get(point.monthKey) ?? [];
    monthPoints.push(point);
    pointsByMonth.set(point.monthKey, monthPoints);
  }

  return pointsByMonth;
}

function getDefaultGraphMonthPoint(points: GraphDailyPoint[]): GraphDailyPoint | undefined {
  return [...points].reverse().find((point) => point.active) ?? points[points.length - 1];
}

function getGraphMonthPointByDay(
  points: GraphDailyPoint[],
  dayOfMonth: number,
): GraphDailyPoint | undefined {
  return points.find((point) => point.dayOfMonth === dayOfMonth);
}

function getGraphSelectedPointForMonth(
  points: GraphDailyPoint[],
  selectedPoint: GraphDailyPoint | undefined,
  lockedDayOfMonth: number | undefined,
): GraphDailyPoint | undefined {
  if (lockedDayOfMonth !== undefined) {
    return getGraphMonthPointByDay(points, lockedDayOfMonth);
  }

  return selectedPoint?.monthKey === points[0]?.monthKey
    ? selectedPoint
    : getDefaultGraphMonthPoint(points);
}

function isGraphPointSelected(
  point: GraphDailyPoint,
  selectedDate: string | undefined,
  lockedDayOfMonth: number | undefined,
): boolean {
  return lockedDayOfMonth === undefined
    ? selectedDate === point.date
    : point.dayOfMonth === lockedDayOfMonth;
}

function buildGraphExpenseCategorySeries(points: GraphDailyPoint[]): GraphExpenseSeries[] {
  const seriesByCategory = new Map<string, GraphExpenseSeries>();

  for (const point of points) {
    for (const category of point.categoryDetails) {
      if (category.expenseCents <= 0) {
        continue;
      }

      const series =
        seriesByCategory.get(category.categoryId) ??
        {
          categoryId: category.categoryId,
          categoryName: category.categoryName,
          color: category.color,
          totalExpenseCents: 0,
        };
      series.totalExpenseCents += category.expenseCents;
      seriesByCategory.set(category.categoryId, series);
    }
  }

  return [...seriesByCategory.values()].sort(
    (left, right) =>
      right.totalExpenseCents - left.totalExpenseCents ||
      left.categoryName.localeCompare(right.categoryName, "fr"),
  );
}

function getGraphExpenseCategories(
  point: GraphDailyPoint | undefined,
): GraphDailyCategoryDetail[] {
  if (!point) {
    return [];
  }

  return point.categoryDetails
    .filter((category) => category.expenseCents > 0)
    .sort(
      (left, right) =>
        right.expenseCents - left.expenseCents ||
        left.categoryName.localeCompare(right.categoryName, "fr"),
    );
}

function getGraphExpenseCategoryCount(point: GraphDailyPoint): number {
  return point.categoryDetails.reduce(
    (count, category) => count + (category.expenseCents > 0 ? 1 : 0),
    0,
  );
}

function getGraphCategoryColumnCount(categoryCount: number): number {
  if (categoryCount > 10) {
    return 3;
  }

  if (categoryCount > 4) {
    return 2;
  }

  return 1;
}

function getGraphCategoryDetailWidthPx(columnCount: number): number {
  const safeColumnCount = Math.min(3, Math.max(1, columnCount));
  return Math.max(
    GRAPH_CATEGORY_DETAIL_MIN_WIDTH_PX,
    safeColumnCount * GRAPH_CATEGORY_DETAIL_COLUMN_WIDTH_PX,
  );
}

function getSignedGraphScaleMaxCents(maxAbsValue: number): number {
  if (maxAbsValue <= 0) {
    return 10000;
  }

  const step = getNiceGraphStepCents(maxAbsValue / 2);
  return step * Math.max(1, Math.ceil(maxAbsValue / step));
}

function getSignedGraphScaleTicks(scaleMaxCents: number): number[] {
  if (scaleMaxCents <= 0) {
    return [0];
  }

  const halfStep = getNiceGraphStepCents(scaleMaxCents / 2);
  return [...new Set([scaleMaxCents, halfStep, 0, -halfStep, -scaleMaxCents])].sort(
    (left, right) => right - left,
  );
}

function getNiceGraphStepCents(rawStep: number): number {
  if (rawStep <= 0) {
    return 10000;
  }

  const exponent = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const fraction = rawStep / exponent;
  const niceFraction =
    fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10;

  return Math.round(niceFraction * exponent);
}

function getSignedGraphLineY(value: number, maxAbsValue: number): number {
  if (maxAbsValue <= 0) {
    return GRAPH_LINE_CHART_HEIGHT / 2;
  }

  const ratio = Math.min(1, Math.max(-1, value / maxAbsValue));
  const drawableHeight = GRAPH_LINE_CHART_HEIGHT - GRAPH_LINE_CHART_PADDING * 2;
  return GRAPH_LINE_CHART_PADDING + ((1 - ratio) / 2) * drawableHeight;
}

function isWeekendDate(date: string): boolean {
  const [year, month, day] = date.split("-").map(Number);
  if (!year || !month || !day) {
    return false;
  }

  const weekDay = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return weekDay === 0 || weekDay === 6;
}

function buildOverviewOptionScope(
  transactions: BudgetTransaction[],
  categories: CategoryDefinition[],
  filters: OverviewFilters,
): OverviewOptionScope {
  const currentTransactions = filterOverviewTransactions(transactions, filters);
  const yearTransactions = filterOverviewTransactions(transactions, {
    ...filters,
    yearKeys: [],
    monthKeys: [],
  });
  const monthTransactions = filterOverviewTransactions(transactions, {
    ...filters,
    monthKeys: [],
  });
  const accountTransactions = filterOverviewTransactions(transactions, {
    ...filters,
    accountIds: [],
  });
  const categoryTransactions = filterOverviewTransactions(transactions, {
    ...filters,
    categoryIds: [],
    subcategoryKeys: [],
  });
  const subcategoryTransactions = filterOverviewTransactions(transactions, {
    ...filters,
    subcategoryKeys: [],
  });
  const tagTransactions = filterOverviewTransactions(transactions, {
    ...filters,
    tags: [],
  });
  const availableSubcategoryKeys = new Set(
    subcategoryTransactions
      .filter((transaction) => transaction.subcategoryId)
      .map((transaction) =>
        getSubcategoryKey(transaction.categoryId, transaction.subcategoryId ?? ""),
      ),
  );

  return {
    yearKeys: getAvailableYears(yearTransactions),
    monthKeys: getAvailableMonths(monthTransactions),
    accountIds: getAvailableOverviewAccounts(accountTransactions),
    allValues: {
      yearKeys: getAvailableYears(transactions),
      monthKeys: getAvailableMonths(transactions),
      accountIds: getAvailableOverviewAccounts(transactions),
      categoryIds: uniqueStringValues([
        ...categories.map((category) => category.id),
        ...transactions.map((transaction) => transaction.categoryId),
      ]),
      subcategoryKeys: getSubcategoryOptions(categories).map((option) => option.key),
      tags: getAvailableTags(transactions),
    },
    categoryIds: new Set(categoryTransactions.map((transaction) => transaction.categoryId)),
    subcategories: getSubcategoryOptions(categories).filter((option) =>
      availableSubcategoryKeys.has(option.key),
    ),
    tags: getAvailableTags(tagTransactions),
    stats: {
      accountIds: buildOverviewOptionStats(accountTransactions, (transaction) => [
        transaction.accountId,
      ]),
      categoryIds: buildOverviewOptionStats(categoryTransactions, (transaction) => [
        transaction.categoryId,
      ]),
      current: summarizeOverviewFilterTransactions(currentTransactions),
      monthKeys: buildOverviewOptionStats(monthTransactions, (transaction) => [
        getBudgetMonthKey(transaction),
      ]),
      subcategoryKeys: buildOverviewOptionStats(subcategoryTransactions, (transaction) =>
        transaction.subcategoryId
          ? [getSubcategoryKey(transaction.categoryId, transaction.subcategoryId)]
          : [],
      ),
      tags: buildOverviewOptionStats(tagTransactions, (transaction) => transaction.tags),
      yearKeys: buildOverviewOptionStats(yearTransactions, (transaction) => [
        getBudgetYearKey(transaction),
      ]),
    },
  };
}

function createDefaultOverviewFilters(referenceDate = new Date()): OverviewFilters {
  return {
    yearKeys: [String(referenceDate.getFullYear())],
    monthKeys: [
      `${referenceDate.getFullYear()}-${String(referenceDate.getMonth() + 1).padStart(2, "0")}`,
    ],
    accountIds: [],
    categoryIds: [],
    subcategoryKeys: [],
    tags: [],
  };
}

function createAccountFocusOverviewFilters(
  accountId: string,
  transactions: BudgetTransaction[],
  referenceDate = new Date(),
): OverviewFilters {
  const currentMonthKey = formatDateInputValue(referenceDate).slice(0, 7);
  const availableMonthKeys = getAvailableMonths(transactions);
  const accountMonthKeys = getAvailableMonths(
    transactions.filter((transaction) => transaction.accountId === accountId),
  );
  const monthKey = availableMonthKeys.includes(currentMonthKey)
    ? currentMonthKey
    : (accountMonthKeys[0] ?? availableMonthKeys[0] ?? currentMonthKey);

  return {
    yearKeys: [monthKey.slice(0, 4)],
    monthKeys: [monthKey],
    accountIds: [accountId],
    categoryIds: [],
    subcategoryKeys: [],
    tags: [],
  };
}

function normalizeOverviewFilters(
  filters: OverviewFilters,
  allValues: OverviewFilterValueCatalog,
): OverviewFilters {
  return {
    yearKeys: normalizeSelectedFilterValues(filters.yearKeys, allValues.yearKeys),
    monthKeys: normalizeSelectedFilterValues(filters.monthKeys, allValues.monthKeys),
    accountIds: normalizeSelectedFilterValues(filters.accountIds, allValues.accountIds),
    categoryIds: normalizeSelectedFilterValues(filters.categoryIds, allValues.categoryIds),
    subcategoryKeys: normalizeSelectedFilterValues(
      filters.subcategoryKeys,
      allValues.subcategoryKeys,
    ),
    tags: normalizeSelectedFilterValues(filters.tags, allValues.tags),
  };
}

function areOverviewFiltersEqual(left: OverviewFilters, right: OverviewFilters): boolean {
  return (
    areStringArraysEqual(left.yearKeys, right.yearKeys) &&
    areStringArraysEqual(left.monthKeys, right.monthKeys) &&
    areStringArraysEqual(left.accountIds, right.accountIds) &&
    areStringArraysEqual(left.categoryIds, right.categoryIds) &&
    areStringArraysEqual(left.subcategoryKeys, right.subcategoryKeys) &&
    areStringArraysEqual(left.tags, right.tags)
  );
}

function areStringArraysEqual(left: string[], right: string[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function uniqueStringValues(values: string[]): string[] {
  return [...new Set(values)];
}

function emptyOverviewFilterStats(): OverviewFilterStats {
  return {
    expenseCents: 0,
    incomeCents: 0,
    netCents: 0,
    transactionCount: 0,
  };
}

function summarizeOverviewFilterTransactions(
  transactions: BudgetTransaction[],
): OverviewFilterStats {
  const stats = emptyOverviewFilterStats();

  for (const transaction of transactions) {
    addTransactionToOverviewFilterStats(stats, transaction);
  }

  return stats;
}

function buildOverviewOptionStats(
  transactions: BudgetTransaction[],
  getKeys: (transaction: BudgetTransaction) => string[],
): Map<string, OverviewFilterStats> {
  const statsByKey = new Map<string, OverviewFilterStats>();

  for (const transaction of transactions) {
    const keys = uniqueStringValues(getKeys(transaction).filter(Boolean));

    for (const key of keys) {
      const stats = statsByKey.get(key) ?? emptyOverviewFilterStats();
      addTransactionToOverviewFilterStats(stats, transaction);
      statsByKey.set(key, stats);
    }
  }

  return statsByKey;
}

function addTransactionToOverviewFilterStats(
  stats: OverviewFilterStats,
  transaction: BudgetTransaction,
) {
  stats.transactionCount += 1;
  stats.netCents += transaction.amountCents;

  if (transaction.amountCents >= 0) {
    stats.incomeCents += transaction.amountCents;
  } else {
    stats.expenseCents += Math.abs(transaction.amountCents);
  }
}

function compareFilterOptionsAlphabetically(
  left: { label: string; value: string },
  right: { label: string; value: string },
): number {
  return left.label.localeCompare(right.label, "fr-BE", {
    numeric: true,
    sensitivity: "base",
  });
}

function compareFilterOptionsByValueDescending(
  left: { label: string; value: string },
  right: { label: string; value: string },
): number {
  return right.value.localeCompare(left.value);
}

function compareSubcategoryOptionsAlphabetically(
  left: OverviewSubcategoryOption,
  right: OverviewSubcategoryOption,
): number {
  return (
    left.subcategoryName.localeCompare(right.subcategoryName, "fr-BE", {
      numeric: true,
      sensitivity: "base",
    }) ||
    left.categoryName.localeCompare(right.categoryName, "fr-BE", {
      numeric: true,
      sensitivity: "base",
    })
  );
}

function normalizeSelectedFilterValues(values: string[], optionValues: string[]): string[] {
  if (isNoFilterSelection(values)) {
    return [FILTER_NONE_VALUE];
  }

  if (values.length === 0) {
    return [];
  }

  const optionValueSet = new Set(optionValues);
  const nextValues = uniqueStringValues(values.filter((value) => optionValueSet.has(value)));

  return nextValues.length === optionValues.length ? [] : nextValues;
}

function normalizeVisibleSelectionValues(values: string[], allOptionValues: string[]): string[] {
  if (isNoFilterSelection(values)) {
    return [FILTER_NONE_VALUE];
  }

  if (values.length === 0) {
    return [FILTER_NONE_VALUE];
  }

  const allOptionValueSet = new Set(allOptionValues);
  const nextValues = uniqueStringValues(values.filter((value) => allOptionValueSet.has(value)));

  if (nextValues.length === 0) {
    return [FILTER_NONE_VALUE];
  }

  return nextValues.length === allOptionValues.length ? [] : nextValues;
}

function getSelectedOptionValues(selectedValues: string[], optionValues: string[]): string[] {
  if (isNoFilterSelection(selectedValues)) {
    return [];
  }

  if (selectedValues.length === 0) {
    return optionValues;
  }

  const optionValueSet = new Set(optionValues);
  return selectedValues.filter((value) => optionValueSet.has(value));
}

function isNoFilterSelection(values: string[]): boolean {
  return values.length === 1 && values[0] === FILTER_NONE_VALUE;
}

function hasNarrowFilterSelection(values: string[]): boolean {
  return values.length > 0 && !isNoFilterSelection(values);
}

function toggleOverviewSelection(
  selectedValues: string[],
  value: string,
  allOptionValues: string[],
): string[] {
  const optionUniverse = uniqueStringValues(
    allOptionValues.length > 0 ? allOptionValues : [value],
  );
  const nextSelectedValues = new Set(
    selectedValues.length === 0
      ? optionUniverse
      : isNoFilterSelection(selectedValues)
        ? []
        : selectedValues,
  );

  if (nextSelectedValues.has(value)) {
    nextSelectedValues.delete(value);
  } else {
    nextSelectedValues.add(value);
  }

  return normalizeVisibleSelectionValues([...nextSelectedValues], optionUniverse);
}

function countSelectedFilterValues(values: string[]): number {
  if (values.length === 0) {
    return 0;
  }

  return isNoFilterSelection(values) ? 1 : values.length;
}

function getAvailableTags(transactions: BudgetTransaction[]): string[] {
  return mergeTagCatalog(transactions.flatMap((transaction) => transaction.tags));
}

function mergeTagCatalog(...tagGroups: string[][]): string[] {
  const tagByKey = new Map<string, string>();

  for (const tag of tagGroups.flat()) {
    const normalizedTag = normalizeTagName(tag);
    const tagKey = getTagKey(normalizedTag);
    if (normalizedTag && !tagByKey.has(tagKey)) {
      tagByKey.set(tagKey, normalizedTag);
    }
  }

  return [...tagByKey.values()].sort((left, right) =>
    left.localeCompare(right, "fr-BE", { sensitivity: "base" }),
  );
}

function normalizeTagName(tagName: string): string {
  return tagName.replace(/\s+/g, " ").trim();
}

function getTagKey(tagName: string): string {
  return normalizeUiSearch(tagName);
}

function areTagsEqual(left: string, right: string): boolean {
  return getTagKey(left) === getTagKey(right);
}

function getTagValidationError(
  tagName: string,
  tagCatalog: string[],
  currentTagName?: string,
): string {
  if (!tagName) {
    return "Le nom du tag ne peut pas être vide.";
  }
  if (tagName.includes(",")) {
    return "Un tag ne peut pas contenir de virgule.";
  }
  if (
    tagCatalog.some(
      (tag) => areTagsEqual(tag, tagName) && (!currentTagName || !areTagsEqual(tag, currentTagName)),
    )
  ) {
    return "Ce tag existe déjà.";
  }

  return "";
}

function buildTagSettingsRows(
  transactions: BudgetTransaction[],
  categories: CategoryDefinition[],
  tagCatalog: string[],
): TagSettingsRow[] {
  const categoryNameById = new Map(categories.map((category) => [category.id, category.name]));
  const rowsByTagKey = new Map<string, TagSettingsRow>();

  for (const tag of tagCatalog) {
    rowsByTagKey.set(getTagKey(tag), {
      categoryCount: 0,
      categoryNames: [],
      netCents: 0,
      tag,
      transactionCount: 0,
    });
  }

  for (const transaction of transactions) {
    for (const tag of mergeTagCatalog(transaction.tags)) {
      const tagKey = getTagKey(tag);
      const row =
        rowsByTagKey.get(tagKey) ?? {
          categoryCount: 0,
          categoryNames: [],
          netCents: 0,
          tag,
          transactionCount: 0,
        };
      const categoryName = categoryNameById.get(transaction.categoryId) ?? transaction.categoryId;

      row.transactionCount += 1;
      row.netCents += transaction.amountCents;
      if (!row.categoryNames.includes(categoryName)) {
        row.categoryNames.push(categoryName);
        row.categoryCount = row.categoryNames.length;
      }
      if (!row.lastTransactionDate || transaction.date > row.lastTransactionDate) {
        row.lastTransactionDate = transaction.date;
      }
      rowsByTagKey.set(tagKey, row);
    }
  }

  return [...rowsByTagKey.values()]
    .map((row) => ({
      ...row,
      categoryNames: row.categoryNames.sort((left, right) =>
        left.localeCompare(right, "fr-BE", { sensitivity: "base" }),
      ),
    }))
    .sort((left, right) => left.tag.localeCompare(right.tag, "fr-BE", { sensitivity: "base" }));
}

function replaceTagInList(tags: string[], tagName: string, nextTagName: string): string[] {
  return mergeTagCatalog(
    tags.map((tag) => (areTagsEqual(tag, tagName) ? nextTagName : tag)),
  );
}

function replaceTagInSelectedValues(
  selectedTags: string[],
  tagName: string,
  nextTagName: string,
): string[] {
  if (selectedTags.length === 0 || isNoFilterSelection(selectedTags)) {
    return selectedTags;
  }

  return mergeTagCatalog(
    selectedTags.map((tag) => (areTagsEqual(tag, tagName) ? nextTagName : tag)),
  );
}

function removeTagFromSelectedValues(selectedTags: string[], tagName: string): string[] {
  if (selectedTags.length === 0 || isNoFilterSelection(selectedTags)) {
    return selectedTags;
  }

  const nextTags = selectedTags.filter((tag) => !areTagsEqual(tag, tagName));
  return nextTags.length > 0 ? nextTags : [FILTER_NONE_VALUE];
}

function renameImportStateTag(
  importState: ImportReviewState,
  tagName: string,
  nextTagName: string,
): ImportReviewState {
  return {
    ...importState,
    memoryEntries: importState.memoryEntries.map((entry) => ({
      ...entry,
      classification: {
        ...entry.classification,
        tags: replaceTagInList(entry.classification.tags, tagName, nextTagName),
      },
    })),
    rows: importState.rows.map((row) => ({
      ...row,
      classification: {
        ...row.classification,
        tags: replaceTagInList(row.classification.tags, tagName, nextTagName),
      },
    })),
  };
}

function deleteImportStateTag(importState: ImportReviewState, tagName: string): ImportReviewState {
  return {
    ...importState,
    memoryEntries: importState.memoryEntries.map((entry) => ({
      ...entry,
      classification: {
        ...entry.classification,
        tags: entry.classification.tags.filter((tag) => !areTagsEqual(tag, tagName)),
      },
    })),
    rows: importState.rows.map((row) => ({
      ...row,
      classification: {
        ...row.classification,
        tags: row.classification.tags.filter((tag) => !areTagsEqual(tag, tagName)),
      },
    })),
  };
}

function getAvailableOverviewAccounts(transactions: BudgetTransaction[]): string[] {
  return [...new Set(transactions.map((transaction) => transaction.accountId))]
    .filter(Boolean)
    .sort((left, right) => left.localeCompare(right, "fr-BE"));
}

function getSubcategoryOptions(categories: CategoryDefinition[]): OverviewSubcategoryOption[] {
  return categories
    .flatMap((category) =>
      category.subcategories.map((subcategory) => ({
        key: getSubcategoryKey(category.id, subcategory.id),
        categoryId: category.id,
        subcategoryId: subcategory.id,
        categoryName: category.name,
        subcategoryName: subcategory.name,
      })),
    )
    .sort((left, right) =>
      `${left.categoryName} ${left.subcategoryName}`.localeCompare(
        `${right.categoryName} ${right.subcategoryName}`,
        "fr-BE",
      ),
    );
}

function getAvailableYears(transactions: BudgetTransaction[]): string[] {
  return [...new Set(transactions.map((transaction) => getBudgetYearKey(transaction)))]
    .filter(Boolean)
    .sort((left, right) => right.localeCompare(left));
}

function getBudgetYearKey(transaction: BudgetTransaction): string {
  return transaction.date.slice(0, 4);
}

function getBudgetMonthKey(transaction: BudgetTransaction): string {
  return transaction.date.slice(0, 7);
}

function getSubcategoryKey(categoryId: string, subcategoryId: string): string {
  return `${categoryId}::${subcategoryId}`;
}

function countOverviewFilters(filters: OverviewFilters): number {
  return (
    countSelectedFilterValues(filters.yearKeys) +
    countSelectedFilterValues(filters.monthKeys) +
    countSelectedFilterValues(filters.accountIds) +
    countSelectedFilterValues(filters.categoryIds) +
    countSelectedFilterValues(filters.subcategoryKeys) +
    countSelectedFilterValues(filters.tags)
  );
}

function formatBytes(sizeBytes: number): string {
  if (sizeBytes < 1024) {
    return `${sizeBytes} o`;
  }
  if (sizeBytes < 1024 * 1024) {
    return `${(sizeBytes / 1024).toFixed(1)} Ko`;
  }
  return `${(sizeBytes / (1024 * 1024)).toFixed(1)} Mo`;
}

function normalizeUiSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}

function findCategoryByClassificationLabel(
  categoryLabel: string,
  categories: CategoryDefinition[],
): CategoryDefinition | undefined {
  const normalizedCategoryLabel = normalizeUiSearch(categoryLabel);
  return categories.find(
    (category) =>
      normalizeUiSearch(category.name) === normalizedCategoryLabel ||
      normalizeUiSearch(category.id) === normalizedCategoryLabel,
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
  const prunedValues = Object.entries(values).reduce<Record<string, string>>(
    (currentValues, [fieldId, value]) => {
      if (allowedFieldIds.has(fieldId)) {
        currentValues[fieldId] = value;
      }
      return currentValues;
    },
    {},
  );

  return Object.keys(prunedValues).length > 0 ? prunedValues : undefined;
}

function buildTrackedAccountBalances(
  transactions: BudgetTransaction[],
  initialBalances: Record<string, number>,
  trackedAccounts: string[],
): AccountSettingsRow[] {
  const trackedAccountSet = new Set(trackedAccounts);
  const rowByAccount = new Map<string, AccountSettingsRow>();
  for (const accountId of trackedAccounts) {
    const initialBalanceCents = initialBalances[accountId] ?? 0;
    rowByAccount.set(accountId, {
      accountId,
      balanceCents: initialBalanceCents,
      expenseCents: 0,
      incomeCents: 0,
      initialBalanceCents,
      transactionCount: 0,
    });
  }

  for (const transaction of transactions) {
    if (!trackedAccountSet.has(transaction.accountId)) {
      continue;
    }
    const row = rowByAccount.get(transaction.accountId);
    if (!row) {
      continue;
    }
    row.balanceCents += transaction.amountCents;
    row.transactionCount += transaction.sourceRowCount ?? 1;
    if (transaction.amountCents >= 0) {
      row.incomeCents += transaction.amountCents;
    } else {
      row.expenseCents += Math.abs(transaction.amountCents);
    }
    if (!row.lastTransactionDate || transaction.date > row.lastTransactionDate) {
      row.lastTransactionDate = transaction.date;
    }
  }

  return [...rowByAccount.values()].sort((left, right) =>
    left.accountId.localeCompare(right.accountId, "fr-BE"),
  );
}

function deriveInitialAccountBalances(
  checks: AccountBalanceCheck[],
): Record<string, number> {
  const earliestCheckByAccount = new Map<string, AccountBalanceCheck>();
  for (const check of checks) {
    const current = earliestCheckByAccount.get(check.accountId);
    if (
      !current ||
      check.sourcePeriodIndex < current.sourcePeriodIndex ||
      (check.sourcePeriodIndex === current.sourcePeriodIndex &&
        check.sourceRowNumber < current.sourceRowNumber)
    ) {
      earliestCheckByAccount.set(check.accountId, check);
    }
  }
  return Object.fromEntries(
    [...earliestCheckByAccount.values()].map((check) => [check.accountId, check.balanceCents]),
  );
}

function summarizeTransactions(transactions: EnrichedBudgetTransaction[]): TransactionTotals {
  return transactions.reduce<TransactionTotals>(
    (totals, transaction) => {
      if (transaction.amountCents < 0) {
        totals.expenseCents += Math.abs(transaction.amountCents);
      } else {
        totals.incomeCents += transaction.amountCents;
      }
      totals.balanceCents += transaction.amountCents;
      return totals;
    },
    {
      expenseCents: 0,
      incomeCents: 0,
      balanceCents: 0,
    },
  );
}

function formatDate(date: string): string {
  const parsedDate = new Date(`${date}T00:00:00`);
  if (Number.isNaN(parsedDate.getTime())) {
    return date;
  }

  return new Intl.DateTimeFormat("fr-BE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(parsedDate);
}

function formatShortMonthLabel(monthKey: string): string {
  const [year, month] = monthKey.split("-").map(Number);

  if (!year || !month) {
    return monthKey;
  }

  return new Intl.DateTimeFormat("fr-BE", {
    month: "short",
    year: "2-digit",
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

function formatAmount(amountCents: number): string {
  return euroFormatter.format(amountCents / 100);
}

function formatCompactAmount(amountCents: number): string {
  return compactEuroFormatter.format(amountCents / 100);
}

function formatSignedAmount(amountCents: number): string {
  return euroFormatter.format(amountCents / 100);
}

function formatNumber(value: number): string {
  return value.toLocaleString("fr-BE");
}

function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return Math.abs(count) === 1 ? singular : plural;
}

function formatCount(count: number, singular: string, plural = `${singular}s`): string {
  return `${formatNumber(count)} ${pluralize(count, singular, plural)}`;
}

function getSignedAmountToneClass(amountCents: number): string {
  if (amountCents > 0) {
    return "is-positive";
  }
  if (amountCents < 0) {
    return "is-negative";
  }
  return "is-zero";
}
