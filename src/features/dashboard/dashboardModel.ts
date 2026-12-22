import type {
  BudgetTransaction,
  CategoryDefinition,
} from "../../domain/budgetModel";

export interface DashboardMonth {
  monthKey: string;
  incomeCents: number;
  expenseCents: number;
  netCents: number;
  transactionCount: number;
}

export function currentMonthKey(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function transactionMonth(transaction: BudgetTransaction): string {
  return transaction.date.slice(0, 7);
}

export function getDashboardMonths(
  transactions: BudgetTransaction[],
  now = new Date(),
): string[] {
  const months = [...new Set(transactions.map(transactionMonth))]
    .filter((month) => /^\d{4}-(0[1-9]|1[0-2])$/.test(month))
    .sort()
    .reverse();
  return months.length ? months : [currentMonthKey(now)];
}

function offsetMonth(monthKey: string, offset: number): string {
  const [year, month] = monthKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1 + offset, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Flux réellement enregistrés : sorties brutes, remboursements dans les entrées.
 * Comme les analyses existantes, seule la catégorie "transfert" est exclue.
 * Aucun solde ni mois manquant n'est extrapolé. Les mois sans mouvement portent
 * un compte à zéro pour distinguer l'absence de données d'un solde nul.
 */
export function buildDashboardModel(
  transactions: BudgetTransaction[],
  categories: CategoryDefinition[],
  monthKey: string,
) {
  const months = Array.from({ length: 6 }, (_, index): DashboardMonth => ({
    monthKey: offsetMonth(monthKey, index - 5),
    incomeCents: 0,
    expenseCents: 0,
    netCents: 0,
    transactionCount: 0,
  }));
  const monthByKey = new Map(months.map((month) => [month.monthKey, month]));
  const monthTransactions = transactions.filter(
    (transaction) => transactionMonth(transaction) === monthKey,
  );
  const categoryById = new Map(
    categories.map((category) => [category.id, category]),
  );
  const expenseByCategory = new Map<string, number>();
  let excludedTransferCount = 0;
  for (const transaction of transactions) {
    const key = transactionMonth(transaction);
    if (transaction.categoryId === "transfert") {
      if (key === monthKey)
        excludedTransferCount += transaction.sourceRowCount ?? 1;
      continue;
    }
    const month = monthByKey.get(key);
    if (month) {
      month.transactionCount += transaction.sourceRowCount ?? 1;
      month.netCents += transaction.amountCents;
      if (transaction.amountCents > 0)
        month.incomeCents += transaction.amountCents;
      else month.expenseCents -= transaction.amountCents;
    }
    if (key === monthKey && transaction.amountCents < 0) {
      expenseByCategory.set(
        transaction.categoryId,
        (expenseByCategory.get(transaction.categoryId) ?? 0) -
          transaction.amountCents,
      );
    }
  }
  const selectedMonth = months[5];
  const expenseCategories = [...expenseByCategory]
    .map(([categoryId, amountCents]) => ({
      categoryId,
      name: categoryById.get(categoryId)?.name ?? "Sans catégorie",
      amountCents,
      share: selectedMonth.expenseCents
        ? amountCents / selectedMonth.expenseCents
        : 0,
    }))
    .sort(
      (a, b) => b.amountCents - a.amountCents || a.name.localeCompare(b.name),
    );
  const sortedTransactions = [...monthTransactions].sort(
    (a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id),
  );
  return {
    selectedMonth,
    months,
    expenseCategories,
    topCategories: expenseCategories.slice(0, 5),
    recentTransactions: sortedTransactions.slice(0, 5),
    monthRecordCount: monthTransactions.length,
    excludedTransferCount,
    latestTransactionDate: transactions.reduce<string | undefined>(
      (latest, transaction) =>
        !latest || transaction.date > latest ? transaction.date : latest,
      undefined,
    ),
  };
}
