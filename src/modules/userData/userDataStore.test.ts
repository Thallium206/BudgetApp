import { describe, expect, it } from "vitest";
import { demoCategories, demoTransactions } from "../demo/demoData";
import { createUserDataBundle, parseUserDataBundle } from "./userDataStore";

describe("user data bundles", () => {
  it("round-trips all private data", () => {
    const bundle = createUserDataBundle({
      categories: demoCategories,
      classificationMemory: [],
      tags: ["Travel"],
      trackedAccounts: ["Demo account"],
      transactions: demoTransactions,
    });

    expect(parseUserDataBundle(JSON.stringify(bundle))).toMatchObject({
      categories: demoCategories,
      tags: ["Travel"],
      trackedAccounts: ["Demo account"],
      transactions: demoTransactions,
      version: 1,
    });
  });

  it("rejects incomplete files", () => {
    expect(() => parseUserDataBundle('{"version":1}')).toThrow("Invalid BudgetApp data file.");
  });
});
