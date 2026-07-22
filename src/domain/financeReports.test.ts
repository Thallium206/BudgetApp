import { describe, expect, it } from "vitest";
import type {
  AccountBalanceCheck,
  BudgetTransaction,
  CategoryDefinition,
} from "./budgetModel";
import {
  buildAccountBalances,
  buildBudgetManagementSummary,
  buildCategoryBalanceAlerts,
  buildExpenseReport,
} from "./financeReports";

const categories: CategoryDefinition[] = [
  {
    id: "course",
    name: "Course",
    color: "#3a7d44",
    archived: false,
    subcategories: [{ id: "alimentation", name: "Alimentation", archived: false }],
  },
  {
    id: "loyer",
    name: "Loyer",
    color: "#3158a6",
    archived: false,
    subcategories: [],
  },
  {
    id: "transfert",
    name: "Transfert",
    color: "#6b7280",
    archived: false,
    balanceAlertEnabled: true,
    subcategories: [],
  },
  {
    id: "assurance",
    name: "Assurance",
    color: "#6e56a3",
    archived: false,
    subcategories: [],
  },
];

describe("buildExpenseReport", () => {
  it("groups signed net amounts by category without hiding positive movements", () => {
    const transactions: BudgetTransaction[] = [
      {
        id: "tx-course",
        accountId: "checking",
        amountCents: -4000,
        date: "2026-07-01",
        description: "Example Grocery",
        categoryId: "course",
        subcategoryId: "alimentation",
        tags: [],
      },
      {
        id: "tx-loyer",
        accountId: "checking",
        amountCents: -80000,
        date: "2026-07-02",
        description: "Loyer",
        categoryId: "loyer",
        tags: [],
      },
      {
        id: "tx-salaire",
        accountId: "checking",
        amountCents: 260000,
        date: "2026-07-03",
        description: "Salaire",
        categoryId: "salaire",
        tags: [],
      },
    ];

    const report = buildExpenseReport(transactions, categories);

    expect(report.totalNetCents).toBe(176000);
    expect(report.totalAbsoluteNetCents).toBe(344000);
    expect(report.totalExpenseCents).toBe(84000);
    expect(report.totalIncomeCents).toBe(260000);
    expect(report.rows.map((row) => row.categoryName)).toEqual(["Sans catégorie", "Loyer", "Course"]);
    expect(report.rows[2]?.subcategories[0]).toMatchObject({
      subcategoryName: "Alimentation",
      amountCents: -4000,
      transactionCount: 1,
    });
  });

  it("nets refunds inside the same category before showing the category balance", () => {
    const transactions: BudgetTransaction[] = [
      {
        id: "tx-loyer",
        accountId: "checking",
        amountCents: -215000,
        date: "2026-05-01",
        description: "Loyer",
        categoryId: "loyer",
        tags: [],
      },
      {
        id: "tx-loyer-refund",
        accountId: "checking",
        amountCents: 134000,
        date: "2026-05-03",
        description: "Remboursement colocation",
        categoryId: "loyer",
        tags: [],
      },
      {
        id: "tx-transfer",
        accountId: "checking",
        amountCents: -50000,
        date: "2026-05-04",
        description: "Transfert epargne",
        categoryId: "transfert",
        tags: [],
      },
    ];

    const report = buildExpenseReport(transactions, categories, {
      excludeTransferCategoryIds: ["transfert"],
    });

    expect(report.totalExpenseCents).toBe(81000);
    expect(report.rows).toEqual([
      expect.objectContaining({
        categoryId: "loyer",
        amountCents: -81000,
        transactionCount: 2,
      }),
    ]);
    expect(report.totalNetCents).toBe(-81000);
    expect(report.totalAbsoluteNetCents).toBe(81000);
    expect(report.ignoredTransferCents).toBe(50000);
  });

  it("can exclude internal transfers from global net reporting", () => {
    const transactions: BudgetTransaction[] = [
      {
        id: "tx-transfer",
        accountId: "checking",
        amountCents: -50000,
        date: "2026-07-01",
        description: "Virement epargne",
        categoryId: "transfert",
        tags: [],
      },
      {
        id: "tx-course",
        accountId: "checking",
        amountCents: -2500,
        date: "2026-07-02",
        description: "Course",
        categoryId: "course",
        tags: [],
      },
    ];

    const report = buildExpenseReport(transactions, categories, {
      excludeTransferCategoryIds: ["transfert"],
    });

    expect(report.totalExpenseCents).toBe(2500);
    expect(report.totalNetCents).toBe(-2500);
    expect(report.totalAbsoluteNetCents).toBe(2500);
    expect(report.ignoredTransferCents).toBe(50000);
    expect(report.rows).toHaveLength(1);
    expect(report.rows[0]?.amountCents).toBe(-2500);
  });

  it("alerts when a monitored category does not net to zero", () => {
    const transactions: BudgetTransaction[] = [
      {
        id: "tx-transfer-out",
        accountId: "checking",
        amountCents: -50000,
        date: "2026-07-01",
        description: "Virement epargne",
        categoryId: "transfert",
        tags: [],
      },
      {
        id: "tx-transfer-in",
        accountId: "saving",
        amountCents: 45000,
        date: "2026-07-01",
        description: "Reception epargne",
        categoryId: "transfert",
        tags: [],
      },
    ];

    const alerts = buildCategoryBalanceAlerts(transactions, categories);

    expect(alerts).toEqual([
      {
        categoryId: "transfert",
        categoryName: "Transfert",
        color: "#6b7280",
        balanceCents: -5000,
        transactionCount: 2,
      },
    ]);
  });

  it("builds practical month comparison and seasonal management alerts", () => {
    const transactions: BudgetTransaction[] = [
      {
        id: "tx-current",
        accountId: "checking",
        amountCents: -120000,
        date: "2026-07-01",
        description: "Loyer",
        categoryId: "loyer",
        sourcePeriodKey: "2026-07",
        tags: [],
      },
      {
        id: "tx-previous",
        accountId: "checking",
        amountCents: -90000,
        date: "2026-06-01",
        description: "Loyer",
        categoryId: "loyer",
        sourcePeriodKey: "2026-06",
        tags: [],
      },
      {
        id: "tx-recent",
        accountId: "checking",
        amountCents: -60000,
        date: "2026-05-01",
        description: "Loyer",
        categoryId: "loyer",
        sourcePeriodKey: "2026-05",
        tags: [],
      },
      {
        id: "tx-seasonal",
        accountId: "checking",
        amountCents: -70000,
        date: "2025-08-01",
        description: "Assurance annuelle",
        categoryId: "assurance",
        sourcePeriodKey: "2025-08",
        tags: [],
      },
      {
        id: "tx-seasonal-baseline",
        accountId: "checking",
        amountCents: -10000,
        date: "2026-05-01",
        description: "Assurance mensuelle",
        categoryId: "assurance",
        sourcePeriodKey: "2026-05",
        tags: [],
      },
    ];

    const summary = buildBudgetManagementSummary(transactions, categories, {
      availableMonthKeys: ["2025-08", "2026-05", "2026-06", "2026-07"],
      selectedMonthKeys: ["2026-07"],
    });

    expect(summary.currentExpenseCents).toBe(120000);
    expect(summary.previousExpenseCents).toBe(90000);
    expect(summary.previousDeltaCents).toBe(30000);
    expect(summary.forecastMonthKey).toBe("2026-08");
    expect(summary.alerts.some((alert) => alert.id === "seasonal-2026-08-assurance")).toBe(true);
  });

  it("builds computed balances by account", () => {
    const transactions: BudgetTransaction[] = [
      {
        id: "tx-initial",
        accountId: "Checking account",
        amountCents: 100000,
        date: "2026-07-01",
        description: "Solde initial",
        categoryId: "debut",
        tags: [],
      },
      {
        id: "tx-expense",
        accountId: "Checking account",
        amountCents: -2250,
        date: "2026-07-03",
        description: "Course",
        categoryId: "course",
        tags: [],
      },
      {
        id: "tx-saving",
        accountId: "A savings account",
        amountCents: 50000,
        date: "2026-07-02",
        description: "Versement",
        categoryId: "transfert",
        tags: [],
      },
    ];

    const balances = buildAccountBalances(transactions);

    expect(balances).toEqual([
      {
        accountId: "A savings account",
        balanceCents: 50000,
        incomeCents: 50000,
        expenseCents: 0,
        transactionCount: 1,
        lastTransactionDate: "2026-07-02",
      },
      {
        accountId: "Checking account",
        balanceCents: 97750,
        incomeCents: 100000,
        expenseCents: 2250,
        transactionCount: 2,
        lastTransactionDate: "2026-07-03",
      },
    ]);
  });

  it("uses the latest Excel balance checkpoint as the account starting point", () => {
    const transactions: BudgetTransaction[] = [
      {
        id: "tx-previous-period",
        accountId: "Savings account",
        amountCents: -99900,
        date: "2026-06-28",
        description: "Already counted in previous period",
        categoryId: "course",
        sourcePeriodKey: "2026-06",
        tags: [],
      },
      {
        id: "tx-current-income",
        accountId: "Savings account",
        amountCents: 5000,
        date: "2026-07-02",
        description: "Remboursement",
        categoryId: "remboursement",
        sourcePeriodKey: "2026-07",
        tags: [],
      },
      {
        id: "tx-current-expense",
        accountId: "Savings account",
        amountCents: -1750,
        date: "2026-07-03",
        description: "Course",
        categoryId: "course",
        sourcePeriodKey: "2026-07",
        tags: [],
      },
    ];
    const balanceChecks: AccountBalanceCheck[] = [
      {
        id: "check-old",
        accountId: "Savings account",
        balanceCents: 10000,
        date: "2026-06-01",
        source: "sample.xlsx",
        sourceSheet: "Juin 2026",
        sourcePeriodKey: "2026-06",
        sourcePeriodLabel: "Juin 2026",
        sourcePeriodIndex: 0,
        sourceRowNumber: 2,
      },
      {
        id: "check-current",
        accountId: "Savings account",
        balanceCents: 20000,
        date: "2026-07-01",
        source: "sample.xlsx",
        sourceSheet: "Juillet 2026",
        sourcePeriodKey: "2026-07",
        sourcePeriodLabel: "Juillet 2026",
        sourcePeriodIndex: 1,
        sourceRowNumber: 2,
      },
    ];

    const [balance] = buildAccountBalances(transactions, balanceChecks);

    expect(balance).toMatchObject({
      accountId: "Savings account",
      balanceCents: 23250,
      incomeCents: 5000,
      expenseCents: 1750,
      transactionCount: 2,
      openingBalanceCents: 20000,
      openingBalanceDate: "2026-07-01",
      balancePeriodLabel: "Juillet 2026",
      lastTransactionDate: "2026-07-03",
    });
  });

  it("can reuse the closing balance cached in the Excel account pivot", () => {
    const transactions: BudgetTransaction[] = [
      {
        id: "tx-current-expense",
        accountId: "Checking account",
        amountCents: -1500,
        date: "2026-07-03",
        description: "Course",
        categoryId: "course",
        sourcePeriodKey: "2026-07",
        tags: [],
      },
    ];
    const balanceChecks: AccountBalanceCheck[] = [
      {
        id: "check-current",
        accountId: "Checking account",
        balanceCents: 10000,
        closingBalanceCents: 3515,
        date: "2026-07-01",
        source: "sample.xlsx",
        sourceSheet: "Juillet 2026",
        sourcePeriodKey: "2026-07",
        sourcePeriodLabel: "Juillet 2026",
        sourcePeriodIndex: 1,
        sourceRowNumber: 2,
      },
    ];

    const [balance] = buildAccountBalances(transactions, balanceChecks);

    expect(balance).toMatchObject({
      accountId: "Checking account",
      balanceCents: 3515,
      openingBalanceCents: 10000,
      expenseCents: 1500,
    });
  });
});
