import { describe, expect, it } from "vitest";
import { demoCategories, demoTransactions } from "../demo/demoData";
import { createUserDataBundle, parseUserDataBundle } from "./userDataStore";

describe("user data bundles", () => {
  it("round-trips all private data", () => {
    const bundle = createUserDataBundle({
      accountBalanceChecks: [],
      categories: demoCategories,
      classificationMemory: [],
      initialAccountBalances: { "Demo account": 12_345 },
      tags: ["Travel"],
      trackedAccounts: ["Demo account"],
      transactions: demoTransactions,
    });

    expect(parseUserDataBundle(JSON.stringify(bundle))).toMatchObject({
      accountBalanceChecks: [],
      categories: demoCategories,
      initialAccountBalances: { "Demo account": 12_345 },
      tags: ["Travel"],
      trackedAccounts: ["Demo account"],
      transactions: demoTransactions,
      version: 1,
    });
  });

  it("rejects incomplete files", () => {
    expect(() => parseUserDataBundle('{"version":1}')).toThrow("Invalid BudgetApp data file.");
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

    expect(parseUserDataBundle(JSON.stringify(legacyBundle)).initialAccountBalances).toEqual({
      "Demo account": 250_000,
    });
  });
});
