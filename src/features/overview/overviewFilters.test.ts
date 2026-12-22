import { describe, expect, it } from "vitest";
import type { CategoryDefinition } from "../../domain/budgetModel";
import { enrichTransactions } from "../../domain/transactionFilters";
import { filterAndSortOverviewLedgerTransactions } from "./overviewFilters";

const categories: CategoryDefinition[] = [
  {
    archived: false,
    color: "#4f8fc9",
    id: "course",
    name: "Course",
    subcategories: [],
  },
];

describe("overview ledger search", () => {
  it("finds a negative amount written with a comma and without its sign", () => {
    const transactions = enrichTransactions(
      [
        {
          accountId: "Compte",
          amountCents: -9_540,
          categoryId: "course",
          date: "2026-08-03",
          description: "Transaction recherchée",
          id: "target",
          tags: [],
        },
        {
          accountId: "Compte",
          amountCents: -9_585,
          categoryId: "course",
          date: "2026-08-02",
          description: "Autre transaction",
          id: "other",
          tags: [],
        },
      ],
      categories,
    );

    const result = filterAndSortOverviewLedgerTransactions(
      transactions,
      "95,40",
      { direction: "desc", key: "date" },
    );

    expect(result.map((transaction) => transaction.id)).toEqual(["target"]);
  });
});
