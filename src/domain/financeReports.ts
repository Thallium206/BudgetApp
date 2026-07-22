import type {
  AccountBalanceCheck,
  BudgetTransaction,
  CategoryDefinition,
} from "./budgetModel";

export interface ExpenseReportOptions {
  excludeTransferCategoryIds?: string[];
}

export interface ExpenseCategoryRow {
  categoryId: string;
  categoryName: string;
  color: string;
  amountCents: number;
  transactionCount: number;
  share: number;
  subcategories: ExpenseSubcategoryRow[];
}

export interface ExpenseSubcategoryRow {
  subcategoryId: string;
  subcategoryName: string;
  amountCents: number;
  transactionCount: number;
}

export interface ExpenseReport {
  totalAbsoluteNetCents: number;
  totalExpenseCents: number;
  totalIncomeCents: number;
  totalNetCents: number;
  ignoredTransferCents: number;
  rows: ExpenseCategoryRow[];
}

export interface CategoryBalanceAlert {
  categoryId: string;
  categoryName: string;
  color: string;
  balanceCents: number;
  transactionCount: number;
}

export interface BudgetManagementSummaryOptions {
  availableMonthKeys: string[];
  selectedMonthKeys?: string[];
  excludeCategoryIds?: string[];
}

export interface BudgetManagementSummary {
  referenceMonthKeys: string[];
  referencePeriodLabel: string;
  currentExpenseCents: number;
  previousPeriodLabel: string;
  previousMonthCount: number;
  previousExpenseCents: number;
  previousDeltaCents: number;
  recentAverageExpenseCents: number;
  recentAverageMonthCount: number;
  forecastMonthKey: string;
  forecastMonthLabel: string;
  forecastExpenseCents: number;
  alerts: BudgetManagementAlert[];
}

export interface BudgetManagementAlert {
  id: string;
  title: string;
  detail: string;
  amountCents?: number;
  categoryColor?: string;
  tone: "warning" | "info";
}

export interface AccountBalanceRow {
  accountId: string;
  balanceCents: number;
  incomeCents: number;
  expenseCents: number;
  transactionCount: number;
  lastTransactionDate?: string;
  openingBalanceCents?: number;
  openingBalanceDate?: string;
  balancePeriodKey?: string;
  balancePeriodLabel?: string;
}

export function buildExpenseReport(
  transactions: BudgetTransaction[],
  categories: CategoryDefinition[],
  options: ExpenseReportOptions = {},
): ExpenseReport {
  const categoryById = new Map(categories.map((category) => [category.id, category]));
  const transferIds = new Set(options.excludeTransferCategoryIds ?? []);
  const rowByCategory = new Map<string, MutableExpenseCategoryRow>();
  let totalIncomeCents = 0;
  let ignoredTransferCents = 0;
  let totalNetCents = 0;

  for (const transaction of transactions) {
    const rowCount = transaction.sourceRowCount ?? 1;
    if (transferIds.has(transaction.categoryId)) {
      if (transaction.amountCents < 0) {
        ignoredTransferCents += Math.abs(transaction.amountCents);
      }
      continue;
    }

    totalNetCents += transaction.amountCents;

    if (transaction.amountCents > 0) {
      totalIncomeCents += transaction.amountCents;
    }

    const category = categoryById.get(transaction.categoryId);
    const categoryName = category?.name ?? "Sans catégorie";
    const color = category?.color ?? "#7b8794";
    const row =
      rowByCategory.get(transaction.categoryId) ??
      createMutableCategoryRow(transaction.categoryId, categoryName, color);

    row.netAmountCents += transaction.amountCents;
    row.transactionCount += rowCount;

    if (transaction.subcategoryId) {
      const subcategory = category?.subcategories.find(
        (candidate) => candidate.id === transaction.subcategoryId,
      );
      const subcategoryName = subcategory?.name ?? "Sous-catégorie inconnue";
      const subcategoryRow =
        row.subcategoryById.get(transaction.subcategoryId) ??
        createMutableSubcategoryRow(transaction.subcategoryId, subcategoryName);
      subcategoryRow.amountCents += transaction.amountCents;
      subcategoryRow.transactionCount += rowCount;
      row.subcategoryById.set(transaction.subcategoryId, subcategoryRow);
    }

    rowByCategory.set(transaction.categoryId, row);
  }

  const netRows = [...rowByCategory.values()].filter((row) => row.netAmountCents !== 0);
  const totalAbsoluteNetCents = netRows.reduce((sum, row) => sum + Math.abs(row.netAmountCents), 0);
  const totalExpenseCents = netRows
    .filter((row) => row.netAmountCents < 0)
    .reduce((sum, row) => sum + Math.abs(row.netAmountCents), 0);

  const rows = netRows
    .map((row) => ({
      categoryId: row.categoryId,
      categoryName: row.categoryName,
      color: row.color,
      amountCents: row.netAmountCents,
      transactionCount: row.transactionCount,
      share: totalAbsoluteNetCents === 0 ? 0 : Math.abs(row.netAmountCents) / totalAbsoluteNetCents,
      subcategories: [...row.subcategoryById.values()]
        .filter((subcategory) => subcategory.amountCents !== 0)
        .sort((left, right) => Math.abs(right.amountCents) - Math.abs(left.amountCents)),
    }))
    .sort((left, right) => Math.abs(right.amountCents) - Math.abs(left.amountCents));

  return {
    totalAbsoluteNetCents,
    totalExpenseCents,
    totalIncomeCents,
    totalNetCents,
    ignoredTransferCents,
    rows,
  };
}

export function buildCategoryBalanceAlerts(
  transactions: BudgetTransaction[],
  categories: CategoryDefinition[],
): CategoryBalanceAlert[] {
  const alertCategories = categories.filter((category) => category.balanceAlertEnabled);
  if (alertCategories.length === 0) {
    return [];
  }

  const balanceByCategory = new Map<string, { balanceCents: number; transactionCount: number }>();
  for (const transaction of transactions) {
    const current = balanceByCategory.get(transaction.categoryId) ?? {
      balanceCents: 0,
      transactionCount: 0,
    };
    current.balanceCents += transaction.amountCents;
    current.transactionCount += transaction.sourceRowCount ?? 1;
    balanceByCategory.set(transaction.categoryId, current);
  }

  return alertCategories
    .map((category) => {
      const balance = balanceByCategory.get(category.id) ?? {
        balanceCents: 0,
        transactionCount: 0,
      };
      return {
        categoryId: category.id,
        categoryName: category.name,
        color: category.color,
        balanceCents: balance.balanceCents,
        transactionCount: balance.transactionCount,
      };
    })
    .filter((alert) => alert.balanceCents !== 0)
    .sort((left, right) => Math.abs(right.balanceCents) - Math.abs(left.balanceCents));
}

export function buildBudgetManagementSummary(
  transactions: BudgetTransaction[],
  categories: CategoryDefinition[],
  options: BudgetManagementSummaryOptions,
): BudgetManagementSummary {
  const excludedCategoryIds = new Set(options.excludeCategoryIds ?? []);
  const monthKeys = [...new Set(options.availableMonthKeys)].sort();
  const availableMonthKeySet = new Set(monthKeys);
  const selectedMonthKeys = (options.selectedMonthKeys ?? [])
    .filter((monthKey) => monthKeys.includes(monthKey))
    .sort();
  const referenceMonthKeys =
    selectedMonthKeys.length > 0 ? selectedMonthKeys : monthKeys.slice(-1);
  const firstReferenceMonth = referenceMonthKeys[0] ?? "";
  const lastReferenceMonth = referenceMonthKeys[referenceMonthKeys.length - 1] ?? "";
  const referenceLength = Math.max(referenceMonthKeys.length, 1);
  const previousMonthKeys = getPreviousMonthKeys(firstReferenceMonth, referenceLength).filter(
    (monthKey) => availableMonthKeySet.has(monthKey),
  );
  const recentAverageMonthKeys = getPreviousMonthKeys(firstReferenceMonth, 3).filter((monthKey) =>
    availableMonthKeySet.has(monthKey),
  );
  const forecastBaseMonthKeys = [
    ...getPreviousMonthKeys(lastReferenceMonth, 2),
    lastReferenceMonth,
  ].filter((monthKey) => monthKey && availableMonthKeySet.has(monthKey));
  const forecastMonthKey = lastReferenceMonth ? addMonths(lastReferenceMonth, 1) : "";
  const forecastLastYearMonthKey = forecastMonthKey ? addMonths(forecastMonthKey, -12) : "";
  const categoryById = new Map(categories.map((category) => [category.id, category]));
  const monthCategoryNetAmount = new Map<string, Map<string, number>>();
  const monthExpense = new Map<string, number>();
  const monthCategoryExpense = new Map<string, Map<string, number>>();

  for (const transaction of transactions) {
    if (excludedCategoryIds.has(transaction.categoryId)) {
      continue;
    }

    const monthKey = getTransactionMonthKey(transaction);
    const categoryNetAmount = monthCategoryNetAmount.get(monthKey) ?? new Map<string, number>();
    categoryNetAmount.set(
      transaction.categoryId,
      (categoryNetAmount.get(transaction.categoryId) ?? 0) + transaction.amountCents,
    );
    monthCategoryNetAmount.set(monthKey, categoryNetAmount);
  }

  for (const [monthKey, categoryNetAmount] of monthCategoryNetAmount.entries()) {
    const categoryExpense = new Map<string, number>();
    for (const [categoryId, netAmountCents] of categoryNetAmount.entries()) {
      if (netAmountCents >= 0) {
        continue;
      }

      const amountCents = Math.abs(netAmountCents);
      monthExpense.set(monthKey, (monthExpense.get(monthKey) ?? 0) + amountCents);
      categoryExpense.set(categoryId, amountCents);
    }

    monthCategoryExpense.set(monthKey, categoryExpense);
  }

  const currentExpenseCents = sumMonths(monthExpense, referenceMonthKeys);
  const previousExpenseCents = sumMonths(monthExpense, previousMonthKeys);
  const recentAverageExpenseCents = averageMonths(monthExpense, recentAverageMonthKeys);
  const forecastRecentAverageCents = averageMonths(monthExpense, forecastBaseMonthKeys);
  const lastYearForecastExpenseCents = monthExpense.get(forecastLastYearMonthKey);
  const forecastExpenseCents =
    lastYearForecastExpenseCents === undefined
      ? forecastRecentAverageCents
      : Math.round((forecastRecentAverageCents + lastYearForecastExpenseCents) / 2);

  return {
    referenceMonthKeys,
    referencePeriodLabel: formatMonthRange(referenceMonthKeys),
    currentExpenseCents,
    previousPeriodLabel: formatMonthRange(previousMonthKeys),
    previousMonthCount: previousMonthKeys.length,
    previousExpenseCents,
    previousDeltaCents: currentExpenseCents - previousExpenseCents,
    recentAverageExpenseCents,
    recentAverageMonthCount: recentAverageMonthKeys.length,
    forecastMonthKey,
    forecastMonthLabel: formatMonthKey(forecastMonthKey),
    forecastExpenseCents,
    alerts: buildManagementAlerts({
      categoryById,
      currentExpenseCents,
      forecastMonthKey,
      monthCategoryExpense,
      recentAverageExpenseCents,
      referenceLength,
      referenceMonthKeys,
    }),
  };
}

export function buildAccountBalances(
  transactions: BudgetTransaction[],
  balanceChecks: AccountBalanceCheck[] = [],
): AccountBalanceRow[] {
  if (balanceChecks.length === 0) {
    return buildRollingAccountBalances(transactions);
  }

  const latestCheckByAccount = new Map<string, AccountBalanceCheck>();
  for (const check of balanceChecks) {
    const currentCheck = latestCheckByAccount.get(check.accountId);
    if (!currentCheck || compareBalanceChecks(check, currentCheck) > 0) {
      latestCheckByAccount.set(check.accountId, check);
    }
  }

  const rowByAccount = new Map<string, AccountBalanceRow>();

  for (const check of latestCheckByAccount.values()) {
    rowByAccount.set(check.accountId, {
      accountId: check.accountId,
      balanceCents: check.balanceCents,
      incomeCents: 0,
      expenseCents: 0,
      transactionCount: 0,
      lastTransactionDate: check.date,
      openingBalanceCents: check.balanceCents,
      openingBalanceDate: check.date,
      balancePeriodKey: check.sourcePeriodKey,
      balancePeriodLabel: check.sourcePeriodLabel,
    });
  }

  for (const transaction of transactions) {
    const balanceCheck = latestCheckByAccount.get(transaction.accountId);
    if (balanceCheck && !belongsToBalancePeriod(transaction, balanceCheck)) {
      continue;
    }

    const row =
      rowByAccount.get(transaction.accountId) ??
      createAccountBalanceRow(transaction.accountId);

    addTransactionToBalanceRow(row, transaction);
    rowByAccount.set(transaction.accountId, row);
  }

  for (const check of latestCheckByAccount.values()) {
    const row = rowByAccount.get(check.accountId);
    if (row && check.closingBalanceCents !== undefined) {
      row.balanceCents = check.closingBalanceCents;
    }
  }

  return [...rowByAccount.values()].sort((left, right) =>
    left.accountId.localeCompare(right.accountId, "fr-BE"),
  );
}

interface MutableExpenseCategoryRow {
  categoryId: string;
  categoryName: string;
  color: string;
  netAmountCents: number;
  transactionCount: number;
  subcategoryById: Map<string, ExpenseSubcategoryRow>;
}

function createMutableCategoryRow(
  categoryId: string,
  categoryName: string,
  color: string,
): MutableExpenseCategoryRow {
  return {
    categoryId,
    categoryName,
    color,
    netAmountCents: 0,
    transactionCount: 0,
    subcategoryById: new Map(),
  };
}

function buildManagementAlerts({
  categoryById,
  currentExpenseCents,
  forecastMonthKey,
  monthCategoryExpense,
  recentAverageExpenseCents,
  referenceLength,
  referenceMonthKeys,
}: {
  categoryById: Map<string, CategoryDefinition>;
  currentExpenseCents: number;
  forecastMonthKey: string;
  monthCategoryExpense: Map<string, Map<string, number>>;
  recentAverageExpenseCents: number;
  referenceLength: number;
  referenceMonthKeys: string[];
}): BudgetManagementAlert[] {
  const alerts: BudgetManagementAlert[] = [];
  const currentMonthlyAverage = Math.round(currentExpenseCents / referenceLength);

  if (
    recentAverageExpenseCents > 0 &&
    currentMonthlyAverage > recentAverageExpenseCents * 1.25 &&
    currentMonthlyAverage - recentAverageExpenseCents >= 20000
  ) {
    alerts.push({
      id: "current-above-average",
      title: "Sorties nettes au-dessus du rythme récent",
      detail: `${formatMonthRange(referenceMonthKeys)} dépasse la moyenne récente de ${formatCentsForAlert(
        currentMonthlyAverage - recentAverageExpenseCents,
      )} par mois.`,
      amountCents: currentMonthlyAverage - recentAverageExpenseCents,
      tone: "warning",
    });
  }

  const seasonalAlerts = buildSeasonalAlerts({
    categoryById,
    forecastMonthKey,
    monthCategoryExpense,
  });

  return [...alerts, ...seasonalAlerts].slice(0, 4);
}

function buildSeasonalAlerts({
  categoryById,
  forecastMonthKey,
  monthCategoryExpense,
}: {
  categoryById: Map<string, CategoryDefinition>;
  forecastMonthKey: string;
  monthCategoryExpense: Map<string, Map<string, number>>;
}): BudgetManagementAlert[] {
  const categoryTotals = new Map<string, number>();
  const categoryMonthCounts = new Map<string, number>();

  for (const categoryExpense of monthCategoryExpense.values()) {
    for (const [categoryId, amountCents] of categoryExpense.entries()) {
      categoryTotals.set(categoryId, (categoryTotals.get(categoryId) ?? 0) + amountCents);
      categoryMonthCounts.set(categoryId, (categoryMonthCounts.get(categoryId) ?? 0) + 1);
    }
  }

  const alerts: BudgetManagementAlert[] = [];
  for (let monthOffset = 1; monthOffset <= 3; monthOffset += 1) {
    const targetMonthKey = addMonths(forecastMonthKey, monthOffset - 1);
    const lastYearMonthKey = addMonths(targetMonthKey, -12);
    const lastYearCategoryExpense = monthCategoryExpense.get(lastYearMonthKey);
    if (!lastYearCategoryExpense) {
      continue;
    }

    for (const [categoryId, amountCents] of lastYearCategoryExpense.entries()) {
      const categoryAverage = Math.round(
        (categoryTotals.get(categoryId) ?? 0) / Math.max(categoryMonthCounts.get(categoryId) ?? 1, 1),
      );

      if (amountCents < 15000 || amountCents < categoryAverage * 1.35) {
        continue;
      }

      const category = categoryById.get(categoryId);
      const categoryName = category?.name ?? "Sans catégorie";
      alerts.push({
        id: `seasonal-${targetMonthKey}-${categoryId}`,
        title: `${categoryName} à anticiper en ${formatMonthKey(targetMonthKey)}`,
        detail: `À la même période l'an dernier: ${formatCentsForAlert(
          amountCents,
        )}, nettement au-dessus du niveau habituel.`,
        amountCents,
        categoryColor: category?.color,
        tone: "info",
      });
    }
  }

  return alerts.sort((left, right) => (right.amountCents ?? 0) - (left.amountCents ?? 0));
}

function getTransactionMonthKey(transaction: BudgetTransaction): string {
  return transaction.date.slice(0, 7);
}

function sumMonths(monthExpense: Map<string, number>, monthKeys: string[]): number {
  return monthKeys.reduce((sum, monthKey) => sum + (monthExpense.get(monthKey) ?? 0), 0);
}

function averageMonths(monthExpense: Map<string, number>, monthKeys: string[]): number {
  if (monthKeys.length === 0) {
    return 0;
  }

  return Math.round(sumMonths(monthExpense, monthKeys) / monthKeys.length);
}

function getPreviousMonthKeys(firstMonthKey: string, count: number): string[] {
  if (!firstMonthKey) {
    return [];
  }

  return Array.from({ length: count }, (_, index) =>
    addMonths(firstMonthKey, index - count),
  );
}

function addMonths(monthKey: string, offset: number): string {
  const [year, month] = monthKey.split("-").map(Number);
  if (!year || !month) {
    return "";
  }

  const date = new Date(Date.UTC(year, month - 1 + offset, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function formatMonthRange(monthKeys: string[]): string {
  if (monthKeys.length === 0) {
    return "Période indisponible";
  }

  const sortedMonthKeys = [...monthKeys].sort();
  if (monthKeys.length === 1) {
    return formatMonthKey(sortedMonthKeys[0]);
  }

  if (!hasConsecutiveMonthKeys(sortedMonthKeys)) {
    return formatMonthCount(sortedMonthKeys.length);
  }

  return `${formatMonthKey(sortedMonthKeys[0])} - ${formatMonthKey(
    sortedMonthKeys[sortedMonthKeys.length - 1],
  )}`;
}

function formatMonthKey(monthKey: string): string {
  const [year, month] = monthKey.split("-").map(Number);
  if (!year || !month) {
    return "mois indisponible";
  }

  return new Intl.DateTimeFormat("fr-BE", {
    month: "long",
    year: "numeric",
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

function formatMonthCount(monthCount: number): string {
  const formattedMonthCount = monthCount.toLocaleString("fr-BE");
  return monthCount === 1
    ? `${formattedMonthCount} mois sélectionné`
    : `${formattedMonthCount} mois sélectionnés`;
}

function formatCentsForAlert(amountCents: number): string {
  return new Intl.NumberFormat("fr-BE", {
    style: "currency",
    currency: "EUR",
    signDisplay: "never",
  }).format(amountCents / 100);
}

function hasConsecutiveMonthKeys(monthKeys: string[]): boolean {
  return monthKeys.every((monthKey, index) => {
    if (index === 0) {
      return true;
    }

    return monthKey === addMonths(monthKeys[index - 1], 1);
  });
}

function buildRollingAccountBalances(transactions: BudgetTransaction[]): AccountBalanceRow[] {
  const rowByAccount = new Map<string, AccountBalanceRow>();

  for (const transaction of transactions) {
    const row =
      rowByAccount.get(transaction.accountId) ??
      createAccountBalanceRow(transaction.accountId);

    addTransactionToBalanceRow(row, transaction);
    rowByAccount.set(transaction.accountId, row);
  }

  return [...rowByAccount.values()].sort((left, right) =>
    left.accountId.localeCompare(right.accountId, "fr-BE"),
  );
}

function addTransactionToBalanceRow(
  row: AccountBalanceRow,
  transaction: BudgetTransaction,
): void {
  const rowCount = transaction.sourceRowCount ?? 1;

  row.balanceCents += transaction.amountCents;
  row.transactionCount += rowCount;
  if (transaction.amountCents > 0) {
    row.incomeCents += transaction.amountCents;
  } else {
    row.expenseCents += Math.abs(transaction.amountCents);
  }

  if (!row.lastTransactionDate || transaction.date > row.lastTransactionDate) {
    row.lastTransactionDate = transaction.date;
  }
}

function belongsToBalancePeriod(
  transaction: BudgetTransaction,
  balanceCheck: AccountBalanceCheck,
): boolean {
  let matchesKnownPeriod = false;

  if (transaction.sourcePeriodKey && balanceCheck.sourcePeriodKey) {
    if (transaction.sourcePeriodKey !== balanceCheck.sourcePeriodKey) {
      return false;
    }
    matchesKnownPeriod = true;
  }

  if (transaction.sourceSheet && balanceCheck.sourceSheet) {
    if (transaction.sourceSheet !== balanceCheck.sourceSheet) {
      return false;
    }
    matchesKnownPeriod = true;
  }

  if (
    balanceCheck.closingBalanceSourceRowNumber !== undefined &&
    transaction.sourceRowNumber !== undefined
  ) {
    return transaction.sourceRowNumber <= balanceCheck.closingBalanceSourceRowNumber;
  }

  return matchesKnownPeriod || transaction.date >= balanceCheck.date;
}

function compareBalanceChecks(
  left: AccountBalanceCheck,
  right: AccountBalanceCheck,
): number {
  const periodIndexComparison = left.sourcePeriodIndex - right.sourcePeriodIndex;
  if (periodIndexComparison !== 0) {
    return periodIndexComparison;
  }

  const periodComparison = left.sourcePeriodKey.localeCompare(right.sourcePeriodKey);
  if (periodComparison !== 0) {
    return periodComparison;
  }

  const dateComparison = left.date.localeCompare(right.date);
  if (dateComparison !== 0) {
    return dateComparison;
  }

  return left.sourceRowNumber - right.sourceRowNumber;
}

function createMutableSubcategoryRow(
  subcategoryId: string,
  subcategoryName: string,
): ExpenseSubcategoryRow {
  return {
    subcategoryId,
    subcategoryName,
    amountCents: 0,
    transactionCount: 0,
  };
}

function createAccountBalanceRow(accountId: string): AccountBalanceRow {
  return {
    accountId,
    balanceCents: 0,
    incomeCents: 0,
    expenseCents: 0,
    transactionCount: 0,
  };
}
