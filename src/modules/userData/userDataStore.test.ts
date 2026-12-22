import { afterEach, describe, expect, it } from "vitest";
import {
  cloneCategories,
  type BudgetTransaction,
} from "../../domain/budgetModel";
import { demoCategories, demoTransactions } from "../demo/demoData";
import {
  createUserDataBundle,
  loadAccountNumbers,
  loadBudgetTransactions,
  loadCategoryCatalog,
  loadInitialAccountBalances,
  loadTrackedAccounts,
  parseUserDataBundle,
  saveUserDataBundle,
} from "./legacyStorage";

describe("user data bundles", () => {
  it("round-trips all private data", () => {
    const bundle = createUserDataBundle({
      accountBalanceChecks: [],
      accountNumbers: { "Demo account": "BE12 3456 7890 1234" },
      categories: demoCategories,
      classificationMemory: [],
      initialAccountBalances: { "Demo account": 12_345 },
      tags: ["Travel"],
      trackedAccounts: ["Demo account"],
      transactions: demoTransactions,
    });

    expect(parseUserDataBundle(JSON.stringify(bundle))).toMatchObject({
      accountBalanceChecks: [],
      accountNumbers: { "Demo account": "BE12 3456 7890 1234" },
      categories: demoCategories,
      initialAccountBalances: { "Demo account": 12_345 },
      tags: ["Travel"],
      trackedAccounts: ["Demo account"],
      transactions: demoTransactions,
      version: 1,
    });
  });

  it("rejects incomplete files", () => {
    expect(() => parseUserDataBundle('{"version":1}')).toThrow(
      "Invalid BudgetApp data file.",
    );
  });

  it("accepts older backups without account numbers", () => {
    const bundle = createUserDataBundle({
      accountBalanceChecks: [],
      categories: demoCategories,
      classificationMemory: [],
      initialAccountBalances: {},
      tags: [],
      trackedAccounts: ["Demo account"],
      transactions: demoTransactions,
    });
    const legacyBundle = { ...bundle } as Partial<typeof bundle>;
    delete legacyBundle.accountNumbers;

    expect(
      parseUserDataBundle(JSON.stringify(legacyBundle)).accountNumbers,
    ).toEqual({});
  });

  it("preserves optional banking details on transactions", () => {
    const transaction = {
      ...demoTransactions[0],
      beneficiary: "Employeur Exemple",
      originalBankLabel: "VIREMENT SEPA EMPLOYEUR EXEMPLE REF 2026-07",
    };
    const bundle = createUserDataBundle({
      accountBalanceChecks: [],
      accountNumbers: { "Demo account": "BE12 3456 7890 1234" },
      categories: demoCategories,
      classificationMemory: [],
      initialAccountBalances: {},
      tags: [],
      trackedAccounts: ["Demo account"],
      transactions: [transaction],
    });

    expect(
      parseUserDataBundle(JSON.stringify(bundle)).transactions[0],
    ).toMatchObject({
      beneficiary: "Employeur Exemple",
      originalBankLabel: "VIREMENT SEPA EMPLOYEUR EXEMPLE REF 2026-07",
    });
  });

  it("removes report-only fields before persisting transactions", () => {
    const enrichedTransaction: BudgetTransaction & {
      categoryName: string;
      monthKey: string;
    } = {
      ...demoTransactions[0],
      categoryName: "Salary",
      monthKey: "2026-07",
    };
    const bundle = createUserDataBundle({
      accountBalanceChecks: [],
      categories: demoCategories,
      classificationMemory: [],
      initialAccountBalances: {},
      tags: [],
      trackedAccounts: ["Demo account"],
      transactions: [enrichedTransaction],
    });

    expect(bundle.transactions[0]).not.toHaveProperty("categoryName");
    expect(bundle.transactions[0]).not.toHaveProperty("monthKey");
  });

  it("derives initial values from the earliest Début checks in older backups", () => {
    const bundle = createUserDataBundle({
      accountBalanceChecks: [
        {
          accountId: "Demo account",
          balanceCents: 250_000,
          date: "2025-01-01",
          id: "opening",
          source: "test",
          sourcePeriodIndex: 0,
          sourcePeriodKey: "2025-01",
          sourcePeriodLabel: "January 2025",
          sourceRowNumber: 2,
          sourceSheet: "January 2025",
        },
      ],
      categories: demoCategories,
      classificationMemory: [],
      initialAccountBalances: {},
      tags: [],
      trackedAccounts: ["Demo account"],
      transactions: demoTransactions,
    });
    const legacyBundle = { ...bundle } as Partial<typeof bundle>;
    delete legacyBundle.initialAccountBalances;

    expect(
      parseUserDataBundle(JSON.stringify(legacyBundle)).initialAccountBalances,
    ).toEqual({
      "Demo account": 250_000,
    });
  });
});

describe("browser storage", () => {
  afterEach(() => {
    window.localStorage.clear();
  });

  it("persists and restores the complete private dataset", () => {
    const bundle = createUserDataBundle({
      accountBalanceChecks: [],
      accountNumbers: { "Demo account": "BE12 3456 7890 1234" },
      categories: demoCategories,
      classificationMemory: [],
      initialAccountBalances: { "Demo account": 12_345 },
      tags: ["Travel"],
      trackedAccounts: ["Demo account"],
      transactions: demoTransactions,
    });

    saveUserDataBundle(bundle);

    expect(loadBudgetTransactions([])).toEqual(demoTransactions);
    expect(loadAccountNumbers()).toEqual({
      "Demo account": "BE12 3456 7890 1234",
    });
    expect(loadCategoryCatalog([])).toEqual(cloneCategories(demoCategories));
    expect(loadInitialAccountBalances()).toEqual({ "Demo account": 12_345 });
    expect(loadTrackedAccounts([])).toEqual(["Demo account"]);
  });
});
