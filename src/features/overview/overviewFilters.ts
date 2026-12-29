import type {
  BudgetTransaction,
  CategoryDefinition,
} from "../../domain/budgetModel";
import {
  buildAmountSearchTerms,
  normalizeSearchText,
} from "../../domain/textNormalization";
import {
  getAvailableMonths,
  type EnrichedBudgetTransaction,
  type TransactionSort,
} from "../../domain/transactionFilters";

export const NO_TAG_VALUE = "__budget_no_tag__";
export const NO_SUBCATEGORY_VALUE = "__budget_no_subcategory__";
const tagKey = (value: string) => value.trim().toLocaleLowerCase("fr-BE");

export const FILTER_NONE_VALUE = "__budget_filter_none__";

export interface OverviewFilters {
  yearKeys: string[];
  monthKeys: string[];
  accountIds: string[];
  categoryIds: string[];
  subcategoryKeys: string[];
  tags: string[];
}

export interface OverviewSubcategoryOption {
  key: string;
  categoryId: string;
  subcategoryId: string;
  categoryName: string;
  subcategoryName: string;
}

export interface OverviewFilterStats {
  expenseCents: number;
  incomeCents: number;
  netCents: number;
  transactionCount: number;
}

export interface OverviewOptionStats {
  accountIds: Map<string, OverviewFilterStats>;
  categoryIds: Map<string, OverviewFilterStats>;
  current: OverviewFilterStats;
  monthKeys: Map<string, OverviewFilterStats>;
  subcategoryKeys: Map<string, OverviewFilterStats>;
  tags: Map<string, OverviewFilterStats>;
  yearKeys: Map<string, OverviewFilterStats>;
}

type OverviewFilterValueCatalog = Record<keyof OverviewFilters, string[]>;

export interface OverviewFilterOption {
  label: string;
  stats?: OverviewFilterStats;
  value: string;
}

export interface OverviewOptionScope {
  yearKeys: string[];
  monthKeys: string[];
  accountIds: string[];
  allValues: OverviewFilterValueCatalog;
  categoryIds: Set<string>;
  subcategories: OverviewSubcategoryOption[];
  tags: string[];
  stats: OverviewOptionStats;
}

export function filterOverviewTransactions<T extends BudgetTransaction>(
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

    if (
      hasNarrowFilterSelection(filters.subcategoryKeys) &&
      !filters.subcategoryKeys.includes(
        transaction.subcategoryId
          ? getSubcategoryKey(transaction.categoryId, transaction.subcategoryId)
          : NO_SUBCATEGORY_VALUE,
      )
    )
      return false;
    if (
      hasNarrowFilterSelection(filters.tags) &&
      !filters.tags.some((tag) =>
        tag === NO_TAG_VALUE
          ? transaction.tags.length === 0
          : transaction.tags.some((value) => tagKey(value) === tagKey(tag)),
      )
    )
      return false;

    return true;
  });
}

export function filterTransactionsBySelectedAccounts(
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
  return transactions.filter((transaction) =>
    selectedAccountIdSet.has(transaction.accountId),
  );
}

export function filterInitialBalancesBySelectedAccounts(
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
    Object.entries(initialBalances).filter(([accountId]) =>
      selectedAccountIdSet.has(accountId),
    ),
  );
}

export function filterOverviewLedgerScope(
  transactions: EnrichedBudgetTransaction[],
  filters: OverviewFilters,
  options: { excludeCategoryIds: string[]; onlyExpenses: boolean },
): EnrichedBudgetTransaction[] {
  const excludedCategoryIds = new Set(options.excludeCategoryIds);

  return filterOverviewTransactions(transactions, filters).filter(
    (transaction) => {
      if (excludedCategoryIds.has(transaction.categoryId)) {
        return false;
      }

      if (options.onlyExpenses && transaction.amountCents >= 0) {
        return false;
      }

      return true;
    },
  );
}

export function filterAndSortOverviewLedgerTransactions(
  transactions: EnrichedBudgetTransaction[],
  search: string,
  sort: TransactionSort,
): EnrichedBudgetTransaction[] {
  const normalizedSearch = normalizeSearch(search);
  const filteredTransactions = normalizedSearch
    ? transactions.filter((transaction) =>
        matchesOverviewLedgerSearch(transaction, normalizedSearch),
      )
    : [...transactions];

  return filteredTransactions.sort((left, right) =>
    compareOverviewLedgerTransactions(left, right, sort),
  );
}

export function matchesOverviewLedgerSearch(
  transaction: EnrichedBudgetTransaction,
  normalizedSearch: string,
): boolean {
  const haystack = normalizeSearch(
    [
      transaction.description,
      transaction.originalBankLabel ?? "",
      transaction.beneficiary ?? "",
      transaction.accountId,
      transaction.categoryName,
      transaction.subcategoryName ?? "",
      transaction.tags.join(" "),
      buildAmountSearchTerms(transaction.amountCents),
    ].join(" "),
  );

  return haystack.includes(normalizedSearch);
}

export function compareOverviewLedgerTransactions(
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

export function buildOverviewOptionScope(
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
    subcategoryTransactions.map((transaction) =>
      transaction.subcategoryId
        ? getSubcategoryKey(transaction.categoryId, transaction.subcategoryId)
        : NO_SUBCATEGORY_VALUE,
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
      subcategoryKeys: getScopedSubcategories(transactions, categories).map(
        (option) => option.key,
      ),
      tags: getAvailableTags(transactions),
    },
    categoryIds: new Set(
      categoryTransactions.map((transaction) => transaction.categoryId),
    ),
    subcategories: getScopedSubcategories(transactions, categories).filter(
      (option) => availableSubcategoryKeys.has(option.key),
    ),
    tags: getAvailableTags(tagTransactions),
    stats: {
      accountIds: buildOverviewOptionStats(
        accountTransactions,
        (transaction) => [transaction.accountId],
      ),
      categoryIds: buildOverviewOptionStats(
        categoryTransactions,
        (transaction) => [transaction.categoryId],
      ),
      current: summarizeOverviewFilterTransactions(currentTransactions),
      monthKeys: buildOverviewOptionStats(monthTransactions, (transaction) => [
        getBudgetMonthKey(transaction),
      ]),
      subcategoryKeys: buildOverviewOptionStats(
        subcategoryTransactions,
        (transaction) =>
          transaction.subcategoryId
            ? [
                getSubcategoryKey(
                  transaction.categoryId,
                  transaction.subcategoryId,
                ),
              ]
            : [NO_SUBCATEGORY_VALUE],
      ),
      tags: buildOverviewOptionStats(tagTransactions, (transaction) =>
        transaction.tags.length
          ? transaction.tags.map(
              (tag) =>
                getAvailableTags(transactions).find(
                  (value) => tagKey(value) === tagKey(tag),
                ) ?? tag,
            )
          : [NO_TAG_VALUE],
      ),
      yearKeys: buildOverviewOptionStats(yearTransactions, (transaction) => [
        getBudgetYearKey(transaction),
      ]),
    },
  };
}

export function createDefaultOverviewFilters(
  referenceDate = new Date(),
  categories?: CategoryDefinition[],
): OverviewFilters {
  const defaultCategoryIds = categories
    ?.filter((category) => category.id !== "transfert")
    .map((category) => category.id);
  return {
    yearKeys: [String(referenceDate.getFullYear())],
    monthKeys: [
      `${referenceDate.getFullYear()}-${String(referenceDate.getMonth() + 1).padStart(2, "0")}`,
    ],
    accountIds: [],
    categoryIds: defaultCategoryIds
      ? defaultCategoryIds.length
        ? defaultCategoryIds
        : [FILTER_NONE_VALUE]
      : [],
    subcategoryKeys: [],
    tags: [],
  };
}

export function createAccountFocusOverviewFilters(
  accountId: string,
  transactions: BudgetTransaction[],
  referenceDate = new Date(),
): OverviewFilters {
  const currentMonthKey = formatReferenceDate(referenceDate).slice(0, 7);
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

export function normalizeOverviewFilters(
  filters: OverviewFilters,
  allValues: OverviewFilterValueCatalog,
): OverviewFilters {
  return {
    yearKeys: normalizeSelectedFilterValues(
      filters.yearKeys,
      allValues.yearKeys,
    ),
    monthKeys: normalizeSelectedFilterValues(
      filters.monthKeys,
      allValues.monthKeys,
    ),
    accountIds: normalizeSelectedFilterValues(
      filters.accountIds,
      allValues.accountIds,
    ),
    categoryIds: normalizeSelectedFilterValues(
      filters.categoryIds,
      allValues.categoryIds,
    ),
    subcategoryKeys: normalizeSelectedFilterValues(
      filters.subcategoryKeys,
      allValues.subcategoryKeys,
    ),
    tags: normalizeSelectedFilterValues(
      filters.tags.map(
        (tag) =>
          allValues.tags.find((value) => tagKey(value) === tagKey(tag)) ?? tag,
      ),
      allValues.tags,
    ),
  };
}

export function areOverviewFiltersEqual(
  left: OverviewFilters,
  right: OverviewFilters,
): boolean {
  return (
    areStringArraysEqual(left.yearKeys, right.yearKeys) &&
    areStringArraysEqual(left.monthKeys, right.monthKeys) &&
    areStringArraysEqual(left.accountIds, right.accountIds) &&
    areStringArraysEqual(left.categoryIds, right.categoryIds) &&
    areStringArraysEqual(left.subcategoryKeys, right.subcategoryKeys) &&
    areStringArraysEqual(left.tags, right.tags)
  );
}

export function areStringArraysEqual(left: string[], right: string[]): boolean {
  return (
    left.length === right.length &&
    left.every((value, index) => value === right[index])
  );
}

export function uniqueStringValues(values: string[]): string[] {
  return [...new Set(values)];
}

export function emptyOverviewFilterStats(): OverviewFilterStats {
  return {
    expenseCents: 0,
    incomeCents: 0,
    netCents: 0,
    transactionCount: 0,
  };
}

export function summarizeOverviewFilterTransactions(
  transactions: BudgetTransaction[],
): OverviewFilterStats {
  const stats = emptyOverviewFilterStats();

  for (const transaction of transactions) {
    addTransactionToOverviewFilterStats(stats, transaction);
  }

  return stats;
}

export function buildOverviewOptionStats(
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

export function addTransactionToOverviewFilterStats(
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

export function compareFilterOptionsAlphabetically(
  left: { label: string; value: string },
  right: { label: string; value: string },
): number {
  return left.label.localeCompare(right.label, "fr-BE", {
    numeric: true,
    sensitivity: "base",
  });
}

export function compareFilterOptionsByValueDescending(
  left: { label: string; value: string },
  right: { label: string; value: string },
): number {
  return right.value.localeCompare(left.value);
}

export function compareSubcategoryOptionsAlphabetically(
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

export function normalizeSelectedFilterValues(
  values: string[],
  optionValues: string[],
): string[] {
  if (isNoFilterSelection(values)) {
    return [FILTER_NONE_VALUE];
  }

  if (values.length === 0) {
    return [];
  }

  const optionValueSet = new Set(optionValues);
  const nextValues = uniqueStringValues(
    values.filter((value) => optionValueSet.has(value)),
  );

  return nextValues.length === 0
    ? [FILTER_NONE_VALUE]
    : nextValues.length === optionValues.length
      ? []
      : nextValues;
}

export function normalizeVisibleSelectionValues(
  values: string[],
  allOptionValues: string[],
): string[] {
  if (isNoFilterSelection(values)) {
    return [FILTER_NONE_VALUE];
  }

  if (values.length === 0) {
    return [FILTER_NONE_VALUE];
  }

  const allOptionValueSet = new Set(allOptionValues);
  const nextValues = uniqueStringValues(
    values.filter((value) => allOptionValueSet.has(value)),
  );

  if (nextValues.length === 0) {
    return [FILTER_NONE_VALUE];
  }

  return nextValues.length === allOptionValues.length ? [] : nextValues;
}

export function getSelectedOptionValues(
  selectedValues: string[],
  optionValues: string[],
): string[] {
  if (isNoFilterSelection(selectedValues)) {
    return [];
  }

  if (selectedValues.length === 0) {
    return optionValues;
  }

  const optionValueSet = new Set(optionValues);
  return selectedValues.filter((value) => optionValueSet.has(value));
}

export function isNoFilterSelection(values: string[]): boolean {
  return values.length === 1 && values[0] === FILTER_NONE_VALUE;
}

export function hasNarrowFilterSelection(values: string[]): boolean {
  return values.length > 0 && !isNoFilterSelection(values);
}

export function toggleOverviewSelection(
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

  return normalizeVisibleSelectionValues(
    [...nextSelectedValues],
    optionUniverse,
  );
}

export function countSelectedFilterValues(values: string[]): number {
  if (values.length === 0) {
    return 0;
  }

  return isNoFilterSelection(values) ? 1 : values.length;
}

export function getAvailableOverviewAccounts(
  transactions: BudgetTransaction[],
): string[] {
  return [...new Set(transactions.map((transaction) => transaction.accountId))]
    .filter(Boolean)
    .sort((left, right) => left.localeCompare(right, "fr-BE"));
}

export function getSubcategoryOptions(
  categories: CategoryDefinition[],
): OverviewSubcategoryOption[] {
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

export function getAvailableYears(transactions: BudgetTransaction[]): string[] {
  return [
    ...new Set(
      transactions.map((transaction) => getBudgetYearKey(transaction)),
    ),
  ]
    .filter(Boolean)
    .sort((left, right) => right.localeCompare(left));
}

export function getBudgetYearKey(transaction: BudgetTransaction): string {
  return transaction.date.slice(0, 4);
}

export function getBudgetMonthKey(transaction: BudgetTransaction): string {
  return transaction.date.slice(0, 7);
}

export function getSubcategoryKey(
  categoryId: string,
  subcategoryId: string,
): string {
  return `${categoryId}::${subcategoryId}`;
}

export function countOverviewFilters(filters: OverviewFilters): number {
  return (
    countSelectedFilterValues(filters.yearKeys) +
    countSelectedFilterValues(filters.monthKeys) +
    countSelectedFilterValues(filters.accountIds) +
    countSelectedFilterValues(filters.categoryIds) +
    countSelectedFilterValues(filters.subcategoryKeys) +
    countSelectedFilterValues(filters.tags)
  );
}

function normalizeSearch(value: string): string {
  return normalizeSearchText(value);
}

function getAvailableTags(transactions: BudgetTransaction[]): string[] {
  const labels = new Map<string, string>();
  for (const tag of transactions.flatMap((t) => t.tags))
    if (tag.trim() && !labels.has(tagKey(tag)))
      labels.set(tagKey(tag), tag.trim());
  return [...labels.values()]
    .sort((a, b) => a.localeCompare(b, "fr-BE"))
    .concat(transactions.some((t) => !t.tags.length) ? [NO_TAG_VALUE] : []);
}
function getScopedSubcategories(
  transactions: BudgetTransaction[],
  categories: CategoryDefinition[],
): OverviewSubcategoryOption[] {
  return [
    ...getSubcategoryOptions(categories),
    ...(transactions.some((t) => !t.subcategoryId)
      ? [
          {
            key: NO_SUBCATEGORY_VALUE,
            categoryId: "",
            subcategoryId: "",
            categoryName: "",
            subcategoryName: "Sans sous-catégorie",
          },
        ]
      : []),
  ];
}

function formatReferenceDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
