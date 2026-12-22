export interface SubcategoryDefinition {
  id: string;
  name: string;
  archived: boolean;
  reminderFrequency?: ReminderFrequency;
}

export type CategoryCustomFieldType = "number" | "text" | "date";
export type ReminderFrequency = "none" | "weekly" | "monthly" | "annual";

export interface MonitoringOptions {
  annualReminderLeadDays: number;
  averageMonthCount: number;
  balanceAlertToleranceCents: number;
  ignoredIrregularCategoryIds: string[];
  ignoredIrregularTags: string[];
  largeMovementAlertsEnabled: boolean;
  largeMovementThresholdCents: number;
  maxDisplayedAlerts: number;
  monthlyReminderLeadDays: number;
  overrunAlertsEnabled: boolean;
  overrunMinimumCents: number;
  overrunPercent: number;
  reminderAlertsEnabled: boolean;
  weeklyReminderLeadDays: number;
}

export const defaultMonitoringOptions: MonitoringOptions = {
  annualReminderLeadDays: 42,
  averageMonthCount: 6,
  balanceAlertToleranceCents: 0,
  ignoredIrregularCategoryIds: [],
  ignoredIrregularTags: [],
  largeMovementAlertsEnabled: true,
  largeMovementThresholdCents: 10_000,
  maxDisplayedAlerts: 5,
  monthlyReminderLeadDays: 7,
  overrunAlertsEnabled: true,
  overrunMinimumCents: 2_000,
  overrunPercent: 10,
  reminderAlertsEnabled: true,
  weeklyReminderLeadDays: 2,
};

export interface CategoryCustomFieldDefinition {
  id: string;
  label: string;
  type: CategoryCustomFieldType;
  unit?: string;
  required?: boolean;
}

export type TransactionCustomFieldValues = Record<string, string>;

export interface CategoryDefinition {
  id: string;
  name: string;
  color: string;
  archived: boolean;
  balanceAlertEnabled?: boolean;
  customFields?: CategoryCustomFieldDefinition[];
  reminderFrequency?: ReminderFrequency;
  subcategories: SubcategoryDefinition[];
}

export interface BudgetTransaction {
  id: string;
  accountId: string;
  amountCents: number;
  date: string;
  description: string;
  originalBankLabel?: string;
  categoryId: string;
  subcategoryId?: string;
  beneficiary?: string;
  tags: string[];
  customFields?: TransactionCustomFieldValues;
  source?: string;
  sourceSheet?: string;
  sourcePeriodKey?: string;
  sourcePeriodLabel?: string;
  sourcePeriodIndex?: number;
  sourceRowNumber?: number;
  sourceRowCount?: number;
}

export interface AccountBalanceCheck {
  id: string;
  accountId: string;
  balanceCents: number;
  closingBalanceCents?: number;
  closingBalanceSourceRowNumber?: number;
  date: string;
  source: string;
  sourceSheet: string;
  sourcePeriodKey: string;
  sourcePeriodLabel: string;
  sourcePeriodIndex: number;
  sourceRowNumber: number;
}

export function createCategoryId(name: string): string {
  const normalized = name
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return normalized || "categorie";
}

export function cloneCategories(
  categories: CategoryDefinition[],
): CategoryDefinition[] {
  return categories.map((category) => ({
    ...category,
    customFields: category.customFields?.map((field) => ({ ...field })),
    reminderFrequency:
      category.reminderFrequency ??
      inferDefaultReminderFrequency(category.id, category.name),
    subcategories: category.subcategories.map((subcategory) => ({
      ...subcategory,
    })),
  }));
}

export function cloneMonitoringOptions(
  options: Partial<MonitoringOptions> = {},
): MonitoringOptions {
  return {
    annualReminderLeadDays: clampInteger(
      options.annualReminderLeadDays,
      0,
      365,
      42,
    ),
    averageMonthCount: clampInteger(options.averageMonthCount, 1, 24, 6),
    balanceAlertToleranceCents: clampInteger(
      options.balanceAlertToleranceCents,
      0,
      100_000_000,
      0,
    ),
    ignoredIrregularCategoryIds: [
      ...new Set(options.ignoredIrregularCategoryIds ?? []),
    ],
    ignoredIrregularTags: [...new Set(options.ignoredIrregularTags ?? [])],
    largeMovementAlertsEnabled: options.largeMovementAlertsEnabled ?? true,
    largeMovementThresholdCents: clampInteger(
      options.largeMovementThresholdCents,
      0,
      100_000_000,
      10_000,
    ),
    maxDisplayedAlerts: clampInteger(options.maxDisplayedAlerts, 1, 20, 5),
    monthlyReminderLeadDays: clampInteger(
      options.monthlyReminderLeadDays,
      0,
      31,
      7,
    ),
    overrunAlertsEnabled: options.overrunAlertsEnabled ?? true,
    overrunMinimumCents: clampInteger(
      options.overrunMinimumCents,
      0,
      100_000_000,
      2_000,
    ),
    overrunPercent: clampInteger(options.overrunPercent, 0, 1_000, 10),
    reminderAlertsEnabled: options.reminderAlertsEnabled ?? true,
    weeklyReminderLeadDays: clampInteger(
      options.weeklyReminderLeadDays,
      0,
      7,
      2,
    ),
  };
}

/**
 * Copies only persisted transaction fields, removing report-only properties that
 * may have been added by a view model.
 */
export function sanitizeBudgetTransaction(
  transaction: BudgetTransaction,
): BudgetTransaction {
  return {
    accountId: transaction.accountId,
    amountCents: transaction.amountCents,
    beneficiary: transaction.beneficiary,
    categoryId: transaction.categoryId,
    customFields: transaction.customFields
      ? { ...transaction.customFields }
      : undefined,
    date: transaction.date,
    description: transaction.description,
    id: transaction.id,
    originalBankLabel: transaction.originalBankLabel,
    source: transaction.source,
    sourcePeriodIndex: transaction.sourcePeriodIndex,
    sourcePeriodKey: transaction.sourcePeriodKey,
    sourcePeriodLabel: transaction.sourcePeriodLabel,
    sourceRowCount: transaction.sourceRowCount,
    sourceRowNumber: transaction.sourceRowNumber,
    sourceSheet: transaction.sourceSheet,
    subcategoryId: transaction.subcategoryId,
    tags: [...transaction.tags],
  };
}

function inferDefaultReminderFrequency(
  categoryId: string,
  categoryName: string,
): ReminderFrequency {
  const normalized = `${categoryId} ${categoryName}`
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
  return /\b(abonnement|assurance|course|courses|essence|loyer|salaire)\b/.test(
    normalized,
  )
    ? "monthly"
    : "none";
}

function clampInteger(
  value: number | undefined,
  minimum: number,
  maximum: number,
  fallback: number,
): number {
  if (!Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(maximum, Math.max(minimum, Math.round(value as number)));
}
