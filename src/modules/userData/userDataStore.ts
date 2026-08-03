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

export interface UserDataBundle {
  accountBalanceChecks: AccountBalanceCheck[];
  accountNumbers: Record<string, string>;
  categories: CategoryDefinition[];
  classificationMemory: ClassificationMemoryEntry[];
  exportedAt: string;
  initialAccountBalances: Record<string, number>;
  monitoringOptions: MonitoringOptions;
  tags: string[];
  tagReminderFrequencies: Record<string, ReminderFrequency>;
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

export function loadAccountBalanceChecks(fallback: AccountBalanceCheck[] = []): AccountBalanceCheck[] {
  return cloneBalanceChecks(
    readFirstArray([storageKeys.accountBalanceChecks], isAccountBalanceCheck) ?? fallback,
  );
}

export function loadAccountNumbers(): Record<string, string> {
  return normalizeAccountNumbers(
    readRecord(storageKeys.accountNumbers, isAccountNumbers) ?? {},
  );
}

export function saveAccountNumbers(accountNumbers: Record<string, string>): void {
  write(storageKeys.accountNumbers, normalizeAccountNumbers(accountNumbers));
}

export function saveAccountBalanceChecks(checks: AccountBalanceCheck[]): void {
  write(storageKeys.accountBalanceChecks, checks);
}

export function loadInitialAccountBalances(
  fallback: Record<string, number> = {},
): Record<string, number> {
  return cloneInitialAccountBalances(
    readRecord(storageKeys.initialAccountBalances, isInitialAccountBalances) ?? fallback,
  );
}

export function saveInitialAccountBalances(balances: Record<string, number>): void {
  write(storageKeys.initialAccountBalances, cloneInitialAccountBalances(balances));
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

export function loadMonitoringOptions(): MonitoringOptions {
  return cloneMonitoringOptions(
    readRecord(storageKeys.monitoringOptions, isMonitoringOptions) ??
      defaultMonitoringOptions,
  );
}

export function saveMonitoringOptions(options: MonitoringOptions): void {
  write(storageKeys.monitoringOptions, cloneMonitoringOptions(options));
}

export function loadTagReminderFrequencies(): Record<string, ReminderFrequency> {
  return normalizeTagReminderFrequencies(
    readRecord(storageKeys.tagReminderFrequencies, isTagReminderFrequencies) ?? {},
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
    readFirstArray([storageKeys.trackedAccounts, legacyStorageKeys.trackedAccounts], isString) ??
      fallback,
  );
}

export function saveTrackedAccounts(accounts: string[]): void {
  write(storageKeys.trackedAccounts, normalizeStrings(accounts));
}

type UserDataBundleInput = Omit<
  UserDataBundle,
  "accountNumbers" | "exportedAt" | "monitoringOptions" | "tagReminderFrequencies" | "version"
> &
  Partial<Pick<UserDataBundle, "accountNumbers" | "monitoringOptions" | "tagReminderFrequencies">>;

export function createUserDataBundle(data: UserDataBundleInput): UserDataBundle {
  return {
    ...data,
    accountBalanceChecks: cloneBalanceChecks(data.accountBalanceChecks),
    accountNumbers: normalizeAccountNumbers(data.accountNumbers ?? {}),
    categories: cloneCategories(data.categories),
    classificationMemory: cloneMemory(data.classificationMemory),
    exportedAt: new Date().toISOString(),
    initialAccountBalances: cloneInitialAccountBalances(data.initialAccountBalances),
    monitoringOptions: cloneMonitoringOptions(data.monitoringOptions),
    tags: normalizeStrings(data.tags),
    tagReminderFrequencies: normalizeTagReminderFrequencies(
      data.tagReminderFrequencies ?? {},
    ),
    trackedAccounts: normalizeStrings(data.trackedAccounts),
    transactions: cloneTransactions(data.transactions),
    version: 1,
  };
}

export function parseUserDataBundle(json: string): UserDataBundle {
  const parsed: unknown = JSON.parse(json);
  const parsedBundle = parsed as Partial<UserDataBundle>;
  const accountBalanceChecks = Array.isArray(parsedBundle?.accountBalanceChecks)
    ? parsedBundle.accountBalanceChecks
    : [];
  const value =
    parsed && typeof parsed === "object"
      ? {
          ...parsed,
          accountBalanceChecks,
          accountNumbers: isAccountNumbers(parsedBundle.accountNumbers)
            ? parsedBundle.accountNumbers
            : {},
          initialAccountBalances: isInitialAccountBalances(parsedBundle.initialAccountBalances)
            ? parsedBundle.initialAccountBalances
            : deriveInitialAccountBalances(accountBalanceChecks),
          monitoringOptions: isMonitoringOptions(parsedBundle.monitoringOptions)
            ? parsedBundle.monitoringOptions
            : defaultMonitoringOptions,
          tagReminderFrequencies: isTagReminderFrequencies(
            parsedBundle.tagReminderFrequencies,
          )
            ? parsedBundle.tagReminderFrequencies
            : {},
        }
      : parsed;
  if (!isUserDataBundle(value)) {
    throw new Error("Invalid BudgetApp data file.");
  }
  return createUserDataBundle(value);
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

function readRecord<T>(key: string, guard: (value: unknown) => value is T): T | undefined {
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
    window.localStorage.setItem(storageKeys.categories, JSON.stringify(bundle.categories));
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

function isUserDataBundle(value: unknown): value is UserDataBundle {
  if (!value || typeof value !== "object") {
    return false;
  }
  const candidate = value as UserDataBundle;
  return (
    candidate.version === 1 &&
    typeof candidate.exportedAt === "string" &&
    Array.isArray(candidate.accountBalanceChecks) &&
    candidate.accountBalanceChecks.every(isAccountBalanceCheck) &&
    isAccountNumbers(candidate.accountNumbers) &&
    Array.isArray(candidate.transactions) &&
    candidate.transactions.every(isBudgetTransaction) &&
    Array.isArray(candidate.categories) &&
    candidate.categories.every(isCategoryDefinition) &&
    Array.isArray(candidate.classificationMemory) &&
    candidate.classificationMemory.every(isClassificationMemoryEntry) &&
    isInitialAccountBalances(candidate.initialAccountBalances) &&
    isMonitoringOptions(candidate.monitoringOptions) &&
    Array.isArray(candidate.trackedAccounts) &&
    candidate.trackedAccounts.every(isString) &&
    Array.isArray(candidate.tags) &&
    candidate.tags.every(isString) &&
    isTagReminderFrequencies(candidate.tagReminderFrequencies)
  );
}

function isAccountBalanceCheck(value: unknown): value is AccountBalanceCheck {
  if (!value || typeof value !== "object") {
    return false;
  }
  const item = value as AccountBalanceCheck;
  return (
    typeof item.id === "string" &&
    typeof item.accountId === "string" &&
    typeof item.balanceCents === "number" &&
    typeof item.date === "string" &&
    typeof item.source === "string" &&
    typeof item.sourceSheet === "string" &&
    typeof item.sourcePeriodIndex === "number" &&
    typeof item.sourceRowNumber === "number"
  );
}

function isInitialAccountBalances(value: unknown): value is Record<string, number> {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.entries(value).every(
      ([accountId, balanceCents]) => accountId.trim().length > 0 && Number.isFinite(balanceCents),
    )
  );
}

function isAccountNumbers(value: unknown): value is Record<string, string> {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.entries(value).every(
      ([accountId, accountNumber]) =>
        accountId.trim().length > 0 && typeof accountNumber === "string",
    )
  );
}

function isMonitoringOptions(value: unknown): value is MonitoringOptions {
  if (!value || typeof value !== "object") {
    return false;
  }
  const options = value as Partial<MonitoringOptions>;
  return (
    (options.annualReminderLeadDays === undefined ||
      typeof options.annualReminderLeadDays === "number") &&
    typeof options.averageMonthCount === "number" &&
    (options.balanceAlertToleranceCents === undefined ||
      typeof options.balanceAlertToleranceCents === "number") &&
    Array.isArray(options.ignoredIrregularCategoryIds) &&
    options.ignoredIrregularCategoryIds.every(isString) &&
    Array.isArray(options.ignoredIrregularTags) &&
    options.ignoredIrregularTags.every(isString) &&
    (options.largeMovementAlertsEnabled === undefined ||
      typeof options.largeMovementAlertsEnabled === "boolean") &&
    typeof options.largeMovementThresholdCents === "number" &&
    (options.maxDisplayedAlerts === undefined ||
      typeof options.maxDisplayedAlerts === "number") &&
    (options.monthlyReminderLeadDays === undefined ||
      typeof options.monthlyReminderLeadDays === "number") &&
    (options.overrunAlertsEnabled === undefined ||
      typeof options.overrunAlertsEnabled === "boolean") &&
    typeof options.overrunMinimumCents === "number" &&
    typeof options.overrunPercent === "number" &&
    (options.reminderAlertsEnabled === undefined ||
      typeof options.reminderAlertsEnabled === "boolean") &&
    (options.weeklyReminderLeadDays === undefined ||
      typeof options.weeklyReminderLeadDays === "number")
  );
}

function isReminderFrequency(value: unknown): value is ReminderFrequency {
  return (
    value === "none" ||
    value === "weekly" ||
    value === "monthly" ||
    value === "annual"
  );
}

function isTagReminderFrequencies(
  value: unknown,
): value is Record<string, ReminderFrequency> {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.entries(value).every(
      ([tag, frequency]) => tag.trim().length > 0 && isReminderFrequency(frequency),
    )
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
    (item.originalBankLabel === undefined || typeof item.originalBankLabel === "string") &&
    (item.beneficiary === undefined || typeof item.beneficiary === "string") &&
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
    (item.reminderFrequency === undefined ||
      isReminderFrequency(item.reminderFrequency)) &&
    Array.isArray(item.subcategories) &&
    item.subcategories.every(
      (subcategory) =>
        typeof subcategory.id === "string" &&
        typeof subcategory.name === "string" &&
        typeof subcategory.archived === "boolean" &&
        (subcategory.reminderFrequency === undefined ||
          isReminderFrequency(subcategory.reminderFrequency)),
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
    (item.date === undefined || typeof item.date === "string") &&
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
  return transactions.map(sanitizeBudgetTransaction);
}

function cloneBalanceChecks(checks: AccountBalanceCheck[]): AccountBalanceCheck[] {
  return checks.map((check) => ({ ...check }));
}

function cloneInitialAccountBalances(balances: Record<string, number>): Record<string, number> {
  return Object.fromEntries(
    Object.entries(balances).map(([accountId, balanceCents]) => [accountId, Math.round(balanceCents)]),
  );
}

function normalizeAccountNumbers(
  accountNumbers: Record<string, string>,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(accountNumbers)
      .map(([accountId, accountNumber]) => [
        accountId.trim(),
        accountNumber.replace(/\s+/g, " ").trim(),
      ] as const)
      .filter(([accountId, accountNumber]) => Boolean(accountId && accountNumber)),
  );
}

function normalizeTagReminderFrequencies(
  frequencies: Record<string, ReminderFrequency>,
): Record<string, ReminderFrequency> {
  return Object.fromEntries(
    Object.entries(frequencies)
      .map(([tag, frequency]) => [tag.replace(/\s+/g, " ").trim(), frequency] as const)
      .filter(([tag]) => Boolean(tag)),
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
