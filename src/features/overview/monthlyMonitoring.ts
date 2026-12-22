import type {
  BudgetTransaction,
  CategoryDefinition,
  MonitoringOptions,
  ReminderFrequency,
} from "../../domain/budgetModel";
import { removeDiacritics } from "../../domain/textNormalization";

export interface MonitoringAccountRow {
  accountId: string;
  balanceCents: number;
  deltaCents: number;
  previousBalanceCents: number;
}

export interface MonitoringMovementRow {
  averageCents: number;
  color: string;
  currentCents: number;
  frequency: ReminderFrequency;
  id: string;
  label: string;
  previousCents: number;
}

export interface MonitoringAlert {
  amountCents?: number;
  detail: string;
  dueDate?: string;
  id: string;
  title: string;
  tone: "info" | "reminder" | "warning";
}

export interface MonthlyMonitoringSummary {
  accountRows: MonitoringAccountRow[];
  alerts: MonitoringAlert[];
  averageMonthCount: number;
  averageMovementCents: number;
  currentMovementCents: number;
  irregularRows: MonitoringMovementRow[];
  isCurrentMonthInProgress: boolean;
  previousMonthLabel: string;
  previousMovementCents: number;
  projectedMovementCents: number;
  referenceMonthKey: string;
  referenceMonthLabel: string;
  regularRows: MonitoringMovementRow[];
  totalBalanceCents: number;
  totalBalanceDeltaCents: number;
  totalPreviousBalanceCents: number;
}

export interface MonthlyMonitoringOptions {
  allTransactions: BudgetTransaction[];
  availableMonthKeys: string[];
  excludeCategoryIds?: string[];
  initialAccountBalances: Record<string, number>;
  monitoringOptions: MonitoringOptions;
  referenceDate?: Date;
  selectedAccountIds: string[];
  selectedMonthKeys?: string[];
  tagReminderFrequencies: Record<string, ReminderFrequency>;
}

interface MovementGroup {
  color: string;
  frequency: ReminderFrequency;
  id: string;
  label: string;
}

interface ResolvedFrequency extends MovementGroup {
  ignoredTagKeys: string[];
}

/**
 * Builds the monthly steering view from signed movements. Positive and negative
 * values are always preserved; only internal transfers can be excluded.
 */
export function buildMonthlyMonitoringSummary(
  transactions: BudgetTransaction[],
  categories: CategoryDefinition[],
  options: MonthlyMonitoringOptions,
): MonthlyMonitoringSummary {
  const categoryById = new Map(
    categories.map((category) => [category.id, category]),
  );
  const excludedCategoryIds = new Set(options.excludeCategoryIds ?? []);
  const monthKeys = [...new Set(options.availableMonthKeys)]
    .filter(Boolean)
    .sort();
  const selectedMonthKeys = (options.selectedMonthKeys ?? [])
    .filter((monthKey) => monthKeys.includes(monthKey))
    .sort();
  const referenceMonthKey =
    selectedMonthKeys.at(-1) ??
    monthKeys.at(-1) ??
    toMonthKey(options.referenceDate ?? new Date());
  const previousMonthKey = addMonths(referenceMonthKey, -1);
  const averageMonthKeys = Array.from(
    { length: options.monitoringOptions.averageMonthCount },
    (_, index) =>
      addMonths(
        referenceMonthKey,
        index - options.monitoringOptions.averageMonthCount,
      ),
  );
  const referenceDate = options.referenceDate ?? new Date();
  const isCurrentMonthInProgress =
    referenceMonthKey === toMonthKey(referenceDate);
  const tagFrequencyByKey = new Map(
    Object.entries(options.tagReminderFrequencies).map(([tag, frequency]) => [
      normalizeKey(tag),
      frequency,
    ]),
  );

  const relevantTransactions = transactions.filter(
    (transaction) => !excludedCategoryIds.has(transaction.categoryId),
  );
  const monthlyMovementByMonth = sumMovementsByMonth(relevantTransactions);
  const groupById = new Map<string, MovementGroup>();
  const groupAmountByMonth = new Map<string, Map<string, number>>();

  for (const transaction of relevantTransactions) {
    const resolved = resolveTransactionFrequency(
      transaction,
      categoryById,
      tagFrequencyByKey,
    );
    groupById.set(resolved.id, resolved);
    const monthKey = transaction.date.slice(0, 7);
    const amountByGroup =
      groupAmountByMonth.get(monthKey) ?? new Map<string, number>();
    amountByGroup.set(
      resolved.id,
      (amountByGroup.get(resolved.id) ?? 0) + transaction.amountCents,
    );
    groupAmountByMonth.set(monthKey, amountByGroup);
  }

  const rows = [...groupById.values()].map((group): MonitoringMovementRow => ({
    averageCents: averageGroupAmount(
      group.id,
      groupAmountByMonth,
      averageMonthKeys,
    ),
    color: group.color,
    currentCents: groupAmountByMonth.get(referenceMonthKey)?.get(group.id) ?? 0,
    frequency: group.frequency,
    id: group.id,
    label: group.label,
    previousCents: groupAmountByMonth.get(previousMonthKey)?.get(group.id) ?? 0,
  }));
  const regularRows = rows
    .filter((row) => row.frequency === "monthly")
    .filter(
      (row) =>
        row.currentCents !== 0 ||
        row.averageCents !== 0 ||
        row.previousCents !== 0,
    )
    .sort(compareMonitoringRows);
  const irregularRows = rows
    .filter((row) => row.frequency !== "monthly")
    .filter(
      (row) =>
        row.currentCents !== 0 ||
        row.averageCents !== 0 ||
        row.previousCents !== 0,
    )
    .sort(compareMonitoringRows);

  const currentMovementCents =
    monthlyMovementByMonth.get(referenceMonthKey) ?? 0;
  const averageMovementCents = averageMonthAmount(
    monthlyMovementByMonth,
    averageMonthKeys,
  );
  const previousMovementCents =
    monthlyMovementByMonth.get(previousMonthKey) ?? 0;
  const projectedMovementCents = isCurrentMonthInProgress
    ? currentMovementCents +
      regularRows.reduce((sum, row) => sum + expectedRemainingMovement(row), 0)
    : currentMovementCents;
  const accountRows = buildMonitoringAccountRows(
    options.allTransactions,
    options.initialAccountBalances,
    options.selectedAccountIds,
    referenceMonthKey,
  );

  return {
    accountRows,
    alerts: buildMonitoringAlerts({
      averageMonthKeys,
      categoryById,
      groupAmountByMonth,
      monitoringOptions: options.monitoringOptions,
      previousMonthKey,
      referenceDate,
      referenceMonthKey,
      regularRows,
      tagFrequencyByKey,
      transactions: relevantTransactions,
    }),
    averageMonthCount: averageMonthKeys.length,
    averageMovementCents,
    currentMovementCents,
    irregularRows,
    isCurrentMonthInProgress,
    previousMonthLabel: formatMonthKey(previousMonthKey),
    previousMovementCents,
    projectedMovementCents,
    referenceMonthKey,
    referenceMonthLabel: formatMonthKey(referenceMonthKey),
    regularRows,
    totalBalanceCents: accountRows.reduce(
      (sum, row) => sum + row.balanceCents,
      0,
    ),
    totalBalanceDeltaCents: accountRows.reduce(
      (sum, row) => sum + row.deltaCents,
      0,
    ),
    totalPreviousBalanceCents: accountRows.reduce(
      (sum, row) => sum + row.previousBalanceCents,
      0,
    ),
  };
}

function buildMonitoringAccountRows(
  transactions: BudgetTransaction[],
  initialBalances: Record<string, number>,
  selectedAccountIds: string[],
  referenceMonthKey: string,
): MonitoringAccountRow[] {
  const accountIds =
    selectedAccountIds.length > 0
      ? selectedAccountIds
      : [
          ...new Set([
            ...Object.keys(initialBalances),
            ...transactions.map((transaction) => transaction.accountId),
          ]),
        ];
  const referenceEnd = addMonths(referenceMonthKey, 1);

  return accountIds
    .map((accountId) => {
      let balanceCents = initialBalances[accountId] ?? 0;
      let previousBalanceCents = initialBalances[accountId] ?? 0;
      for (const transaction of transactions) {
        if (transaction.accountId !== accountId) {
          continue;
        }
        if (transaction.date.slice(0, 7) < referenceEnd) {
          balanceCents += transaction.amountCents;
        }
        if (transaction.date.slice(0, 7) < referenceMonthKey) {
          previousBalanceCents += transaction.amountCents;
        }
      }
      return {
        accountId,
        balanceCents,
        deltaCents: balanceCents - previousBalanceCents,
        previousBalanceCents,
      };
    })
    .sort((left, right) =>
      left.accountId.localeCompare(right.accountId, "fr-BE"),
    );
}

function buildMonitoringAlerts({
  averageMonthKeys,
  categoryById,
  groupAmountByMonth,
  monitoringOptions,
  previousMonthKey,
  referenceDate,
  referenceMonthKey,
  regularRows,
  tagFrequencyByKey,
  transactions,
}: {
  averageMonthKeys: string[];
  categoryById: Map<string, CategoryDefinition>;
  groupAmountByMonth: Map<string, Map<string, number>>;
  monitoringOptions: MonitoringOptions;
  previousMonthKey: string;
  referenceDate: Date;
  referenceMonthKey: string;
  regularRows: MonitoringMovementRow[];
  tagFrequencyByKey: Map<string, ReminderFrequency>;
  transactions: BudgetTransaction[];
}): MonitoringAlert[] {
  const alerts: MonitoringAlert[] = [];
  const overrunThreshold = (averageCents: number) =>
    Math.max(
      monitoringOptions.overrunMinimumCents,
      Math.round(
        (Math.abs(averageCents) * monitoringOptions.overrunPercent) / 100,
      ),
    );

  for (const row of regularRows) {
    const currentOverrunCents = spendingOverrun(
      row.currentCents,
      row.averageCents,
    );
    if (
      monitoringOptions.overrunAlertsEnabled &&
      currentOverrunCents >= overrunThreshold(row.averageCents)
    ) {
      alerts.push({
        amountCents: currentOverrunCents,
        detail: `${formatSignedCents(row.currentCents)} ce mois, contre ${formatSignedCents(
          row.averageCents,
        )} en moyenne (${formatPositiveCents(currentOverrunCents)} de plus).`,
        id: `current-overrun-${row.id}`,
        title: `${row.label} dépasse sa moyenne`,
        tone: "warning",
      });
    }

    const previousAverageKeys = averageMonthKeys.map((monthKey) =>
      addMonths(monthKey, -1),
    );
    const previousAverageCents = averageGroupAmount(
      row.id,
      groupAmountByMonth,
      previousAverageKeys,
    );
    const previousCents =
      groupAmountByMonth.get(previousMonthKey)?.get(row.id) ?? 0;
    const previousOverrunCents = spendingOverrun(
      previousCents,
      previousAverageCents,
    );
    if (
      monitoringOptions.overrunAlertsEnabled &&
      previousOverrunCents >= overrunThreshold(previousAverageCents)
    ) {
      alerts.push({
        amountCents: previousOverrunCents,
        detail: `${formatSignedCents(previousCents)} en ${formatMonthKey(
          previousMonthKey,
        )}, contre ${formatSignedCents(previousAverageCents)} en moyenne (${formatPositiveCents(
          previousOverrunCents,
        )} de plus).`,
        id: `previous-overrun-${row.id}`,
        title: `${row.label} a dépassé sa moyenne le mois dernier`,
        tone: "warning",
      });
    }
  }

  if (monitoringOptions.reminderAlertsEnabled) {
    alerts.push(
      ...buildUpcomingReminderAlerts(
        transactions,
        categoryById,
        tagFrequencyByKey,
        monitoringOptions,
        referenceMonthKey,
        referenceDate,
      ),
    );
  }

  const ignoredCategoryIds = new Set(
    monitoringOptions.ignoredIrregularCategoryIds,
  );
  const ignoredTagKeys = new Set(
    monitoringOptions.ignoredIrregularTags.map(normalizeKey),
  );
  for (const transaction of transactions) {
    if (
      !monitoringOptions.largeMovementAlertsEnabled ||
      transaction.date.slice(0, 7) !== referenceMonthKey ||
      Math.abs(transaction.amountCents) <
        monitoringOptions.largeMovementThresholdCents ||
      ignoredCategoryIds.has(transaction.categoryId) ||
      transaction.tags.some((tag) => ignoredTagKeys.has(normalizeKey(tag)))
    ) {
      continue;
    }
    const resolved = resolveTransactionFrequency(
      transaction,
      categoryById,
      tagFrequencyByKey,
    );
    if (resolved.frequency === "monthly") {
      continue;
    }
    alerts.push({
      amountCents: Math.abs(transaction.amountCents),
      detail: `${formatSignedCents(transaction.amountCents)} le ${formatIsoDate(
        transaction.date,
      )} · ${transaction.description}`,
      id: `large-${transaction.id}`,
      title: `Mouvement irrégulier important · ${resolved.label}`,
      tone: "info",
    });
  }

  return alerts
    .sort(
      (left, right) =>
        getAlertPriority(left) - getAlertPriority(right) ||
        (left.dueDate ?? "").localeCompare(right.dueDate ?? "") ||
        (right.amountCents ?? 0) - (left.amountCents ?? 0),
    )
    .slice(0, monitoringOptions.maxDisplayedAlerts);
}

function getAlertPriority(alert: MonitoringAlert): number {
  if (alert.tone === "reminder") {
    return 0;
  }
  if (alert.tone === "warning") {
    return 1;
  }
  return 2;
}

function buildUpcomingReminderAlerts(
  transactions: BudgetTransaction[],
  categoryById: Map<string, CategoryDefinition>,
  tagFrequencyByKey: Map<string, ReminderFrequency>,
  monitoringOptions: MonitoringOptions,
  referenceMonthKey: string,
  referenceDate: Date,
): MonitoringAlert[] {
  const latestBySignature = new Map<
    string,
    { transaction: BudgetTransaction; group: ResolvedFrequency }
  >();

  for (const transaction of transactions) {
    const group = resolveTransactionFrequency(
      transaction,
      categoryById,
      tagFrequencyByKey,
    );
    if (
      group.frequency === "none" ||
      transaction.date.slice(0, 7) > referenceMonthKey
    ) {
      continue;
    }
    const signature = `${group.id}|${normalizeKey(transaction.description)}`;
    const current = latestBySignature.get(signature);
    if (!current || transaction.date > current.transaction.date) {
      latestBySignature.set(signature, { group, transaction });
    }
  }

  const today = startOfDay(referenceDate);
  const alerts: MonitoringAlert[] = [];
  for (const [signature, { group, transaction }] of latestBySignature) {
    let nextDueDate = addFrequency(
      parseIsoDate(transaction.date),
      group.frequency,
    );
    while (nextDueDate < today) {
      nextDueDate = addFrequency(nextDueDate, group.frequency);
    }
    const daysUntilDue = differenceInCalendarDays(nextDueDate, today);
    if (daysUntilDue > reminderLeadDays(group.frequency, monitoringOptions)) {
      continue;
    }
    alerts.push({
      amountCents: Math.abs(transaction.amountCents),
      detail: `${formatDueDelay(daysUntilDue)} · dernier mouvement de ${formatSignedCents(
        transaction.amountCents,
      )} le ${formatIsoDate(transaction.date)} · fréquence ${formatFrequency(group.frequency)}.`,
      dueDate: toIsoDate(nextDueDate),
      id: `reminder-${toIsoDate(nextDueDate)}-${signature}`,
      title: `${group.label} à prévoir le ${formatDate(nextDueDate)}`,
      tone: "reminder",
    });
  }
  return alerts;
}

function reminderLeadDays(
  frequency: ReminderFrequency,
  monitoringOptions: MonitoringOptions,
): number {
  switch (frequency) {
    case "weekly":
      return monitoringOptions.weeklyReminderLeadDays;
    case "monthly":
      return monitoringOptions.monthlyReminderLeadDays;
    case "annual":
      return monitoringOptions.annualReminderLeadDays;
    default:
      return 0;
  }
}

function addFrequency(date: Date, frequency: ReminderFrequency): Date {
  switch (frequency) {
    case "weekly": {
      const nextDate = new Date(date);
      nextDate.setUTCDate(nextDate.getUTCDate() + 7);
      return nextDate;
    }
    case "monthly":
      return addCalendarMonths(date, 1);
    case "annual":
      return addCalendarMonths(date, 12);
    default:
      return new Date(date);
  }
}

function addCalendarMonths(date: Date, monthCount: number): Date {
  const targetMonth = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + monthCount, 1),
  );
  const lastDayOfTargetMonth = new Date(
    Date.UTC(targetMonth.getUTCFullYear(), targetMonth.getUTCMonth() + 1, 0),
  ).getUTCDate();
  targetMonth.setUTCDate(Math.min(date.getUTCDate(), lastDayOfTargetMonth));
  return targetMonth;
}

function startOfDay(date: Date): Date {
  return new Date(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()),
  );
}

function parseIsoDate(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function toIsoDate(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(
    date.getUTCDate(),
  ).padStart(2, "0")}`;
}

function differenceInCalendarDays(later: Date, earlier: Date): number {
  return Math.round((later.getTime() - earlier.getTime()) / 86_400_000);
}

function formatDueDelay(daysUntilDue: number): string {
  if (daysUntilDue === 0) {
    return "Échéance estimée aujourd’hui";
  }
  if (daysUntilDue === 1) {
    return "Échéance estimée demain";
  }
  return `Échéance estimée dans ${daysUntilDue} jours`;
}

function formatFrequency(frequency: ReminderFrequency): string {
  switch (frequency) {
    case "weekly":
      return "hebdomadaire";
    case "monthly":
      return "mensuelle";
    case "annual":
      return "annuelle";
    default:
      return "non définie";
  }
}

function formatDate(date: Date): string {
  return new Intl.DateTimeFormat("fr-BE", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

function resolveTransactionFrequency(
  transaction: BudgetTransaction,
  categoryById: Map<string, CategoryDefinition>,
  tagFrequencyByKey: Map<string, ReminderFrequency>,
): ResolvedFrequency {
  const category = categoryById.get(transaction.categoryId);
  const taggedFrequency = transaction.tags
    .map((tag) => ({
      frequency: tagFrequencyByKey.get(normalizeKey(tag)),
      tag,
    }))
    .find((candidate) => candidate.frequency && candidate.frequency !== "none");
  if (taggedFrequency?.frequency) {
    return {
      color: category?.color ?? "#51836b",
      frequency: taggedFrequency.frequency,
      id: `tag:${normalizeKey(taggedFrequency.tag)}`,
      ignoredTagKeys: transaction.tags.map(normalizeKey),
      label: `#${taggedFrequency.tag}`,
    };
  }

  const subcategory = category?.subcategories.find(
    (candidate) => candidate.id === transaction.subcategoryId,
  );
  if (subcategory?.reminderFrequency !== undefined) {
    return {
      color: category?.color ?? "#51836b",
      frequency: subcategory.reminderFrequency,
      id: `subcategory:${transaction.categoryId}:${subcategory.id}`,
      ignoredTagKeys: transaction.tags.map(normalizeKey),
      label: `${category?.name ?? "Sans catégorie"} · ${subcategory.name}`,
    };
  }

  const frequency = category?.reminderFrequency ?? "none";
  return {
    color: category?.color ?? "#7b8794",
    frequency,
    id: `category:${transaction.categoryId}`,
    ignoredTagKeys: transaction.tags.map(normalizeKey),
    label: category?.name ?? "Sans catégorie",
  };
}

function sumMovementsByMonth(
  transactions: BudgetTransaction[],
): Map<string, number> {
  const result = new Map<string, number>();
  for (const transaction of transactions) {
    const monthKey = transaction.date.slice(0, 7);
    result.set(monthKey, (result.get(monthKey) ?? 0) + transaction.amountCents);
  }
  return result;
}

function averageMonthAmount(
  amountByMonth: Map<string, number>,
  monthKeys: string[],
): number {
  if (monthKeys.length === 0) {
    return 0;
  }
  return Math.round(
    monthKeys.reduce(
      (sum, monthKey) => sum + (amountByMonth.get(monthKey) ?? 0),
      0,
    ) / monthKeys.length,
  );
}

function averageGroupAmount(
  groupId: string,
  amountByMonth: Map<string, Map<string, number>>,
  monthKeys: string[],
): number {
  if (monthKeys.length === 0) {
    return 0;
  }
  return Math.round(
    monthKeys.reduce(
      (sum, monthKey) => sum + (amountByMonth.get(monthKey)?.get(groupId) ?? 0),
      0,
    ) / monthKeys.length,
  );
}

function spendingOverrun(currentCents: number, averageCents: number): number {
  if (currentCents >= 0 || averageCents >= 0) {
    return 0;
  }
  return Math.max(0, Math.abs(currentCents) - Math.abs(averageCents));
}

function expectedRemainingMovement(row: MonitoringMovementRow): number {
  const remainingCents = row.averageCents - row.currentCents;
  if (row.averageCents < 0) {
    return Math.min(0, remainingCents);
  }
  if (row.averageCents > 0) {
    return Math.max(0, remainingCents);
  }
  return 0;
}

function compareMonitoringRows(
  left: MonitoringMovementRow,
  right: MonitoringMovementRow,
): number {
  return (
    Math.abs(right.currentCents || right.averageCents) -
      Math.abs(left.currentCents || left.averageCents) ||
    left.label.localeCompare(right.label, "fr-BE")
  );
}

function normalizeKey(value: string): string {
  return removeDiacritics(value).toLowerCase().replace(/\s+/g, " ").trim();
}

function addMonths(monthKey: string, offset: number): string {
  const [year, month] = monthKey.split("-").map(Number);
  if (!year || !month) {
    return "";
  }
  const date = new Date(Date.UTC(year, month - 1 + offset, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function toMonthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function formatMonthKey(monthKey: string): string {
  const [year, month] = monthKey.split("-").map(Number);
  if (!year || !month) {
    return "période indisponible";
  }
  return new Intl.DateTimeFormat("fr-BE", {
    month: "long",
    year: "numeric",
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

function formatIsoDate(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Intl.DateTimeFormat("fr-BE").format(
    new Date(Date.UTC(year, month - 1, day)),
  );
}

function formatSignedCents(amountCents: number): string {
  return new Intl.NumberFormat("fr-BE", {
    currency: "EUR",
    signDisplay: "always",
    style: "currency",
  }).format(amountCents / 100);
}

function formatPositiveCents(amountCents: number): string {
  return new Intl.NumberFormat("fr-BE", {
    currency: "EUR",
    style: "currency",
  }).format(Math.abs(amountCents) / 100);
}
