import { describe, expect, it } from "vitest";
import { buildDailyAccountBalanceTimeline } from "./accountBalanceTimeline";
import type { BudgetTransaction } from "./budgetModel";

describe("buildDailyAccountBalanceTimeline", () => {
  it("adds signed daily movements to the previous account balance", () => {
    const transactions = [
      transaction("income-a", "2026-07-10", 1_500),
      transaction("income-b", "2026-07-10", 1_500),
      transaction("expense", "2026-07-10", -5_000),
    ];
    const initialBalances = { Checking: 250_000 };

    expect(
      buildDailyAccountBalanceTimeline(
        transactions,
        ["2026-07-10"],
        initialBalances,
      ),
    ).toEqual([
      {
        accountBalanceCents: 248_000,
        dailyMovementCents: -2_000,
        date: "2026-07-10",
      },
    ]);
  });

  it("uses a Début row as an opening balance without adding it to the daily movement", () => {
    const transactions = [transaction("expense", "2026-07-10", -2_000)];
    const initialBalances = { Checking: 250_000 };

    expect(
      buildDailyAccountBalanceTimeline(
        transactions,
        ["2026-07-10"],
        initialBalances,
      ),
    ).toEqual([
      {
        accountBalanceCents: 248_000,
        dailyMovementCents: -2_000,
        date: "2026-07-10",
      },
    ]);
  });
});

function transaction(
  id: string,
  date: string,
  amountCents: number,
): BudgetTransaction {
  return {
    accountId: "Checking",
    amountCents,
    categoryId: "other",
    date,
    description: id,
    id,
    sourcePeriodIndex: 1,
    sourceRowNumber: id === "income-a" ? 3 : id === "income-b" ? 4 : 5,
    tags: [],
  };
}
