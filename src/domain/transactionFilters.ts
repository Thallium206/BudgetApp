import type { BudgetTransaction, CategoryDefinition } from "./budgetModel";
import {
  buildAmountSearchTerms,
  normalizeSearchText,
} from "./textNormalization";

export type TransactionSortKey =
  "date" | "month" | "description" | "category" | "account" | "amount";
export type SortDirection = "asc" | "desc";

export interface TransactionFilters {
  month: string;
  categoryId: string;
  accountId: string;
  search: string;
  onlyExpenses: boolean;
}

export interface TransactionSort {
  key: TransactionSortKey;
  direction: SortDirection;
}

export interface EnrichedBudgetTransaction extends BudgetTransaction {
  categoryName: string;
  subcategoryName?: string;
  monthKey: string;
  monthLabel: string;
}

export const defaultTransactionFilters: TransactionFilters = {
  month: "all",
  categoryId: "all",
  accountId: "all",
  search: "",
  onlyExpenses: false,
};

export const defaultTransactionSort: TransactionSort = {
  key: "date",
  direction: "desc",
};

export function enrichTransactions(
  transactions: BudgetTransaction[],
  categories: CategoryDefinition[],
): EnrichedBudgetTransaction[] {
  const categoryById = new Map(
    categories.map((category) => [category.id, category]),
  );

  return transactions.map((transaction) => {
    const category = categoryById.get(transaction.categoryId);
    const subcategory = category?.subcategories.find(
      (candidate) => candidate.id === transaction.subcategoryId,
    );

    return {
      ...transaction,
      categoryName: category?.name ?? "Sans catégorie",
      subcategoryName: subcategory?.name,
      monthKey: getTransactionMonthKey(transaction),
      monthLabel: getTransactionMonthLabel(transaction),
    };
  });
}

export function getAvailableMonths(
  transactions: BudgetTransaction[],
): string[] {
  return [
    ...new Set(
      transactions.map((transaction) => getTransactionMonthKey(transaction)),
    ),
  ]
    .filter(Boolean)
    .sort((left, right) => right.localeCompare(left));
}

export function getAvailableAccounts(
  transactions: BudgetTransaction[],
): string[] {
  return [...new Set(transactions.map((transaction) => transaction.accountId))]
    .filter(Boolean)
    .sort((left, right) => left.localeCompare(right, "fr-BE"));
}

export function filterAndSortTransactions(
  transactions: EnrichedBudgetTransaction[],
  filters: TransactionFilters,
  sort: TransactionSort,
): EnrichedBudgetTransaction[] {
  const normalizedSearch = normalizeSearch(filters.search);

  return transactions
    .filter((transaction) => {
      if (filters.onlyExpenses && transaction.amountCents >= 0) {
        return false;
      }
      if (filters.month !== "all" && transaction.monthKey !== filters.month) {
        return false;
      }
      if (
        filters.categoryId !== "all" &&
        transaction.categoryId !== filters.categoryId
      ) {
        return false;
      }
      if (
        filters.accountId !== "all" &&
        transaction.accountId !== filters.accountId
      ) {
        return false;
      }
      if (normalizedSearch && !matchesSearch(transaction, normalizedSearch)) {
        return false;
      }
      return true;
    })
    .sort((left, right) => compareTransactions(left, right, sort));
}

export function toggleSort(
  currentSort: TransactionSort,
  key: TransactionSortKey,
): TransactionSort {
  if (currentSort.key !== key) {
    return {
      key,
      direction: key === "amount" ? "asc" : "desc",
    };
  }

  return {
    key,
    direction: currentSort.direction === "asc" ? "desc" : "asc",
  };
}

export function formatMonthLabel(monthOrDate: string): string {
  const monthKey =
    monthOrDate.length >= 7 ? monthOrDate.slice(0, 7) : monthOrDate;
  const [year, month] = monthKey.split("-").map(Number);

  if (!year || !month) {
    return monthOrDate;
  }

  return new Intl.DateTimeFormat("fr-BE", {
    month: "long",
    year: "numeric",
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

function compareTransactions(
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

function matchesSearch(
  transaction: EnrichedBudgetTransaction,
  normalizedSearch: string,
): boolean {
  const haystack = normalizeSearch(
    [
      transaction.description,
      transaction.accountId,
      transaction.categoryName,
      transaction.subcategoryName ?? "",
      transaction.tags.join(" "),
      buildAmountSearchTerms(transaction.amountCents),
    ].join(" "),
  );

  return haystack.includes(normalizedSearch);
}

function normalizeSearch(value: string): string {
  return normalizeSearchText(value);
}

function getTransactionMonthKey(transaction: BudgetTransaction): string {
  return transaction.date.slice(0, 7);
}

function getTransactionMonthLabel(transaction: BudgetTransaction): string {
  return formatMonthLabel(transaction.date);
}
