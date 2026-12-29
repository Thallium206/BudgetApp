import { describe, expect, it } from "vitest";
import type { CategoryDefinition } from "../../domain/budgetModel";
import { enrichTransactions } from "../../domain/transactionFilters";
import {
  createDefaultOverviewFilters,
  filterOverviewTransactions,
  filterAndSortOverviewLedgerTransactions,
} from "./overviewFilters";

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

it("désélectionne les transferts par défaut et permet de les réinclure via les catégories", () => {
  const catalogue = [
    ...categories,
    { ...categories[0], id: "transfert", name: "Transfert" },
  ];
  const filters = createDefaultOverviewFilters(
    new Date(2026, 11, 1),
    catalogue,
  );
  const transaction = {
    id: "transfer",
    accountId: "Courant",
    amountCents: -100,
    categoryId: "transfert",
    date: "2026-12-01",
    description: "Épargne",
    tags: [],
  };
  expect(filters.categoryIds).toEqual(["course"]);
  expect(filterOverviewTransactions([transaction], filters)).toEqual([]);
  expect(
    filterOverviewTransactions([transaction], { ...filters, categoryIds: [] }),
  ).toEqual([transaction]);
});
