import { describe, expect, it } from "vitest";
import type {
  BudgetTransaction,
  CategoryDefinition,
} from "../../domain/budgetModel";
import type { ParsedImportTransaction } from "../../domain/transactionImport";
import { matchesImportSearch } from "./importComparison";
import {
  buildImportReviewRows,
  findNextImportReviewRowId,
  hasPossibleDuplicate,
  refreshImportComparisons,
  sortImportReviewRows,
} from "./importReviewModel";
import type { ImportReviewState } from "./importReviewTypes";

const categories: CategoryDefinition[] = [
  {
    id: "food",
    name: "Courses",
    color: "#123456",
    archived: false,
    subcategories: [],
  },
  {
    id: "other",
    name: "Autre",
    color: "#123456",
    archived: false,
    subcategories: [],
  },
  {
    id: "unclassified",
    name: "À classer",
    color: "#123456",
    archived: false,
    subcategories: [],
  },
];
const existing: BudgetTransaction = {
  id: "saved",
  accountId: "Courant",
  amountCents: -1234,
  date: "2026-12-31",
  description: "Marché central",
  beneficiary: "Marché central",
  categoryId: "food",
  tags: ["Maison"],
};
const imported: ParsedImportTransaction = {
  ...existing,
  id: "import",
  date: "2027-01-02",
  source: "test.csv",
  sourcePeriodIndex: 0,
  sourcePeriodKey: "2027-01",
  sourcePeriodLabel: "Janvier",
  sourceRowNumber: 1,
  sourceSheet: "CSV",
};
const makeRows = (saved = [existing]) =>
  buildImportReviewRows([imported], [], saved, categories);
function state(saved = [existing]): ImportReviewState {
  return {
    analysis: {
      transactions: [imported],
      accountBalanceChecks: [],
      categoryLabels: [],
      initialBalanceProposals: [],
      skippedSheets: [],
      source: "test.csv",
    },
    rows: makeRows(saved),
    memoryEntries: [],
    documents: [],
    pendingCsvImports: [],
    validatedAccountIds: ["Courant"],
  };
}

describe("notes utilisateur — import", () => {
  it.each([
    "31/12/2026",
    "31-12-2026",
    "31.12.2026",
    "2026-12-31",
    "31/12",
    "12/2026",
    "31/12 marché",
    "12,34",
  ])("recherche la date ou le montant : %s", (query) => {
    expect(matchesImportSearch(existing, query, categories)).toBe(true);
    expect(matchesImportSearch(existing, "30/12/2026", categories)).toBe(false);
  });
  it("signale un doublon décalé de deux jours, même au changement d’année, sans le fusionner", () => {
    const row = makeRows()[0];
    expect(row.candidateMatches[0].confidence).toBeGreaterThanOrEqual(0.96);
    expect(hasPossibleDuplicate(row)).toBe(true);
    expect(row.importReviewKind).toBe("new_transaction");
    expect(row.rowStatus).toBe("pending_user_confirmation");
    expect(row.classification.category).toBe("Courses");
    expect(row.classification.tags).toEqual(["Maison"]);
  });
  it("ne confond pas une échéance annuelle ou un autre compte avec un doublon proche", () => {
    expect(
      hasPossibleDuplicate(makeRows([{ ...existing, date: "2026-01-02" }])[0]),
    ).toBe(false);
    expect(
      hasPossibleDuplicate(
        makeRows([{ ...existing, accountId: "Épargne" }])[0],
      ),
    ).toBe(false);
  });
  it("inclut les opérations non classées parmi les comparaisons", () => {
    const row = makeRows([{ ...existing, categoryId: "unclassified" }])[0];
    expect(row.candidateMatches[0].existingTransactionId).toBe(existing.id);
    expect(row.suggestion).toBeUndefined();
  });
  it("ne préremplit pas les champs sur la seule base d’un montant proche", () => {
    const row = makeRows([
      {
        ...existing,
        date: "2025-03-19",
        beneficiary: "Autre commerce",
        description: "Autre commerce",
        amountCents: -1300,
      },
    ])[0];
    expect(row.classification.category).toBe("");
    expect(row.suggestion).toBeUndefined();
  });
  it("actualise les suggestions après édition sans perdre la saisie manuelle ni les confirmations", () => {
    const initial = state();
    initial.rows[0].description = "Mon libellé";
    initial.rows[0].classification.tags = ["Manuel"];
    const changed = {
      ...existing,
      categoryId: "other",
      tags: ["Nouveau"],
      beneficiary: "Marché corrigé",
    };
    const refreshed = refreshImportComparisons(
      initial,
      [existing],
      [changed],
      categories,
      categories,
    );
    expect(refreshed.rows[0].classification.category).toBe("Autre");
    expect(refreshed.rows[0].classification.tags).toEqual(["Manuel"]);
    expect(refreshed.rows[0].description).toBe("Mon libellé");
    expect(refreshed.rows[0].suggestion?.classification.category).toBe("Autre");
    initial.rows[0].rowStatus = "confirmed_by_user";
    expect(
      refreshImportComparisons(
        initial,
        [existing],
        [changed],
        categories,
        categories,
      ).rows[0],
    ).toBe(initial.rows[0]);
  });
  it("rafraîchit une correspondance choisie et rend une opération supprimée à nouveau vérifiable", () => {
    const initial = state();
    initial.rows[0] = {
      ...initial.rows[0],
      existingTransactionId: existing.id,
      importReviewKind: "existing_unchanged",
      rowStatus: "no_change",
    };
    const changed = {
      ...existing,
      description: "Marché corrigé",
      categoryId: "other",
    };
    const refreshed = refreshImportComparisons(
      initial,
      [existing],
      [changed],
      categories,
      categories,
    );
    expect(refreshed.rows[0].originalDescription).toBe("Marché corrigé");
    expect(refreshed.rows[0].classification.category).toBe("Autre");
    const deleted = refreshImportComparisons(
      initial,
      [existing],
      [],
      categories,
      categories,
    ).rows[0];
    expect(deleted.existingTransactionId).toBeUndefined();
    expect(deleted.rowStatus).toBe("pending_user_confirmation");
    expect(deleted.candidateMatches).toEqual([]);
  });
  it("garde l’ordre récent → ancien et remonte après chaque confirmation en sautant les lignes traitées", () => {
    const base = makeRows()[0];
    const rows = [
      { ...base, id: "old", date: "2026-01-01" },
      { ...base, id: "new", date: "2026-01-03" },
      {
        ...base,
        id: "middle",
        date: "2026-01-02",
        rowStatus: "confirmed_by_user" as const,
      },
    ];
    expect(sortImportReviewRows(rows).map((row) => row.id)).toEqual([
      "new",
      "middle",
      "old",
    ]);
    expect(findNextImportReviewRowId(rows, "old")).toBe("new");
    expect(rows[0].id).toBe("old");
  });
});
