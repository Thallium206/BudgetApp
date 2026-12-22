import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import type { BudgetTransaction } from "./budgetModel";
import {
  analyzeXlsxImport,
  findDuplicateMatches,
  materializeSpreadsheetImport,
  reassignImportedAccountId,
  resolveImportedAccountIds,
} from "./transactionImport";

describe("analyzeXlsxImport", () => {
  it("extracts transactions, opening balances and derived initial balances", async () => {
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.aoa_to_sheet([
        ["Description", "Compte", "Catégorie", "Montant", "Date"],
        ["Argent de départ", "Keytrade", "Début", 10, new Date(2025, 0, 1)],
        ["Salaire", "Keytrade", "Salaire", 100, new Date(2025, 0, 2)],
        [
          "Premier versement",
          "Hello Bank",
          "Transfert",
          20,
          new Date(2025, 0, 4),
        ],
        ["Courses", "ING", "Course", -25.1, new Date(2025, 0, 5)],
      ]),
      "Janvier 2025",
    );
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.aoa_to_sheet([
        ["Description", "Compte", "Catégorie", "Montant", "Date"],
        ["Argent début", "Keytrade", "Début", 110, new Date(2025, 1, 1)],
        ["Argent début", "Hello Bank", "Début", 20, new Date(2025, 1, 1)],
        ["Restaurant", "Keytrade", "Restaurant", -50, new Date(2025, 1, 2)],
      ]),
      "Février 2025",
    );
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.aoa_to_sheet([
        ["Description", "Catégorie", "Montant", "Date"],
        ["Voyage", "Vacances", -50, new Date(2025, 1, 3)],
      ]),
      "Vacances",
    );
    const bytes = XLSX.write(workbook, { bookType: "xlsx", type: "array" });

    const analysis = await analyzeXlsxImport(bytes, "Budget.xlsx");

    expect(analysis.transactions).toHaveLength(4);
    expect(analysis.transactions[0]).toMatchObject({
      accountId: "Keytrade",
      amountCents: 10000,
      date: "2025-01-02",
      description: "Salaire",
      sourcePeriodKey: "2025-01",
      sourceRowNumber: 3,
    });
    expect(analysis.accountBalanceChecks).toHaveLength(3);
    expect(analysis.accountBalanceChecks[0]).toMatchObject({
      accountId: "Keytrade",
      balanceCents: 1000,
      closingBalanceCents: 11000,
    });
    expect(analysis.initialBalanceProposals).toEqual([
      expect.objectContaining({
        accountId: "Hello Bank",
        amountCents: 0,
        confidence: "derived",
      }),
      expect.objectContaining({
        accountId: "ING",
        amountCents: 0,
        confidence: "fallback",
      }),
      expect.objectContaining({
        accountId: "Keytrade",
        amountCents: 1000,
        confidence: "explicit",
      }),
    ]);
    expect(analysis.categoryLabels).toEqual([
      "Course",
      "Restaurant",
      "Salaire",
      "Transfert",
    ]);
    expect(analysis.skippedSheets).toContainEqual({
      name: "Vacances",
      reason: "account_column_missing",
    });
  });
});

describe("findDuplicateMatches", () => {
  it("distinguishes exact duplicates from same-date-and-amount matches", async () => {
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.aoa_to_sheet([
        ["Description", "Compte", "Montant", "Date"],
        ["Abonnement téléphone", "Keytrade", -5, new Date(2025, 0, 2)],
        ["Libellé bancaire différent", "ING", -10, new Date(2025, 0, 3)],
      ]),
      "Janvier 2025",
    );
    const imported = (
      await analyzeXlsxImport(
        XLSX.write(workbook, { bookType: "xlsx", type: "array" }),
        "test.xlsx",
      )
    ).transactions;
    const existing: BudgetTransaction[] = [
      makeTransaction(
        "phone",
        "Keytrade",
        "2025-01-02",
        -500,
        "Abonnement téléphone",
      ),
      makeTransaction("bank", "ING", "2025-01-03", -1000, "Paiement carte"),
    ];

    const matches = findDuplicateMatches(imported, existing);

    expect(matches.get(imported[0].id)).toEqual({
      existingTransactionId: "phone",
      kind: "exact",
    });
    expect(matches.get(imported[1].id)).toEqual({
      existingTransactionId: "bank",
      kind: "same_date_and_amount",
    });
  });

  it("does not match two imported rows to the same existing transaction", async () => {
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.aoa_to_sheet([
        ["Description", "Compte", "Montant", "Date"],
        ["Premier paiement", "Keytrade", -5, new Date(2026, 6, 14)],
        ["Second paiement", "Keytrade", -5, new Date(2026, 6, 14)],
      ]),
      "Juillet 2026",
    );
    const imported = (
      await analyzeXlsxImport(
        XLSX.write(workbook, { bookType: "xlsx", type: "array" }),
        "test.xlsx",
      )
    ).transactions;
    const existing = [
      makeTransaction(
        "only-one",
        "Keytrade",
        "2026-07-14",
        -500,
        "Paiement existant",
      ),
    ];

    const matches = findDuplicateMatches(imported, existing);

    expect(matches).toHaveLength(1);
    expect([...matches.values()][0].existingTransactionId).toBe("only-one");
  });
});

describe("resolveImportedAccountIds", () => {
  it("replaces a formatted account number with its associated account name", async () => {
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.aoa_to_sheet([
        ["Description", "Compte", "Montant", "Date"],
        ["Paiement", "BE12 3456-7890 1234", -25, new Date(2026, 6, 14)],
      ]),
      "Juillet 2026",
    );
    const analysis = await analyzeXlsxImport(
      XLSX.write(workbook, { bookType: "xlsx", type: "array" }),
      "test.xlsx",
    );

    const resolved = resolveImportedAccountIds(analysis, {
      Keytrade: "BE12345678901234",
    });

    expect(resolved.transactions[0].accountId).toBe("Keytrade");
    expect(resolved.initialBalanceProposals[0].accountId).toBe("Keytrade");
  });

  it("lets the user replace an incorrectly detected account", async () => {
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.aoa_to_sheet([
        ["Description", "Compte", "Montant", "Date"],
        ["Paiement", "Mauvais compte", -25, new Date(2026, 6, 14)],
      ]),
      "Juillet 2026",
    );
    const analysis = await analyzeXlsxImport(
      XLSX.write(workbook, { bookType: "xlsx", type: "array" }),
      "test.xlsx",
    );

    const reassigned = reassignImportedAccountId(
      analysis,
      "Mauvais compte",
      "Compte courant",
    );

    expect(reassigned.transactions[0].accountId).toBe("Compte courant");
    expect(reassigned.initialBalanceProposals[0].accountId).toBe(
      "Compte courant",
    );
  });
});

describe("materializeSpreadsheetImport", () => {
  it("reuses personalized details from an identical existing transaction", async () => {
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.aoa_to_sheet([
        ["Description", "Compte", "Catégorie", "Montant", "Date"],
        ["Kiné", "Keytrade", "Calcaneum", -25, new Date(2025, 0, 2)],
      ]),
      "Janvier 2025",
    );
    const analysis = await analyzeXlsxImport(
      XLSX.write(workbook, { bookType: "xlsx", type: "array" }),
      "test.xlsx",
    );
    const existing = makeTransaction(
      "existing",
      "Keytrade",
      "2025-01-02",
      -2500,
      "Kiné",
    );
    existing.categoryId = "sante";
    existing.subcategoryId = "kine";
    existing.beneficiary = "Cabinet médical";
    existing.tags = ["Remboursable"];

    const result = materializeSpreadsheetImport(
      analysis,
      [
        {
          id: "sante",
          name: "Santé",
          color: "#123456",
          archived: false,
          subcategories: [],
        },
      ],
      [existing],
    );

    expect(result.categories).toHaveLength(1);
    expect(result.transactions[0]).toMatchObject({
      beneficiary: "Cabinet médical",
      categoryId: "sante",
      id: "existing",
      subcategoryId: "kine",
      tags: ["Remboursable"],
    });
  });
});

function makeTransaction(
  id: string,
  accountId: string,
  date: string,
  amountCents: number,
  description: string,
): BudgetTransaction {
  return {
    accountId,
    amountCents,
    categoryId: "test",
    date,
    description,
    id,
    tags: [],
  };
}
