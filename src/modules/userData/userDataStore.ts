import {
  cloneCategories,
  type BudgetTransaction,
  type CategoryDefinition,
} from "../../domain/budgetModel";
import type { ClassificationMemoryEntry } from "../../domain/transactionSimilarity";

const STORAGE_PREFIX = "budget-app.private.v2";
const storageKeys = {
  categories: `${STORAGE_PREFIX}.categories`,
  classificationMemory: `${STORAGE_PREFIX}.classification-memory`,
  tags: `${STORAGE_PREFIX}.tags`,
  trackedAccounts: `${STORAGE_PREFIX}.tracked-accounts`,
  transactions: `${STORAGE_PREFIX}.transactions`,
} as const;
const legacyStorageKeys = {
  categories: "budget-app.category-catalog.v1",
  classificationMemory: "budget-app.classification-memory.v1",
  tags: "budget-app.tag-catalog.v1",
  trackedAccounts: "budget-app.tracked-accounts.v1",
  transactions: "budget-app.transactions.v1",
} as const;

export interface UserDataBundle {
  categories: CategoryDefinition[];
  classificationMemory: ClassificationMemoryEntry[];
  exportedAt: string;
  tags: string[];
  trackedAccounts: string[];
  transactions: BudgetTransaction[];
  version: 1;
}

export function loadBudgetTransactions(fallback: BudgetTransaction[]): BudgetTransaction[] {
  return cloneTransactions(
    readFirstArray([storageKeys.transactions, legacyStorageKeys.transactions], isBudgetTransaction) ??
      fallback,
  );
}

export function saveBudgetTransactions(transactions: BudgetTransaction[]): void {
  write(storageKeys.transactions, transactions);
}

export function loadCategoryCatalog(fallback: CategoryDefinition[]): CategoryDefinition[] {
  const categories = readFirstArray(
    [storageKeys.categories, legacyStorageKeys.categories],
    isCategoryDefinition,
  );
  return cloneCategories(categories ?? fallback);
}

export function saveCategoryCatalog(categories: CategoryDefinition[]): void {
  write(storageKeys.categories, categories);
}

export function resetCategoryCatalog(): void {
  remove(storageKeys.categories);
}

export function loadClassificationMemory(
  fallback: ClassificationMemoryEntry[],
): ClassificationMemoryEntry[] {
  return cloneMemory(
    readFirstArray(
      [storageKeys.classificationMemory, legacyStorageKeys.classificationMemory],
      isClassificationMemoryEntry,
    ) ?? fallback,
  );
}

export function saveClassificationMemory(entries: ClassificationMemoryEntry[]): void {
  write(storageKeys.classificationMemory, entries);
}

export function resetClassificationMemory(): void {
  remove(storageKeys.classificationMemory);
}

export function loadTagCatalog(fallback: string[] = []): string[] {
  return normalizeStrings(
    readFirstArray([storageKeys.tags, legacyStorageKeys.tags], isString) ?? fallback,
  );
}

export function saveTagCatalog(tags: string[]): void {
  write(storageKeys.tags, normalizeStrings(tags));
}

export function loadTrackedAccounts(fallback: string[]): string[] {
  return normalizeStrings(
    readFirstArray([storageKeys.trackedAccounts, legacyStorageKeys.trackedAccounts], isString) ??
      fallback,
  );
}

export function saveTrackedAccounts(accounts: string[]): void {
  write(storageKeys.trackedAccounts, normalizeStrings(accounts));
}

export function createUserDataBundle(
  data: Omit<UserDataBundle, "exportedAt" | "version">,
): UserDataBundle {
  return {
    ...data,
    categories: cloneCategories(data.categories),
    classificationMemory: cloneMemory(data.classificationMemory),
    exportedAt: new Date().toISOString(),
    tags: normalizeStrings(data.tags),
    trackedAccounts: normalizeStrings(data.trackedAccounts),
    transactions: cloneTransactions(data.transactions),
    version: 1,
  };
}

export function parseUserDataBundle(json: string): UserDataBundle {
  const value: unknown = JSON.parse(json);
  if (!isUserDataBundle(value)) {
    throw new Error("Invalid BudgetApp data file.");
  }
  return createUserDataBundle(value);
}

export function saveUserDataBundle(bundle: UserDataBundle): void {
  saveBudgetTransactions(bundle.transactions);
  saveCategoryCatalog(bundle.categories);
  saveClassificationMemory(bundle.classificationMemory);
  saveTrackedAccounts(bundle.trackedAccounts);
  saveTagCatalog(bundle.tags);
}

function readFirstArray<T>(
  keys: string[],
  guard: (value: unknown) => value is T,
): T[] | undefined {
  if (!hasLocalStorage()) {
    return undefined;
  }
  for (const key of keys) {
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      continue;
    }
    try {
      const value: unknown = JSON.parse(raw);
      if (Array.isArray(value) && value.every(guard)) {
        return value;
      }
    } catch {
      continue;
    }
  }
  return undefined;
}

function write(key: string, value: unknown): void {
  if (hasLocalStorage()) {
    window.localStorage.setItem(key, JSON.stringify(value));
  }
}

function remove(key: string): void {
  if (hasLocalStorage()) {
    window.localStorage.removeItem(key);
  }
}

function hasLocalStorage(): boolean {
  return typeof window !== "undefined" && "localStorage" in window;
}

function isUserDataBundle(value: unknown): value is UserDataBundle {
  if (!value || typeof value !== "object") {
    return false;
  }
  const candidate = value as UserDataBundle;
  return (
    candidate.version === 1 &&
    typeof candidate.exportedAt === "string" &&
    Array.isArray(candidate.transactions) &&
    candidate.transactions.every(isBudgetTransaction) &&
    Array.isArray(candidate.categories) &&
    candidate.categories.every(isCategoryDefinition) &&
    Array.isArray(candidate.classificationMemory) &&
    candidate.classificationMemory.every(isClassificationMemoryEntry) &&
    Array.isArray(candidate.trackedAccounts) &&
    candidate.trackedAccounts.every(isString) &&
    Array.isArray(candidate.tags) &&
    candidate.tags.every(isString)
  );
}

function isBudgetTransaction(value: unknown): value is BudgetTransaction {
  if (!value || typeof value !== "object") {
    return false;
  }
  const item = value as BudgetTransaction;
  return (
    typeof item.id === "string" &&
    typeof item.accountId === "string" &&
    typeof item.amountCents === "number" &&
    typeof item.date === "string" &&
    typeof item.description === "string" &&
    typeof item.categoryId === "string" &&
    Array.isArray(item.tags) &&
    item.tags.every(isString)
  );
}

function isCategoryDefinition(value: unknown): value is CategoryDefinition {
  if (!value || typeof value !== "object") {
    return false;
  }
  const item = value as CategoryDefinition;
  return (
    typeof item.id === "string" &&
    typeof item.name === "string" &&
    typeof item.color === "string" &&
    typeof item.archived === "boolean" &&
    Array.isArray(item.subcategories) &&
    item.subcategories.every(
      (subcategory) =>
        typeof subcategory.id === "string" &&
        typeof subcategory.name === "string" &&
        typeof subcategory.archived === "boolean",
    )
  );
}

function isClassificationMemoryEntry(value: unknown): value is ClassificationMemoryEntry {
  if (!value || typeof value !== "object") {
    return false;
  }
  const item = value as ClassificationMemoryEntry;
  return (
    typeof item.id === "string" &&
    typeof item.accountId === "string" &&
    typeof item.amountCents === "number" &&
    typeof item.description === "string" &&
    typeof item.confirmationCount === "number" &&
    typeof item.confirmedAt === "string" &&
    Boolean(item.classification) &&
    typeof item.classification.category === "string" &&
    Array.isArray(item.classification.tags) &&
    item.classification.tags.every(isString)
  );
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

function normalizeStrings(values: string[]): string[] {
  const byKey = new Map<string, string>();
  for (const value of values) {
    const trimmed = value.trim();
    if (trimmed) {
      byKey.set(trimmed.toLocaleLowerCase("fr-BE"), trimmed);
    }
  }
  return [...byKey.values()].sort((left, right) => left.localeCompare(right, "fr-BE"));
}

function cloneTransactions(transactions: BudgetTransaction[]): BudgetTransaction[] {
  return transactions.map((transaction) => ({
    ...transaction,
    customFields: transaction.customFields ? { ...transaction.customFields } : undefined,
    tags: [...transaction.tags],
  }));
}

function cloneMemory(entries: ClassificationMemoryEntry[]): ClassificationMemoryEntry[] {
  return entries.map((entry) => ({
    ...entry,
    classification: {
      ...entry.classification,
      customFields: entry.classification.customFields
        ? { ...entry.classification.customFields }
        : undefined,
      tags: [...entry.classification.tags],
    },
  }));
}
