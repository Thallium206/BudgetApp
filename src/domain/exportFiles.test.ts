import { describe, expect, it } from "vitest";
import { createUserDataBundle } from "../modules/userData/userDataStore";
import type { BudgetTransaction, CategoryDefinition } from "./budgetModel";
import {
  createPrivateDataCsv,
  createPrivateDataExportModel,
  createPrivateDataWorkbookXlsx,
} from "./exportFiles";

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
    originalBankLabel: "PAIEMENT CARTE 01/07 EXAMPLE CLINIC BRUXELLES",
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

const bundle = createUserDataBundle({
  accountBalanceChecks: [],
  categories,
  classificationMemory: [],
  initialAccountBalances: { "Checking account": 250_000 },
  tags: ["Medical", "Unused setting"],
  trackedAccounts: ["Checking account"],
  transactions,
});

describe("budget export files", () => {
  it("exports the complete private backup model as sectioned CSV", () => {
    const csv = createPrivateDataCsv(bundle);

    expect(csv).toContain("[Accounts]");
    expect(csv).toContain("Checking account;yes;2500;250000;1;-65;2435");
    expect(csv).toContain("Unused setting;0;0");
    expect(csv).toContain("[Transactions]");
    expect(csv).toContain("Date;Annee;Mois;Compte");
    expect(csv).toContain('"Cabinet; Example Clinic"');
    expect(csv).toContain("PAIEMENT CARTE 01/07 EXAMPLE CLINIC BRUXELLES");
    expect(csv).toContain("Santé;Médecin;Medical, Santé");
    expect(csv).toContain("2026-07-01;2026;2026-07;Checking account");
    expect(csv).toContain(
      "$.initialAccountBalances.Checking account;number;250000",
    );
  });

  it("builds every format from the same private-data worksheets", () => {
    const model = createPrivateDataExportModel(bundle);

    expect(model.worksheets.map((worksheet) => worksheet.name)).toEqual([
      "Metadata",
      "Accounts",
      "Transactions",
      "Categories",
      "Tags",
      "Classification memory",
      "Balance checks",
      "Private data",
    ]);
  });

  it("creates a real xlsx zip containing all private-data sheets", () => {
    const workbook = createPrivateDataWorkbookXlsx(bundle);
    const decodedWorkbook = new TextDecoder().decode(workbook);

    expect(workbook[0]).toBe(0x50);
    expect(workbook[1]).toBe(0x4b);
    expect(decodedWorkbook).toContain("Transactions");
    expect(decodedWorkbook).toContain("Categories");
    expect(decodedWorkbook).toContain("Tags");
    expect(decodedWorkbook).toContain("Accounts");
    expect(decodedWorkbook).toContain("Private data");
  });
});
