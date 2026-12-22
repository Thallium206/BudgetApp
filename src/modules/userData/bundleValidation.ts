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

import type { UserDataBundle } from "./bundle";
export function isUserDataBundle(value: unknown): value is UserDataBundle {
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

export function isAccountBalanceCheck(
  value: unknown,
): value is AccountBalanceCheck {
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

export function isInitialAccountBalances(
  value: unknown,
): value is Record<string, number> {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.entries(value).every(
      ([accountId, balanceCents]) =>
        accountId.trim().length > 0 && Number.isFinite(balanceCents),
    )
  );
}

export function isAccountNumbers(
  value: unknown,
): value is Record<string, string> {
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

export function isMonitoringOptions(
  value: unknown,
): value is MonitoringOptions {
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

export function isReminderFrequency(
  value: unknown,
): value is ReminderFrequency {
  return (
    value === "none" ||
    value === "weekly" ||
    value === "monthly" ||
    value === "annual"
  );
}

export function isTagReminderFrequencies(
  value: unknown,
): value is Record<string, ReminderFrequency> {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.entries(value).every(
      ([tag, frequency]) =>
        tag.trim().length > 0 && isReminderFrequency(frequency),
    )
  );
}

export function isBudgetTransaction(
  value: unknown,
): value is BudgetTransaction {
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
    (item.originalBankLabel === undefined ||
      typeof item.originalBankLabel === "string") &&
    (item.beneficiary === undefined || typeof item.beneficiary === "string") &&
    typeof item.categoryId === "string" &&
    Array.isArray(item.tags) &&
    item.tags.every(isString)
  );
}

export function isCategoryDefinition(
  value: unknown,
): value is CategoryDefinition {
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

export function isClassificationMemoryEntry(
  value: unknown,
): value is ClassificationMemoryEntry {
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

export function isString(value: unknown): value is string {
  return typeof value === "string";
}

export function normalizeStrings(values: string[]): string[] {
  const byKey = new Map<string, string>();
  for (const value of values) {
    const trimmed = value.trim();
    if (trimmed) {
      byKey.set(trimmed.toLocaleLowerCase("fr-BE"), trimmed);
    }
  }
  return [...byKey.values()].sort((left, right) =>
    left.localeCompare(right, "fr-BE"),
  );
}

export function cloneTransactions(
  transactions: BudgetTransaction[],
): BudgetTransaction[] {
  return transactions.map(sanitizeBudgetTransaction);
}

export function cloneBalanceChecks(
  checks: AccountBalanceCheck[],
): AccountBalanceCheck[] {
  return checks.map((check) => ({ ...check }));
}

export function cloneInitialAccountBalances(
  balances: Record<string, number>,
): Record<string, number> {
  return Object.fromEntries(
    Object.entries(balances).map(([accountId, balanceCents]) => [
      accountId,
      Math.round(balanceCents),
    ]),
  );
}

export function normalizeAccountNumbers(
  accountNumbers: Record<string, string>,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(accountNumbers)
      .map(
        ([accountId, accountNumber]) =>
          [
            accountId.trim(),
            accountNumber.replace(/\s+/g, " ").trim(),
          ] as const,
      )
      .filter(([accountId, accountNumber]) =>
        Boolean(accountId && accountNumber),
      ),
  );
}

export function normalizeTagReminderFrequencies(
  frequencies: Record<string, ReminderFrequency>,
): Record<string, ReminderFrequency> {
  return Object.fromEntries(
    Object.entries(frequencies)
      .map(
        ([tag, frequency]) =>
          [tag.replace(/\s+/g, " ").trim(), frequency] as const,
      )
      .filter(([tag]) => Boolean(tag)),
  );
}

export function deriveInitialAccountBalances(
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
    [...earliestCheckByAccount.values()].map((check) => [
      check.accountId,
      check.balanceCents,
    ]),
  );
}

export function cloneMemory(
  entries: ClassificationMemoryEntry[],
): ClassificationMemoryEntry[] {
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
