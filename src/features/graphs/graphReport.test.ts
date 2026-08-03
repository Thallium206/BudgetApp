import { describe, expect, it } from "vitest";
import type {
  BudgetTransaction,
  CategoryDefinition,
} from "../../domain/budgetModel";
import {
  buildBudgetGraphReport,
  getSignedGraphScaleMaxCents,
} from "./graphReport";

const categories: CategoryDefinition[] = [
  {
    archived: false,
    color: "#3158a6",
    id: "other",
    name: "Autre",
    subcategories: [],
  },
];

describe("buildBudgetGraphReport", () => {
  it("keeps a daily balance series for every selected account", () => {
    const transactions: BudgetTransaction[] = [
      transaction("checking-expense", "Checking", "2026-07-01", -1_000),
      transaction("saving-income", "Saving", "2026-07-02", 2_000),
    ];

    const report = buildBudgetGraphReport(
      transactions,
      transactions,
      {
        Checking: 100_000,
        Saving: 50_000,
      },
      categories,
      {
        monthKeys: ["2026-07"],
        yearKeys: ["2026"],
      },
    );

    expect(report.accountIds).toEqual(["Checking", "Saving"]);
    expect(report.dailyPoints[0]).toMatchObject({
      accountBalanceCents: 149_000,
      accountBalancesCents: {
        Checking: 99_000,
        Saving: 50_000,
      },
      dailyMovementCents: -1_000,
    });
    expect(report.dailyPoints[1]).toMatchObject({
      accountBalanceCents: 151_000,
      accountBalancesCents: {
        Checking: 99_000,
        Saving: 52_000,
      },
      dailyMovementCents: 2_000,
    });
  });

  it("uses a smaller graph scale when the largest visible value is smaller", () => {
    expect(getSignedGraphScaleMaxCents(20_000)).toBeLessThan(
      getSignedGraphScaleMaxCents(300_000),
    );
  });
});

function transaction(
  id: string,
  accountId: string,
  date: string,
  amountCents: number,
): BudgetTransaction {
  return {
    accountId,
    amountCents,
    categoryId: "other",
    date,
    description: id,
    id,
    tags: [],
  };
}
