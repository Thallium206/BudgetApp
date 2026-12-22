import type {
  BudgetTransaction,
  CategoryCustomFieldDefinition,
  CategoryDefinition,
} from "../../domain/budgetModel";

export interface CustomFieldDayPoint {
  date: string;
  value: number;
  valueCount: number;
}

export interface CustomFieldMonthValue {
  displayValue: string;
  monthKey: string;
  valueCount: number;
}

export interface CustomFieldSummary {
  dailyPoints: CustomFieldDayPoint[];
  field: CategoryCustomFieldDefinition;
  monthValues: CustomFieldMonthValue[];
  totalDisplayValue: string;
  totalValueCount: number;
}

export interface CustomCategorySummary {
  category: CategoryDefinition;
  fields: CustomFieldSummary[];
  rows: CustomCategoryTransactionRow[];
  transactionCount: number;
}

export interface CustomCategoryTransactionRow {
  amountCents: number;
  date: string;
  id: string;
  values: Record<string, string>;
}

/**
 * Builds the additional metrics shown for explicitly selected categories.
 * Keeping this transformation independent from React makes it reusable and
 * straightforward to test with real or synthetic transaction data.
 */
export function buildCustomCategorySummaries(
  transactions: BudgetTransaction[],
  categories: CategoryDefinition[],
  selectedCategoryIds: string[],
  monthKeys: string[],
): CustomCategorySummary[] {
  if (selectedCategoryIds.length === 0) {
    return [];
  }

  const selectedCategoryIdSet = new Set(selectedCategoryIds);
  return categories
    .filter(
      (category) =>
        selectedCategoryIdSet.has(category.id) &&
        (category.customFields?.length ?? 0) > 0,
    )
    .map((category) => {
      const categoryTransactions = transactions
        .filter((transaction) => transaction.categoryId === category.id)
        .sort((left, right) => left.date.localeCompare(right.date));

      return {
        category,
        fields: (category.customFields ?? []).map((field) =>
          buildCustomFieldSummary(categoryTransactions, field, monthKeys),
        ),
        rows: categoryTransactions
          .filter((transaction) =>
            (category.customFields ?? []).some(
              (field) => getRawValue(transaction, field.id) !== undefined,
            ),
          )
          .map((transaction) => ({
            amountCents: transaction.amountCents,
            date: transaction.date,
            id: transaction.id,
            values: Object.fromEntries(
              (category.customFields ?? []).map((field) => [
                field.id,
                getRawValue(transaction, field.id) ?? "",
              ]),
            ),
          })),
        transactionCount: categoryTransactions.reduce(
          (total, transaction) => total + (transaction.sourceRowCount ?? 1),
          0,
        ),
      };
    });
}

function buildCustomFieldSummary(
  transactions: BudgetTransaction[],
  field: CategoryCustomFieldDefinition,
  monthKeys: string[],
): CustomFieldSummary {
  const valuedTransactions = transactions.filter(
    (transaction) => getRawValue(transaction, field.id) !== undefined,
  );
  const monthValues = monthKeys.map((monthKey) => {
    const monthTransactions = valuedTransactions.filter(
      (transaction) => transaction.date.slice(0, 7) === monthKey,
    );
    return {
      displayValue: summarizeValues(monthTransactions, field),
      monthKey,
      valueCount: monthTransactions.length,
    };
  });
  const dailyNumericValues = new Map<string, number[]>();

  if (field.type === "number") {
    for (const transaction of valuedTransactions) {
      const value = parseLocalizedNumber(
        getRawValue(transaction, field.id) ?? "",
      );
      if (value === undefined) {
        continue;
      }
      const date = transaction.date.slice(0, 10);
      const values = dailyNumericValues.get(date) ?? [];
      values.push(value);
      dailyNumericValues.set(date, values);
    }
  }

  return {
    dailyPoints: [...dailyNumericValues.entries()]
      .sort(([leftDate], [rightDate]) => leftDate.localeCompare(rightDate))
      .map(([date, values]) => ({
        date,
        value: roundAverage(
          values.reduce((total, value) => total + value, 0) / values.length,
        ),
        valueCount: values.length,
      })),
    field,
    monthValues,
    totalDisplayValue: summarizeValues(valuedTransactions, field),
    totalValueCount: valuedTransactions.length,
  };
}

function getRawValue(
  transaction: BudgetTransaction,
  fieldId: string,
): string | undefined {
  const value = transaction.customFields?.[fieldId]?.trim();
  return value || undefined;
}

function summarizeValues(
  transactions: BudgetTransaction[],
  field: CategoryCustomFieldDefinition,
): string {
  if (field.type === "number") {
    const values = transactions
      .map((transaction) =>
        parseLocalizedNumber(getRawValue(transaction, field.id) ?? ""),
      )
      .filter((value): value is number => value !== undefined);
    if (values.length === 0) {
      return "—";
    }
    return formatCustomNumber(
      values.reduce((total, value) => total + value, 0) / values.length,
    );
  }

  const distinctValues = [
    ...new Set(
      transactions
        .map((transaction) => getRawValue(transaction, field.id))
        .filter((value): value is string => value !== undefined),
    ),
  ];
  if (distinctValues.length === 0) {
    return "—";
  }

  const latestValue =
    getRawValue(transactions[transactions.length - 1], field.id) ??
    distinctValues[distinctValues.length - 1];
  const displayValue =
    field.type === "date" && /^\d{4}-\d{2}-\d{2}$/.test(latestValue)
      ? new Intl.DateTimeFormat("fr-BE").format(
          new Date(`${latestValue}T00:00:00`),
        )
      : latestValue;
  return distinctValues.length === 1
    ? displayValue
    : `${displayValue} (+${distinctValues.length - 1})`;
}

export function formatCustomNumber(value: number): string {
  return value.toLocaleString("fr-BE", {
    maximumFractionDigits: 3,
    minimumFractionDigits: 0,
  });
}

export function parseDateAsUtc(date: string): number {
  const [year, month, day] = date.slice(0, 10).split("-").map(Number);
  return Date.UTC(year, month - 1, day);
}

function parseLocalizedNumber(value: string): number | undefined {
  const normalized = value.replace(/\s/g, "").replace(",", ".").trim();
  if (!normalized || !/^[+-]?\d+(?:\.\d+)?$/.test(normalized)) {
    return undefined;
  }
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function roundAverage(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}
