import type { AccountBalanceCheck, BudgetTransaction } from "./budgetModel";
import type { EnrichedBudgetTransaction } from "./transactionFilters";

export interface TransactionTotals {
  expenseCents: number;
  incomeCents: number;
  balanceCents: number;
}

export interface AccountSettingsRow {
  accountId: string;
  balanceCents: number;
  expenseCents: number;
  incomeCents: number;
  initialBalanceCents: number;
  lastTransactionDate?: string;
  transactionCount: number;
}

export function buildTrackedAccountBalances(
  transactions: BudgetTransaction[],
  initialBalances: Record<string, number>,
  trackedAccounts: string[],
): AccountSettingsRow[] {
  const trackedAccountSet = new Set(trackedAccounts);
  const rowByAccount = new Map<string, AccountSettingsRow>();
  for (const accountId of trackedAccounts) {
    const initialBalanceCents = initialBalances[accountId] ?? 0;
    rowByAccount.set(accountId, {
      accountId,
      balanceCents: initialBalanceCents,
      expenseCents: 0,
      incomeCents: 0,
      initialBalanceCents,
      transactionCount: 0,
    });
  }

  for (const transaction of transactions) {
    if (!trackedAccountSet.has(transaction.accountId)) {
      continue;
    }
    const row = rowByAccount.get(transaction.accountId);
    if (!row) {
      continue;
    }
    row.balanceCents += transaction.amountCents;
    row.transactionCount += transaction.sourceRowCount ?? 1;
    if (transaction.amountCents >= 0) {
      row.incomeCents += transaction.amountCents;
    } else {
      row.expenseCents += Math.abs(transaction.amountCents);
    }
    if (
      !row.lastTransactionDate ||
      transaction.date > row.lastTransactionDate
    ) {
      row.lastTransactionDate = transaction.date;
    }
  }

  return [...rowByAccount.values()].sort((left, right) =>
    left.accountId.localeCompare(right.accountId, "fr-BE"),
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

export function summarizeTransactions(
  transactions: EnrichedBudgetTransaction[],
): TransactionTotals {
  return transactions.reduce<TransactionTotals>(
    (totals, transaction) => {
      if (transaction.amountCents < 0) {
        totals.expenseCents += Math.abs(transaction.amountCents);
      } else {
        totals.incomeCents += transaction.amountCents;
      }
      totals.balanceCents += transaction.amountCents;
      return totals;
    },
    {
      expenseCents: 0,
      incomeCents: 0,
      balanceCents: 0,
    },
  );
}
