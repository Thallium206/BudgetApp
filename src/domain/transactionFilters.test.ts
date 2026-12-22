import { describe, expect, it } from "vitest";
import type { BudgetTransaction, CategoryDefinition } from "./budgetModel";
import {
  defaultTransactionFilters,
  enrichTransactions,
  filterAndSortTransactions,
  getAvailableMonths,
  toggleSort,
  type TransactionFilters,
} from "./transactionFilters";

const categories: CategoryDefinition[] = [
  {
    id: "course",
    name: "Course",
    color: "#3f7d3a",
    archived: false,
    subcategories: [
      { id: "alimentation", name: "Alimentation", archived: false },
    ],
  },
  {
    id: "loyer",
    name: "Loyer",
    color: "#3158a6",
    archived: false,
    subcategories: [],
  },
];

const transactions: BudgetTransaction[] = [
  {
    id: "tx-may-course",
    accountId: "Checking account",
    amountCents: -3200,
    date: "2026-05-12",
    description: "Delhaize",
    categoryId: "course",
    subcategoryId: "alimentation",
    tags: ["Maison"],
  },
  {
    id: "tx-june-loyer",
    accountId: "Savings account",
    amountCents: -82000,
    date: "2026-06-01",
    description: "Loyer",
    categoryId: "loyer",
    sourcePeriodKey: "2026-05",
    sourcePeriodLabel: "Mai 2026",
    tags: [],
  },
  {
    id: "tx-income",
    accountId: "Checking account",
    amountCents: 270000,
    date: "2026-06-02",
    description: "Salaire",
    categoryId: "salaire",
    tags: [],
  },
];

describe("transaction filters", () => {
  it("filters expenses by month, account, category and search text", () => {
    const enriched = enrichTransactions(transactions, categories);
    const filters: TransactionFilters = {
      ...defaultTransactionFilters,
      month: "2026-05",
      accountId: "Checking account",
      categoryId: "course",
      search: "delhaize",
    };

    const result = filterAndSortTransactions(enriched, filters, {
      key: "date",
      direction: "desc",
    });

    expect(result.map((transaction) => transaction.id)).toEqual([
      "tx-may-course",
    ]);
  });

  it("includes income by default and can show expenses only", () => {
    const enriched = enrichTransactions(transactions, categories);

    expect(
      filterAndSortTransactions(enriched, defaultTransactionFilters, {
        key: "date",
        direction: "desc",
      }).map((transaction) => transaction.id),
    ).toContain("tx-income");

    expect(
      filterAndSortTransactions(
        enriched,
        { ...defaultTransactionFilters, onlyExpenses: true },
        { key: "date", direction: "desc" },
      ).map((transaction) => transaction.id),
    ).not.toContain("tx-income");
  });

  it("finds amounts with a comma, a dot, no grouping, or digit-grouping spaces", () => {
    const enriched = enrichTransactions(transactions, categories);
    const search = (value: string) =>
      filterAndSortTransactions(
        enriched,
        { ...defaultTransactionFilters, search: value },
        { key: "date", direction: "desc" },
      ).map((transaction) => transaction.id);

    expect(search("820,00")).toEqual(["tx-june-loyer"]);
    expect(search("820.00")).toEqual(["tx-june-loyer"]);
    expect(search("-820")).toEqual(["tx-june-loyer"]);
    expect(search("2700")).toEqual(["tx-income"]);
    expect(search("2 700,00")).toEqual(["tx-income"]);
    expect(search("2.700,00")).toEqual([]);
  });

  it("sorts by signed amount and exposes months newest first", () => {
    const enriched = enrichTransactions(transactions, categories);
    const sortedDescending = filterAndSortTransactions(
      enriched,
      defaultTransactionFilters,
      { key: "amount", direction: "desc" },
    );
    const sortedAscending = filterAndSortTransactions(
      enriched,
      defaultTransactionFilters,
      { key: "amount", direction: "asc" },
    );

    expect(sortedDescending[0]?.id).toBe("tx-income");
    expect(sortedAscending[0]?.id).toBe("tx-june-loyer");
    expect(getAvailableMonths(transactions)).toEqual(["2026-06", "2026-05"]);
  });

  it("uses the transaction date month instead of the Excel sheet period", () => {
    const enriched = enrichTransactions(transactions, categories);
    const loyer = enriched.find(
      (transaction) => transaction.id === "tx-june-loyer",
    );

    expect(loyer).toMatchObject({
      monthKey: "2026-06",
      monthLabel: "juin 2026",
    });
  });

  it("toggles sort direction when clicking the same column", () => {
    expect(toggleSort({ key: "date", direction: "desc" }, "date")).toEqual({
      key: "date",
      direction: "asc",
    });
    expect(toggleSort({ key: "date", direction: "desc" }, "category")).toEqual({
      key: "category",
      direction: "desc",
    });
  });
});
