import { buildDailyAccountBalanceTimeline } from "../../domain/accountBalanceTimeline";
import type {
  BudgetTransaction,
  CategoryDefinition,
} from "../../domain/budgetModel";
import { getAvailableMonths } from "../../domain/transactionFilters";

export const GRAPH_AXIS_WIDTH_PX = 58;
export const GRAPH_DAY_STEP_WIDTH = 29;
export const GRAPH_LINE_CHART_HEIGHT = 184;
export const GRAPH_LINE_CHART_PADDING = 12;
export const GRAPH_LINE_CHART_TOP_OFFSET = 14;
const GRAPH_CATEGORY_DETAIL_MIN_WIDTH_PX = 320;
const GRAPH_CATEGORY_DETAIL_COLUMN_WIDTH_PX = 230;
const FILTER_NONE_VALUE = "__budget_filter_none__";

export interface GraphFilters {
  monthKeys: string[];
  yearKeys: string[];
}

export interface GraphDailyPoint {
  active: boolean;
  accountBalanceCents: number;
  accountBalancesCents: Record<string, number>;
  categoryDetails: GraphDailyCategoryDetail[];
  date: string;
  dailyMovementCents: number;
  dayOfMonth: number;
  expenseCents: number;
  incomeCents: number;
  monthKey: string;
  transactionDetails: GraphDailyTransactionDetail[];
  transactionCount: number;
}

export interface GraphDailyCategoryDetail {
  categoryId: string;
  categoryName: string;
  color: string;
  expenseCents: number;
  incomeCents: number;
  netCents: number;
  transactionCount: number;
}

export interface GraphDailyTransactionDetail {
  accountId: string;
  amountCents: number;
  categoryName: string;
  description: string;
  id: string;
  tags: string[];
}

export interface GraphExpenseSeries {
  categoryId: string;
  categoryName: string;
  color: string;
  totalExpenseCents: number;
}

export interface GraphMonthSummary {
  activeDayCount: number;
  averageDailyExpenseCents: number;
  dayCount: number;
  deltaAverageNetCents: number;
  deltaPreviousNetCents?: number;
  expenseCents: number;
  incomeCents: number;
  monthKey: string;
  netCents: number;
  transactionCount: number;
}

export interface GraphCategoryMonthRow {
  averageNetCents: number;
  categoryId: string;
  categoryName: string;
  color: string;
  monthNetCents: number[];
  totalNetCents: number;
  transactionCount: number;
}

export interface BudgetGraphReport {
  accountIds: string[];
  averageDailyNetCents: number;
  averageDailyExpenseCents: number;
  averageMonthlyExpenseCents: number;
  averageMonthlyNetCents: number;
  categoryRows: GraphCategoryMonthRow[];
  dailyPoints: GraphDailyPoint[];
  monthKeys: string[];
  monthSummaries: GraphMonthSummary[];
  totalExpenseCents: number;
  totalIncomeCents: number;
  totalNetCents: number;
  transactionCount: number;
}

export function buildBudgetGraphReport(
  accountTransactions: BudgetTransaction[],
  detailTransactions: BudgetTransaction[],
  initialBalances: Record<string, number>,
  categories: CategoryDefinition[],
  filters: GraphFilters,
): BudgetGraphReport {
  const monthKeys = getGraphMonthKeys(accountTransactions, filters);
  const monthKeySet = new Set(monthKeys);
  const accountIds = [
    ...new Set([
      ...Object.keys(initialBalances),
      ...accountTransactions.map((transaction) => transaction.accountId),
    ]),
  ].sort((left, right) => left.localeCompare(right, "fr-BE"));
  const dailyPointByDate = new Map<string, GraphDailyPoint>();
  const monthSummaryByKey = new Map<string, GraphMonthSummary>();
  const categoryById = new Map(
    categories.map((category) => [category.id, category]),
  );
  const categoryRowById = new Map<
    string,
    Omit<GraphCategoryMonthRow, "averageNetCents" | "totalNetCents"> & {
      totalNetCents: number;
    }
  >();

  for (const monthKey of monthKeys) {
    const dayCount = getDaysInMonth(monthKey);
    monthSummaryByKey.set(monthKey, {
      activeDayCount: 0,
      averageDailyExpenseCents: 0,
      dayCount,
      deltaAverageNetCents: 0,
      expenseCents: 0,
      incomeCents: 0,
      monthKey,
      netCents: 0,
      transactionCount: 0,
    });

    for (let day = 1; day <= dayCount; day += 1) {
      const date = createDateKey(monthKey, day);
      dailyPointByDate.set(date, {
        active: false,
        accountBalanceCents: 0,
        accountBalancesCents: {},
        categoryDetails: [],
        date,
        dailyMovementCents: 0,
        dayOfMonth: day,
        expenseCents: 0,
        incomeCents: 0,
        monthKey,
        transactionDetails: [],
        transactionCount: 0,
      });
    }
  }

  for (const transaction of accountTransactions) {
    const monthKey = getBudgetMonthKey(transaction);
    if (!monthKeySet.has(monthKey)) {
      continue;
    }

    const transactionCount = transaction.sourceRowCount ?? 1;
    const date = transaction.date.slice(0, 10);
    const dailyPoint = dailyPointByDate.get(date);
    const monthSummary = monthSummaryByKey.get(monthKey);
    const category = categoryById.get(transaction.categoryId);
    const categoryName = category?.name ?? "Sans catégorie";

    if (dailyPoint) {
      dailyPoint.active = true;
      dailyPoint.transactionCount += transactionCount;
      if (transaction.amountCents >= 0) {
        dailyPoint.incomeCents += transaction.amountCents;
      } else {
        dailyPoint.expenseCents += Math.abs(transaction.amountCents);
      }

      dailyPoint.transactionDetails.push({
        accountId: transaction.accountId,
        amountCents: transaction.amountCents,
        categoryName,
        description: transaction.description,
        id: transaction.id,
        tags: transaction.tags,
      });
    }

    if (monthSummary) {
      monthSummary.netCents += transaction.amountCents;
      monthSummary.transactionCount += transactionCount;
      if (transaction.amountCents >= 0) {
        monthSummary.incomeCents += transaction.amountCents;
      } else {
        monthSummary.expenseCents += Math.abs(transaction.amountCents);
      }
    }
  }

  for (const transaction of detailTransactions) {
    const monthKey = getBudgetMonthKey(transaction);
    if (!monthKeySet.has(monthKey)) {
      continue;
    }

    const transactionCount = transaction.sourceRowCount ?? 1;
    const dailyPoint = dailyPointByDate.get(transaction.date.slice(0, 10));
    const category = categoryById.get(transaction.categoryId);
    const categoryName = category?.name ?? "Sans catégorie";
    const categoryColor = category?.color ?? "#7b8794";

    if (dailyPoint) {
      const categoryDetail = dailyPoint.categoryDetails.find(
        (detail) => detail.categoryId === transaction.categoryId,
      ) ?? {
        categoryId: transaction.categoryId,
        categoryName,
        color: categoryColor,
        expenseCents: 0,
        incomeCents: 0,
        netCents: 0,
        transactionCount: 0,
      };
      categoryDetail.netCents += transaction.amountCents;
      categoryDetail.transactionCount += transactionCount;
      if (transaction.amountCents >= 0) {
        categoryDetail.incomeCents += transaction.amountCents;
      } else {
        categoryDetail.expenseCents += Math.abs(transaction.amountCents);
      }
      if (!dailyPoint.categoryDetails.includes(categoryDetail)) {
        dailyPoint.categoryDetails.push(categoryDetail);
      }
    }

    const existingCategoryRow = categoryRowById.get(transaction.categoryId) ?? {
      categoryId: transaction.categoryId,
      categoryName,
      color: categoryColor,
      monthNetCents: monthKeys.map(() => 0),
      totalNetCents: 0,
      transactionCount: 0,
    };
    const monthIndex = monthKeys.indexOf(monthKey);
    existingCategoryRow.monthNetCents[monthIndex] += transaction.amountCents;
    existingCategoryRow.totalNetCents += transaction.amountCents;
    existingCategoryRow.transactionCount += transactionCount;
    categoryRowById.set(transaction.categoryId, existingCategoryRow);
  }

  const dailyPoints = [...dailyPointByDate.values()].sort((left, right) =>
    left.date.localeCompare(right.date),
  );
  const balanceByDate = new Map(
    buildDailyAccountBalanceTimeline(
      accountTransactions,
      dailyPoints.map((point) => point.date),
      initialBalances,
    ).map((balance) => [balance.date, balance]),
  );
  const accountBalanceByIdAndDate = new Map(
    accountIds.map((accountId) => [
      accountId,
      new Map(
        buildDailyAccountBalanceTimeline(
          accountTransactions.filter(
            (transaction) => transaction.accountId === accountId,
          ),
          dailyPoints.map((point) => point.date),
          {
            [accountId]: initialBalances[accountId] ?? 0,
          },
        ).map((balance) => [balance.date, balance.accountBalanceCents]),
      ),
    ]),
  );
  for (const point of dailyPoints) {
    const balance = balanceByDate.get(point.date);
    point.accountBalanceCents = balance?.accountBalanceCents ?? 0;
    point.accountBalancesCents = Object.fromEntries(
      accountIds.map((accountId) => [
        accountId,
        accountBalanceByIdAndDate.get(accountId)?.get(point.date) ?? 0,
      ]),
    );
    point.dailyMovementCents = balance?.dailyMovementCents ?? 0;
    point.categoryDetails.sort(
      (left, right) =>
        right.expenseCents - left.expenseCents ||
        Math.abs(right.netCents) - Math.abs(left.netCents) ||
        left.categoryName.localeCompare(right.categoryName, "fr"),
    );
    point.transactionDetails.sort(
      (left, right) => Math.abs(right.amountCents) - Math.abs(left.amountCents),
    );
  }
  const previousMonthKeyByKey = new Map<string, string>();
  [...monthKeys].sort().forEach((monthKey, index, chronologicalMonthKeys) => {
    if (index > 0) {
      previousMonthKeyByKey.set(monthKey, chronologicalMonthKeys[index - 1]);
    }
  });

  const monthSummaries = monthKeys.map((monthKey) => {
    const monthSummary = monthSummaryByKey.get(monthKey) ?? {
      activeDayCount: 0,
      averageDailyExpenseCents: 0,
      dayCount: getDaysInMonth(monthKey),
      deltaAverageNetCents: 0,
      expenseCents: 0,
      incomeCents: 0,
      monthKey,
      netCents: 0,
      transactionCount: 0,
    };

    monthSummary.activeDayCount = dailyPoints.filter(
      (point) => point.monthKey === monthKey && point.active,
    ).length;
    monthSummary.averageDailyExpenseCents =
      monthSummary.dayCount === 0
        ? 0
        : Math.round(monthSummary.expenseCents / monthSummary.dayCount);
    const previousMonthKey = previousMonthKeyByKey.get(monthKey);
    monthSummary.deltaPreviousNetCents =
      previousMonthKey === undefined
        ? undefined
        : monthSummary.netCents -
          (monthSummaryByKey.get(previousMonthKey)?.netCents ?? 0);

    return monthSummary;
  });
  const totalExpenseCents = monthSummaries.reduce(
    (sum, month) => sum + month.expenseCents,
    0,
  );
  const totalIncomeCents = monthSummaries.reduce(
    (sum, month) => sum + month.incomeCents,
    0,
  );
  const totalNetCents = monthSummaries.reduce(
    (sum, month) => sum + month.netCents,
    0,
  );
  const totalDayCount = monthSummaries.reduce(
    (sum, month) => sum + month.dayCount,
    0,
  );
  const averageMonthlyExpenseCents =
    monthSummaries.length === 0
      ? 0
      : Math.round(totalExpenseCents / monthSummaries.length);
  const averageMonthlyNetCents =
    monthSummaries.length === 0
      ? 0
      : Math.round(totalNetCents / monthSummaries.length);
  const averageDailyExpenseCents =
    totalDayCount === 0 ? 0 : Math.round(totalExpenseCents / totalDayCount);
  const averageDailyNetCents =
    totalDayCount === 0 ? 0 : Math.round(totalNetCents / totalDayCount);

  for (const monthSummary of monthSummaries) {
    monthSummary.deltaAverageNetCents =
      monthSummary.netCents - averageMonthlyNetCents;
  }

  const categoryRows = [...categoryRowById.values()]
    .map((row) => ({
      ...row,
      averageNetCents:
        monthKeys.length === 0
          ? 0
          : Math.round(row.totalNetCents / monthKeys.length),
    }))
    .filter((row) => row.totalNetCents !== 0)
    .sort(
      (left, right) =>
        Math.abs(right.totalNetCents) - Math.abs(left.totalNetCents),
    );

  return {
    accountIds,
    averageDailyNetCents,
    averageDailyExpenseCents,
    averageMonthlyExpenseCents,
    averageMonthlyNetCents,
    categoryRows,
    dailyPoints,
    monthKeys,
    monthSummaries,
    totalExpenseCents,
    totalIncomeCents,
    totalNetCents,
    transactionCount: monthSummaries.reduce(
      (sum, month) => sum + month.transactionCount,
      0,
    ),
  };
}

export function getGraphMonthKeys(
  transactions: BudgetTransaction[],
  filters: GraphFilters,
): string[] {
  if (
    isNoFilterSelection(filters.yearKeys) ||
    isNoFilterSelection(filters.monthKeys)
  ) {
    return [];
  }

  if (hasNarrowFilterSelection(filters.monthKeys)) {
    return [...filters.monthKeys]
      .filter((monthKey) => /^\d{4}-\d{2}$/.test(monthKey))
      .sort((left, right) => right.localeCompare(left));
  }

  return getAvailableMonths(transactions).sort((left, right) =>
    right.localeCompare(left),
  );
}

export function getDaysInMonth(monthKey: string): number {
  const [year, month] = monthKey.split("-").map(Number);
  if (!year || !month) {
    return 0;
  }

  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function createDateKey(monthKey: string, day: number): string {
  return `${monthKey}-${String(day).padStart(2, "0")}`;
}

export function groupGraphDailyPointsByMonth(
  points: GraphDailyPoint[],
): Map<string, GraphDailyPoint[]> {
  const pointsByMonth = new Map<string, GraphDailyPoint[]>();

  for (const point of points) {
    const monthPoints = pointsByMonth.get(point.monthKey) ?? [];
    monthPoints.push(point);
    pointsByMonth.set(point.monthKey, monthPoints);
  }

  return pointsByMonth;
}

export function getDefaultGraphMonthPoint(
  points: GraphDailyPoint[],
): GraphDailyPoint | undefined {
  return (
    [...points].reverse().find((point) => point.active) ??
    points[points.length - 1]
  );
}

export function getGraphMonthPointByDay(
  points: GraphDailyPoint[],
  dayOfMonth: number,
): GraphDailyPoint | undefined {
  return points.find((point) => point.dayOfMonth === dayOfMonth);
}

export function getGraphSelectedPointForMonth(
  points: GraphDailyPoint[],
  selectedPoint: GraphDailyPoint | undefined,
  lockedDayOfMonth: number | undefined,
): GraphDailyPoint | undefined {
  if (lockedDayOfMonth !== undefined) {
    return getGraphMonthPointByDay(points, lockedDayOfMonth);
  }

  return selectedPoint?.monthKey === points[0]?.monthKey
    ? selectedPoint
    : getDefaultGraphMonthPoint(points);
}

export function isGraphPointSelected(
  point: GraphDailyPoint,
  selectedDate: string | undefined,
  lockedDayOfMonth: number | undefined,
): boolean {
  return lockedDayOfMonth === undefined
    ? selectedDate === point.date
    : point.dayOfMonth === lockedDayOfMonth;
}

export function buildGraphExpenseCategorySeries(
  points: GraphDailyPoint[],
): GraphExpenseSeries[] {
  const seriesByCategory = new Map<string, GraphExpenseSeries>();

  for (const point of points) {
    for (const category of point.categoryDetails) {
      if (category.expenseCents <= 0) {
        continue;
      }

      const series = seriesByCategory.get(category.categoryId) ?? {
        categoryId: category.categoryId,
        categoryName: category.categoryName,
        color: category.color,
        totalExpenseCents: 0,
      };
      series.totalExpenseCents += category.expenseCents;
      seriesByCategory.set(category.categoryId, series);
    }
  }

  return [...seriesByCategory.values()].sort(
    (left, right) =>
      right.totalExpenseCents - left.totalExpenseCents ||
      left.categoryName.localeCompare(right.categoryName, "fr"),
  );
}

export function getGraphExpenseCategories(
  point: GraphDailyPoint | undefined,
): GraphDailyCategoryDetail[] {
  if (!point) {
    return [];
  }

  return point.categoryDetails
    .filter((category) => category.expenseCents > 0)
    .sort(
      (left, right) =>
        right.expenseCents - left.expenseCents ||
        left.categoryName.localeCompare(right.categoryName, "fr"),
    );
}

export function getGraphExpenseCategoryCount(point: GraphDailyPoint): number {
  return point.categoryDetails.reduce(
    (count, category) => count + (category.expenseCents > 0 ? 1 : 0),
    0,
  );
}

export function getGraphCategoryColumnCount(categoryCount: number): number {
  if (categoryCount > 10) {
    return 3;
  }

  if (categoryCount > 4) {
    return 2;
  }

  return 1;
}

export function getGraphCategoryDetailWidthPx(columnCount: number): number {
  const safeColumnCount = Math.min(3, Math.max(1, columnCount));
  return Math.max(
    GRAPH_CATEGORY_DETAIL_MIN_WIDTH_PX,
    safeColumnCount * GRAPH_CATEGORY_DETAIL_COLUMN_WIDTH_PX,
  );
}

export function getSignedGraphScaleMaxCents(maxAbsValue: number): number {
  if (maxAbsValue <= 0) {
    return 10000;
  }

  const step = getNiceGraphStepCents(maxAbsValue / 2);
  return step * Math.max(1, Math.ceil(maxAbsValue / step));
}

export function getSignedGraphScaleTicks(scaleMaxCents: number): number[] {
  if (scaleMaxCents <= 0) {
    return [0];
  }

  const halfStep = getNiceGraphStepCents(scaleMaxCents / 2);
  return [
    ...new Set([scaleMaxCents, halfStep, 0, -halfStep, -scaleMaxCents]),
  ].sort((left, right) => right - left);
}

export function getNiceGraphStepCents(rawStep: number): number {
  if (rawStep <= 0) {
    return 10000;
  }

  const exponent = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const fraction = rawStep / exponent;
  const niceFraction =
    fraction <= 1
      ? 1
      : fraction <= 2
        ? 2
        : fraction <= 2.5
          ? 2.5
          : fraction <= 5
            ? 5
            : 10;

  return Math.round(niceFraction * exponent);
}

export function getSignedGraphLineY(
  value: number,
  maxAbsValue: number,
): number {
  if (maxAbsValue <= 0) {
    return GRAPH_LINE_CHART_HEIGHT / 2;
  }

  const ratio = Math.min(1, Math.max(-1, value / maxAbsValue));
  const drawableHeight = GRAPH_LINE_CHART_HEIGHT - GRAPH_LINE_CHART_PADDING * 2;
  return GRAPH_LINE_CHART_PADDING + ((1 - ratio) / 2) * drawableHeight;
}

export function isWeekendDate(date: string): boolean {
  const [year, month, day] = date.split("-").map(Number);
  if (!year || !month || !day) {
    return false;
  }

  const weekDay = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return weekDay === 0 || weekDay === 6;
}

function isNoFilterSelection(values: string[]): boolean {
  return values.includes(FILTER_NONE_VALUE);
}

function hasNarrowFilterSelection(values: string[]): boolean {
  return values.length > 0 && !isNoFilterSelection(values);
}

function getBudgetMonthKey(transaction: BudgetTransaction): string {
  return transaction.date.slice(0, 7);
}
