import { describe, expect, it } from "vitest";
import type { BudgetTransaction, CategoryDefinition } from "./budgetModel";
import { createBudgetTransactionsCsv, createBudgetWorkbookXlsx } from "./exportFiles";

const categories: CategoryDefinition[] = [
  {
    id: "sante",
    name: "Santé",
    color: "#3f7d3a",
    archived: false,
    subcategories: [{ id: "medecin", name: "Médecin", archived: false }],
  },
];

const transactions: BudgetTransaction[] = [
  {
    id: "tx-1",
    accountId: "Checking account",
    amountCents: -6500,
    date: "2026-07-01",
    description: "Cabinet; Example Clinic",
    beneficiary: "Example Clinic",
    categoryId: "sante",
    subcategoryId: "medecin",
    tags: ["Medical", "Santé"],
    customFields: {
      note: "Controle",
    },
    source: "sample.xlsx",
    sourceSheet: "Juillet 2026",
    sourceRowNumber: 12,
  },
];

describe("budget export files", () => {
  it("exports transactions as semicolon CSV with category, tags and date columns", () => {
    const csv = createBudgetTransactionsCsv(transactions, categories);

    expect(csv).toContain("Date;Annee;Mois;Compte");
    expect(csv).toContain('"Cabinet; Example Clinic"');
    expect(csv).toContain("Santé;Médecin;Medical, Santé");
    expect(csv).toContain("2026-07-01;2026;2026-07;Checking account");
  });

  it("creates a real xlsx zip containing transaction, category and tag sheets", () => {
    const workbook = createBudgetWorkbookXlsx(transactions, categories);
    const decodedWorkbook = new TextDecoder().decode(workbook);

    expect(workbook[0]).toBe(0x50);
    expect(workbook[1]).toBe(0x4b);
    expect(decodedWorkbook).toContain("Transactions");
    expect(decodedWorkbook).toContain("Categories");
    expect(decodedWorkbook).toContain("Tags");
  });
});
