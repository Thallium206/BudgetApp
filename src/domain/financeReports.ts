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
  const categoryById = new Map(
    categories.map((category) => [category.id, category]),
  );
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

  const netRows = [...rowByCategory.values()].filter(
    (row) => row.netAmountCents !== 0,
  );
  const totalAbsoluteNetCents = netRows.reduce(
    (sum, row) => sum + Math.abs(row.netAmountCents),
    0,
  );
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
      share:
        totalAbsoluteNetCents === 0
          ? 0
          : Math.abs(row.netAmountCents) / totalAbsoluteNetCents,
      subcategories: [...row.subcategoryById.values()]
        .filter((subcategory) => subcategory.amountCents !== 0)
        .sort(
          (left, right) =>
            Math.abs(right.amountCents) - Math.abs(left.amountCents),
        ),
    }))
    .sort(
      (left, right) => Math.abs(right.amountCents) - Math.abs(left.amountCents),
    );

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
  toleranceCents = 0,
): CategoryBalanceAlert[] {
  const alertCategories = categories.filter(
    (category) => category.balanceAlertEnabled,
  );
  if (alertCategories.length === 0) {
    return [];
  }

  const balanceByCategory = new Map<
    string,
    { balanceCents: number; transactionCount: number }
  >();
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
    .filter(
      (alert) => Math.abs(alert.balanceCents) > Math.max(0, toleranceCents),
    )
    .sort(
      (left, right) =>
        Math.abs(right.balanceCents) - Math.abs(left.balanceCents),
    );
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

function buildRollingAccountBalances(
  transactions: BudgetTransaction[],
): AccountBalanceRow[] {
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
    return (
      transaction.sourceRowNumber <= balanceCheck.closingBalanceSourceRowNumber
    );
  }

  return matchesKnownPeriod || transaction.date >= balanceCheck.date;
}

function compareBalanceChecks(
  left: AccountBalanceCheck,
  right: AccountBalanceCheck,
): number {
  const periodIndexComparison =
    left.sourcePeriodIndex - right.sourcePeriodIndex;
  if (periodIndexComparison !== 0) {
    return periodIndexComparison;
  }

  const periodComparison = left.sourcePeriodKey.localeCompare(
    right.sourcePeriodKey,
  );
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
