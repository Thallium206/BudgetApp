import { describe, expect, it } from "vitest";
import type {
  BudgetTransaction,
  CategoryDefinition,
} from "../../domain/budgetModel";
import { buildDashboardModel, getDashboardMonths } from "./dashboardModel";

const categories: CategoryDefinition[] = [
  {
    id: "food",
    name: "Alimentation",
    color: "#123456",
    archived: false,
    subcategories: [],
  },
];
function transaction(
  id: string,
  amountCents: number,
  date: string,
  categoryId = "food",
): BudgetTransaction {
  return {
    id,
    amountCents,
    date,
    categoryId,
    accountId: "Compte",
    description: id,
    tags: [],
  };
}

describe("dashboard model", () => {
  it("separates gross cash flows, refunds and internal transfers without altering records", () => {
    const transactions = [
      transaction("expense", -5000, "2026-02-05"),
      transaction("refund", 1000, "2026-02-06"),
      transaction("salary", 20000, "2026-02-01", "salary"),
      transaction("transfer-out", -10000, "2026-02-07", "transfert"),
      transaction("transfer-in", 10000, "2026-02-07", "transfert"),
      transaction("previous", -3000, "2026-01-05"),
    ];
    const before = JSON.stringify(transactions);
    const result = buildDashboardModel(transactions, categories, "2026-02");
    expect(result.selectedMonth).toEqual({
      monthKey: "2026-02",
      incomeCents: 21000,
      expenseCents: 5000,
      netCents: 16000,
      transactionCount: 3,
    });
    expect(result.topCategories[0]).toMatchObject({
      name: "Alimentation",
      amountCents: 5000,
      share: 1,
    });
    expect(result.excludedTransferCount).toBe(2);
    expect(result.recentTransactions).toHaveLength(5);
    expect(JSON.stringify(transactions)).toBe(before);
  });

  it("keeps six consecutive calendar months across year boundaries and marks missing months", () => {
    const result = buildDashboardModel(
      [transaction("old", -100, "2025-12-30")],
      categories,
      "2026-02",
    );
    expect(result.months.map((month) => month.monthKey)).toEqual([
      "2025-09",
      "2025-10",
      "2025-11",
      "2025-12",
      "2026-01",
      "2026-02",
    ]);
    expect(result.months[3].expenseCents).toBe(100);
    expect(result.months[4].transactionCount).toBe(0);
    expect(result.selectedMonth.netCents).toBe(0);
    expect(result.latestTransactionDate).toBe("2025-12-30");
  });

  it("selects latest available month, falls back to local current month for empty data", () => {
    expect(
      getDashboardMonths([
        transaction("a", 1, "2025-05-01"),
        transaction("b", 1, "2026-02-01"),
        transaction("c", 1, "2026-02-05"),
      ]),
    ).toEqual(["2026-02", "2025-05"]);
    expect(getDashboardMonths([], new Date(2026, 11, 21))).toEqual(["2026-12"]);
  });

  it("counts aggregated source rows but never multiplies their summed amounts", () => {
    const entry = {
      ...transaction("batch", -7000, "2026-02-01", "missing"),
      sourceRowCount: 4,
    };
    const result = buildDashboardModel([entry], [], "2026-02");
    expect(result.selectedMonth.transactionCount).toBe(4);
    expect(result.selectedMonth.expenseCents).toBe(7000);
    expect(result.topCategories[0].name).toBe("Sans catégorie");
  });
});
