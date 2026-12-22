import type {
  BudgetTransaction,
  CategoryCustomFieldDefinition,
  CategoryDefinition,
  SubcategoryDefinition,
} from "../../domain/budgetModel";
import { removeDiacritics } from "../../domain/textNormalization";
import { formatMonthLabel } from "../../domain/transactionFilters";
import { formatAmountInputValue } from "../../shared/formValues";
import {
  getBudgetMonthKey,
  getBudgetYearKey,
  getSubcategoryKey,
  isNoFilterSelection,
  type OverviewFilters,
} from "./overviewFilters";

export interface TransactionTotals {
  expenseCents: number;
  incomeCents: number;
  balanceCents: number;
}

export interface TransactionEditDraft {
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

export type BatchEditField =
  | "accountId"
  | "amountCents"
  | "beneficiary"
  | "categoryId"
  | "date"
  | "description"
  | "subcategoryId"
  | "tagsAdd"
  | "tagsReplace";

export interface TransactionBatchEditDraft {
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

export const batchEditFieldOrder: BatchEditField[] = [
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
export const defaultTransactionBatchEditDraft: TransactionBatchEditDraft = {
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

export function createTransactionEditDraft(
  transaction: BudgetTransaction,
): TransactionEditDraft {
  return {
    accountId: transaction.accountId,
    amountValue: formatAmountInputValue(transaction.amountCents),
    beneficiary: transaction.beneficiary ?? "",
    categoryId: transaction.categoryId,
    customFields: transaction.customFields
      ? { ...transaction.customFields }
      : {},
    date: transaction.date,
    description: transaction.description,
    originalBankLabel: transaction.originalBankLabel ?? "",
    subcategoryId: transaction.subcategoryId ?? "",
    tagsValue: transaction.tags.join(", "),
  };
}

export function createTransactionBatchEditDraft(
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
      getCommonTransactionValue(
        transactions,
        (transaction) => transaction.accountId,
      ) ?? "",
    amountValue:
      commonAmountCents === undefined
        ? ""
        : formatAmountInputValue(commonAmountCents),
    beneficiary:
      getCommonTransactionValue(
        transactions,
        (transaction) => transaction.beneficiary ?? "",
      ) ?? "",
    categoryId: commonCategoryId ?? "",
    date:
      getCommonTransactionValue(
        transactions,
        (transaction) => transaction.date,
      ) ?? "",
    description:
      getCommonTransactionValue(
        transactions,
        (transaction) => transaction.description,
      ) ?? "",
    subcategoryId: commonCategoryId
      ? (getCommonTransactionValue(
          transactions,
          (transaction) => transaction.subcategoryId ?? "",
        ) ?? "")
      : "",
    tagsReplaceValue: commonTags ? commonTags.join(", ") : "",
  };
}

export function mergeTransactionBatchEditDraftWithCommonValues(
  currentDraft: TransactionBatchEditDraft,
  commonDraft: TransactionBatchEditDraft,
): TransactionBatchEditDraft {
  const enabledFields = currentDraft.enabledFields;

  return {
    ...commonDraft,
    enabledFields,
    accountId: enabledFields.includes("accountId")
      ? currentDraft.accountId
      : commonDraft.accountId,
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

export function getCommonTransactionValue<T>(
  transactions: BudgetTransaction[],
  getValue: (transaction: BudgetTransaction) => T,
  areEqual: (left: T, right: T) => boolean = Object.is,
): T | undefined {
  if (transactions.length === 0) {
    return undefined;
  }

  const firstValue = getValue(transactions[0]);
  return transactions.every((transaction) =>
    areEqual(getValue(transaction), firstValue),
  )
    ? firstValue
    : undefined;
}

export function areTagListsEqual(left: string[], right: string[]): boolean {
  if (left.length !== right.length) {
    return false;
  }

  return left.every((tag, index) => tag === right[index]);
}

export function createManualBudgetTransaction({
  categories,
  filters,
  trackedAccounts,
}: {
  categories: CategoryDefinition[];
  filters: OverviewFilters;
  trackedAccounts: string[];
}): BudgetTransaction {
  const selectedSubcategory = findSelectedManualSubcategory(
    categories,
    filters.subcategoryKeys,
  );
  const selectedCategory = getDefaultManualCategory(
    categories,
    filters.categoryIds,
  );
  const category =
    selectedCategory &&
    (!selectedSubcategory ||
      selectedSubcategory.category.id === selectedCategory.id)
      ? selectedCategory
      : (selectedSubcategory?.category ??
        selectedCategory ??
        categories.find((candidate) => !candidate.archived) ??
        categories[0]);
  const subcategoryId =
    getDefaultManualSubcategoryId(category, filters.subcategoryKeys) ??
    (selectedSubcategory?.category.id === category?.id
      ? selectedSubcategory.subcategory.id
      : undefined);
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

export function createManualTransactionId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return `manual-${crypto.randomUUID()}`;
  }

  return `manual-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function getDefaultManualCategory(
  categories: CategoryDefinition[],
  selectedCategoryIds: string[],
): CategoryDefinition | undefined {
  const categoryIds = categories.map((category) => category.id);
  const selectedCategoryId = getFirstSelectedManualFilterValue(
    selectedCategoryIds,
    categoryIds,
  );
  return categories.find((category) => category.id === selectedCategoryId);
}

export function findSelectedManualSubcategory(
  categories: CategoryDefinition[],
  selectedSubcategoryKeys: string[],
):
  | { category: CategoryDefinition; subcategory: SubcategoryDefinition }
  | undefined {
  if (
    isNoFilterSelection(selectedSubcategoryKeys) ||
    selectedSubcategoryKeys.length === 0
  ) {
    return undefined;
  }

  for (const key of selectedSubcategoryKeys) {
    const [categoryId, subcategoryId] = key.split("::");
    const category = categories.find(
      (candidate) => candidate.id === categoryId,
    );
    const subcategory = category?.subcategories.find(
      (candidate) => candidate.id === subcategoryId,
    );
    if (category && subcategory) {
      return { category, subcategory };
    }
  }

  return undefined;
}

export function getDefaultManualSubcategoryId(
  category: CategoryDefinition | undefined,
  selectedSubcategoryKeys: string[],
): string | undefined {
  if (
    !category ||
    isNoFilterSelection(selectedSubcategoryKeys) ||
    selectedSubcategoryKeys.length === 0
  ) {
    return undefined;
  }

  const selectedKey = selectedSubcategoryKeys.find((key) =>
    key.startsWith(`${category.id}::`),
  );
  const subcategoryId = selectedKey?.split("::")[1];
  return category.subcategories.some(
    (subcategory) => subcategory.id === subcategoryId,
  )
    ? subcategoryId
    : undefined;
}

export function getDefaultManualTags(selectedTags: string[]): string[] {
  return isNoFilterSelection(selectedTags) ? [] : selectedTags;
}

export function getDefaultManualTransactionDate(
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
    return today.startsWith(`${selectedYear}-`)
      ? today
      : `${selectedYear}-01-01`;
  }

  return today;
}

export function formatDateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getFirstSelectedManualFilterValue(
  selectedValues: string[],
  allowedValues: string[],
): string | undefined {
  if (isNoFilterSelection(selectedValues) || selectedValues.length === 0) {
    return undefined;
  }

  const allowedValueSet = new Set(allowedValues);
  return selectedValues.find((value) => allowedValueSet.has(value));
}

export function getFirstManualFilterValue(
  selectedValues: string[],
): string | undefined {
  return isNoFilterSelection(selectedValues) || selectedValues.length === 0
    ? undefined
    : selectedValues[0];
}

export function ensureManualTransactionVisibleInOverviewFilters(
  filters: OverviewFilters,
  transaction: BudgetTransaction,
): OverviewFilters {
  const subcategoryKey = transaction.subcategoryId
    ? getSubcategoryKey(transaction.categoryId, transaction.subcategoryId)
    : undefined;

  return {
    yearKeys: ensureOverviewFilterIncludesValue(
      filters.yearKeys,
      getBudgetYearKey(transaction),
    ),
    monthKeys: ensureOverviewFilterIncludesValue(
      filters.monthKeys,
      getBudgetMonthKey(transaction),
    ),
    accountIds: ensureOverviewFilterIncludesValue(
      filters.accountIds,
      transaction.accountId,
    ),
    categoryIds: ensureOverviewFilterIncludesValue(
      filters.categoryIds,
      transaction.categoryId,
    ),
    subcategoryKeys: subcategoryKey
      ? ensureOverviewFilterIncludesValue(
          filters.subcategoryKeys,
          subcategoryKey,
        )
      : clearNoFilterSelection(filters.subcategoryKeys),
    tags:
      transaction.tags.length > 0
        ? transaction.tags.reduce(
            ensureOverviewFilterIncludesValue,
            filters.tags,
          )
        : clearNoFilterSelection(filters.tags),
  };
}

export function ensureOverviewFilterIncludesValue(
  selectedValues: string[],
  value: string,
): string[] {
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

export function clearNoFilterSelection(selectedValues: string[]): string[] {
  return isNoFilterSelection(selectedValues) ? [] : selectedValues;
}

export function parseTagsInput(value: string): string[] {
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

export function getTagSuggestions(
  tagsValue: string,
  tagCatalog: string[],
): string[] {
  const tagFragment = getCurrentTagFragment(tagsValue);
  const normalizedFragment = normalizeSearch(tagFragment);
  const committedTags = getCommittedTagsBeforeCurrentFragment(tagsValue);
  const committedTagKeys = new Set(
    committedTags.map((tag) => normalizeSearch(tag)),
  );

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

export function getBatchEditFieldLabels(fields: BatchEditField[]): string[] {
  const selectedFields = new Set(fields);
  return batchEditFieldOrder
    .filter((field) => selectedFields.has(field))
    .map(getBatchEditFieldLabel);
}

export function getBatchEditFieldLabel(field: BatchEditField): string {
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

export function appendTagToTagsInput(tagsValue: string, tag: string): string {
  const hasOpenFragment = !tagsValue.trimEnd().endsWith(",");
  const baseSegments = hasOpenFragment
    ? tagsValue.split(",").slice(0, -1)
    : tagsValue.split(",");
  return parseTagsInput([...baseSegments, tag].join(", ")).join(", ");
}

export function getCurrentTagFragment(tagsValue: string): string {
  if (tagsValue.trimEnd().endsWith(",")) {
    return "";
  }

  const segments = tagsValue.split(",");
  return segments[segments.length - 1]?.trim() ?? "";
}

export function getCommittedTagsBeforeCurrentFragment(
  tagsValue: string,
): string[] {
  const segments = tagsValue.split(",");
  const committedSegments = tagsValue.trimEnd().endsWith(",")
    ? segments
    : segments.slice(0, -1);

  return parseTagsInput(committedSegments.join(","));
}

export function normalizeSearch(value: string): string {
  return removeDiacritics(value).toLowerCase().trim();
}

export function mergeTagCatalog(...tagGroups: string[][]): string[] {
  const tagsByKey = new Map<string, string>();
  for (const tag of tagGroups.flat()) {
    const normalized = tag.replace(/\s+/g, " ").trim();
    if (normalized) {
      tagsByKey.set(normalizeSearch(normalized), normalized);
    }
  }
  return [...tagsByKey.values()].sort((left, right) =>
    left.localeCompare(right, "fr-BE"),
  );
}

export function findCategoryByClassificationLabel(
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

export function pruneCustomFieldValues(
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
