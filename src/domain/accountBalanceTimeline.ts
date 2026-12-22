import type { BudgetTransaction } from "./budgetModel";

export interface DailyAccountBalance {
  accountBalanceCents: number;
  dailyMovementCents: number;
  date: string;
}

export function buildDailyAccountBalanceTimeline(
  transactions: BudgetTransaction[],
  dates: string[],
  initialBalances: Record<string, number> = {},
): DailyAccountBalance[] {
  const movementByDate = new Map<string, number>();
  for (const transaction of transactions) {
    const date = transaction.date.slice(0, 10);
    movementByDate.set(
      date,
      (movementByDate.get(date) ?? 0) + transaction.amountCents,
    );
  }

  return [...new Set(dates)].sort().map((date) => {
    return {
      accountBalanceCents: buildBalanceAtDate(
        transactions,
        initialBalances,
        date,
      ),
      dailyMovementCents: movementByDate.get(date) ?? 0,
      date,
    };
  });
}

function buildBalanceAtDate(
  transactions: BudgetTransaction[],
  initialBalances: Record<string, number>,
  date: string,
): number {
  const openingCents = Object.values(initialBalances).reduce(
    (sum, value) => sum + value,
    0,
  );
  return transactions.reduce(
    (balanceCents, transaction) =>
      transaction.date.slice(0, 10) <= date
        ? balanceCents + transaction.amountCents
        : balanceCents,
    openingCents,
  );
}
