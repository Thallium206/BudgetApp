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

export type UserDataBundleInput = Omit<
  UserDataBundle,
  | "accountNumbers"
  | "exportedAt"
  | "monitoringOptions"
  | "tagReminderFrequencies"
  | "version"
> &
  Partial<
    Pick<
      UserDataBundle,
      "accountNumbers" | "monitoringOptions" | "tagReminderFrequencies"
    >
  >;

export function createUserDataBundle(
  data: UserDataBundleInput,
): UserDataBundle {
  return {
    ...data,
    accountBalanceChecks: cloneBalanceChecks(data.accountBalanceChecks),
    accountNumbers: normalizeAccountNumbers(data.accountNumbers ?? {}),
    categories: cloneCategories(data.categories),
    classificationMemory: cloneMemory(data.classificationMemory),
    exportedAt: new Date().toISOString(),
    initialAccountBalances: cloneInitialAccountBalances(
      data.initialAccountBalances,
    ),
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
          initialAccountBalances: isInitialAccountBalances(
            parsedBundle.initialAccountBalances,
          )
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
