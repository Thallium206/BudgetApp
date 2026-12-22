// Compatibility adapter for the standalone HTML storage; not used by the server application.
import {
  isUserDataBundle,
  isAccountBalanceCheck,
  isInitialAccountBalances,
  isAccountNumbers,
  isMonitoringOptions,
  isReminderFrequency,
  isTagReminderFrequencies,
  isBudgetTransaction,
  isCategoryDefinition,
  isClassificationMemoryEntry,
  isString,
  normalizeStrings,
  cloneTransactions,
  cloneBalanceChecks,
  cloneInitialAccountBalances,
  normalizeAccountNumbers,
  normalizeTagReminderFrequencies,
  deriveInitialAccountBalances,
  cloneMemory,
} from "./bundleValidation";
import {
  createUserDataBundle,
  parseUserDataBundle,
  type UserDataBundle,
} from "./bundle";
export { createUserDataBundle, parseUserDataBundle };
export type { UserDataBundle };
import {
  cloneCategories,
  cloneMonitoringOptions,
  defaultMonitoringOptions,
  sanitizeBudgetTransaction,
  type AccountBalanceCheck,
  type BudgetTransaction,
  type CategoryDefinition,
  type MonitoringOptions,
  type ReminderFrequency,
} from "../../domain/budgetModel";
import type { ClassificationMemoryEntry } from "../../domain/transactionSimilarity";

const STORAGE_PREFIX = "budget-app.private.v2";
const storageKeys = {
  accountBalanceChecks: `${STORAGE_PREFIX}.account-balance-checks`,
  accountNumbers: `${STORAGE_PREFIX}.account-numbers`,
  categories: `${STORAGE_PREFIX}.categories`,
  classificationMemory: `${STORAGE_PREFIX}.classification-memory`,
  initialAccountBalances: `${STORAGE_PREFIX}.initial-account-balances`,
  monitoringOptions: `${STORAGE_PREFIX}.monitoring-options`,
  tags: `${STORAGE_PREFIX}.tags`,
  tagReminderFrequencies: `${STORAGE_PREFIX}.tag-reminder-frequencies`,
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
const WEB_BOOTSTRAP_MARKER_KEY = `${STORAGE_PREFIX}.bootstrap-id`;
const WEB_DATA_DIRTY_KEY = `${STORAGE_PREFIX}.has-local-changes`;

initializeBundledWebData();

export function loadBudgetTransactions(
  fallback: BudgetTransaction[],
): BudgetTransaction[] {
  return cloneTransactions(
    readFirstArray(
      [storageKeys.transactions, legacyStorageKeys.transactions],
      isBudgetTransaction,
    ) ?? fallback,
  );
}

export function loadAccountBalanceChecks(
  fallback: AccountBalanceCheck[] = [],
): AccountBalanceCheck[] {
  return cloneBalanceChecks(
    readFirstArray([storageKeys.accountBalanceChecks], isAccountBalanceCheck) ??
      fallback,
  );
}

export function loadAccountNumbers(): Record<string, string> {
  return normalizeAccountNumbers(
    readRecord(storageKeys.accountNumbers, isAccountNumbers) ?? {},
  );
}

export function saveAccountNumbers(
  accountNumbers: Record<string, string>,
): void {
  write(storageKeys.accountNumbers, normalizeAccountNumbers(accountNumbers));
}

export function saveAccountBalanceChecks(checks: AccountBalanceCheck[]): void {
  write(storageKeys.accountBalanceChecks, checks);
}

export function loadInitialAccountBalances(
  fallback: Record<string, number> = {},
): Record<string, number> {
  return cloneInitialAccountBalances(
    readRecord(storageKeys.initialAccountBalances, isInitialAccountBalances) ??
      fallback,
  );
}

export function saveInitialAccountBalances(
  balances: Record<string, number>,
): void {
  write(
    storageKeys.initialAccountBalances,
    cloneInitialAccountBalances(balances),
  );
}

export function saveBudgetTransactions(
  transactions: BudgetTransaction[],
): void {
  write(storageKeys.transactions, transactions);
}

export function loadCategoryCatalog(
  fallback: CategoryDefinition[],
): CategoryDefinition[] {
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
      [
        storageKeys.classificationMemory,
        legacyStorageKeys.classificationMemory,
      ],
      isClassificationMemoryEntry,
    ) ?? fallback,
  );
}

export function saveClassificationMemory(
  entries: ClassificationMemoryEntry[],
): void {
  write(storageKeys.classificationMemory, entries);
}

export function resetClassificationMemory(): void {
  remove(storageKeys.classificationMemory);
}

export function loadTagCatalog(fallback: string[] = []): string[] {
  return normalizeStrings(
    readFirstArray([storageKeys.tags, legacyStorageKeys.tags], isString) ??
      fallback,
  );
}

export function saveTagCatalog(tags: string[]): void {
  write(storageKeys.tags, normalizeStrings(tags));
}

export function loadMonitoringOptions(): MonitoringOptions {
  return cloneMonitoringOptions(
    readRecord(storageKeys.monitoringOptions, isMonitoringOptions) ??
      defaultMonitoringOptions,
  );
}

export function saveMonitoringOptions(options: MonitoringOptions): void {
  write(storageKeys.monitoringOptions, cloneMonitoringOptions(options));
}

export function loadTagReminderFrequencies(): Record<
  string,
  ReminderFrequency
> {
  return normalizeTagReminderFrequencies(
    readRecord(storageKeys.tagReminderFrequencies, isTagReminderFrequencies) ??
      {},
  );
}

export function saveTagReminderFrequencies(
  frequencies: Record<string, ReminderFrequency>,
): void {
  write(
    storageKeys.tagReminderFrequencies,
    normalizeTagReminderFrequencies(frequencies),
  );
}

export function loadTrackedAccounts(fallback: string[]): string[] {
  return normalizeStrings(
    readFirstArray(
      [storageKeys.trackedAccounts, legacyStorageKeys.trackedAccounts],
      isString,
    ) ?? fallback,
  );
}

export function saveTrackedAccounts(accounts: string[]): void {
  write(storageKeys.trackedAccounts, normalizeStrings(accounts));
}

export function saveUserDataBundle(bundle: UserDataBundle): void {
  saveAccountBalanceChecks(bundle.accountBalanceChecks);
  saveAccountNumbers(bundle.accountNumbers);
  saveBudgetTransactions(bundle.transactions);
  saveCategoryCatalog(bundle.categories);
  saveClassificationMemory(bundle.classificationMemory);
  saveInitialAccountBalances(bundle.initialAccountBalances);
  saveMonitoringOptions(bundle.monitoringOptions);
  saveTrackedAccounts(bundle.trackedAccounts);
  saveTagCatalog(bundle.tags);
  saveTagReminderFrequencies(bundle.tagReminderFrequencies);
}

export function restoreUserDataBundle(bundle: UserDataBundle): void {
  saveUserDataBundle(bundle);
}

export function getUserDataFilePath(): string | undefined {
  return undefined;
}

export function getUserDataStorageError(): string {
  return "";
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
    window.localStorage.setItem(WEB_DATA_DIRTY_KEY, "1");
  }
}

function readRecord<T>(
  key: string,
  guard: (value: unknown) => value is T,
): T | undefined {
  if (!hasLocalStorage()) {
    return undefined;
  }
  const raw = window.localStorage.getItem(key);
  if (!raw) {
    return undefined;
  }
  try {
    const value: unknown = JSON.parse(raw);
    return guard(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

function remove(key: string): void {
  if (hasLocalStorage()) {
    window.localStorage.removeItem(key);
    window.localStorage.setItem(WEB_DATA_DIRTY_KEY, "1");
  }
}

function hasLocalStorage(): boolean {
  return typeof window !== "undefined" && "localStorage" in window;
}

function initializeBundledWebData(): void {
  if (typeof window === "undefined" || !hasLocalStorage()) {
    return;
  }

  const bootstrapWindow = window as typeof window & {
    __BUDGETAPP_INITIAL_DATA_BASE64__?: string;
    __BUDGETAPP_INITIAL_DATA_ID__?: string;
  };
  const encodedBundle = bootstrapWindow.__BUDGETAPP_INITIAL_DATA_BASE64__;
  if (!encodedBundle) {
    return;
  }

  try {
    const bytes = Uint8Array.from(window.atob(encodedBundle), (character) =>
      character.charCodeAt(0),
    );
    const bundle = parseUserDataBundle(new TextDecoder().decode(bytes));
    const bootstrapId =
      bootstrapWindow.__BUDGETAPP_INITIAL_DATA_ID__ ??
      `${bundle.exportedAt}:${bundle.transactions.length}`;
    if (window.localStorage.getItem(WEB_BOOTSTRAP_MARKER_KEY) === bootstrapId) {
      return;
    }
    if (window.localStorage.getItem(WEB_DATA_DIRTY_KEY) === "1") {
      return;
    }

    window.localStorage.setItem(
      storageKeys.accountBalanceChecks,
      JSON.stringify(bundle.accountBalanceChecks),
    );
    window.localStorage.setItem(
      storageKeys.accountNumbers,
      JSON.stringify(bundle.accountNumbers),
    );
    window.localStorage.setItem(
      storageKeys.categories,
      JSON.stringify(bundle.categories),
    );
    window.localStorage.setItem(
      storageKeys.classificationMemory,
      JSON.stringify(bundle.classificationMemory),
    );
    window.localStorage.setItem(
      storageKeys.initialAccountBalances,
      JSON.stringify(bundle.initialAccountBalances),
    );
    window.localStorage.setItem(
      storageKeys.monitoringOptions,
      JSON.stringify(bundle.monitoringOptions),
    );
    window.localStorage.setItem(storageKeys.tags, JSON.stringify(bundle.tags));
    window.localStorage.setItem(
      storageKeys.tagReminderFrequencies,
      JSON.stringify(bundle.tagReminderFrequencies),
    );
    window.localStorage.setItem(
      storageKeys.trackedAccounts,
      JSON.stringify(bundle.trackedAccounts),
    );
    window.localStorage.setItem(
      storageKeys.transactions,
      JSON.stringify(bundle.transactions),
    );
    window.localStorage.setItem(WEB_BOOTSTRAP_MARKER_KEY, bootstrapId);
    window.localStorage.removeItem(WEB_DATA_DIRTY_KEY);
  } catch (error) {
    console.warn("Impossible d'initialiser les données web intégrées.", error);
  }
}
