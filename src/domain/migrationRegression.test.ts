import { describe, expect, it } from "vitest";
import { createUserDataBundle } from "../modules/userData/bundle";
import {
  createPrivateDataCsv,
  createPrivateDataWorkbookXlsx,
} from "./exportFiles";
import { analyzeCsvImport } from "./transactionCsvImport";
import { analyzeXlsxImport } from "./transactionImport";
import {
  buildImportReviewRows,
  buildConfirmedImportTransaction,
} from "../features/imports/importReviewModel";
import { ensureImportClassification } from "./importClassification";
import {
  buildOverviewOptionScope,
  filterOverviewTransactions,
  normalizeOverviewFilters,
  normalizeVisibleSelectionValues,
  NO_TAG_VALUE,
  NO_SUBCATEGORY_VALUE,
} from "../features/overview/overviewFilters";
import type { CategoryDefinition, BudgetTransaction } from "./budgetModel";

const categories: CategoryDefinition[] = [
  {
    id: "food",
    name: "Alimentation",
    color: "#123456",
    archived: false,
    customFields: [],
    subcategories: [{ id: "groceries", name: "Courses", archived: false }],
  },
];
const transactions: BudgetTransaction[] = [
  {
    id: "t1",
    accountId: "Compte test",
    date: "2026-09-01",
    amountCents: -1234,
    description: "Achat test",
    categoryId: "food",
    subcategoryId: "groceries",
    tags: ["Maison"],
  },
  {
    id: "t2",
    accountId: "Compte test",
    date: "2026-09-02",
    amountCents: -250,
    description: "Autre achat",
    categoryId: "food",
    tags: [],
  },
  {
    id: "t3",
    accountId: "Compte test",
    date: "2026-09-03",
    amountCents: 500,
    description: "Remboursement",
    categoryId: "food",
    tags: ["maison", "Vacances"],
  },
];
const filters = {
  yearKeys: [],
  monthKeys: [],
  accountIds: [],
  categoryIds: [],
  subcategoryKeys: [],
  tags: [],
};
describe("preserve the standalone version fixes", () => {
  it("keeps case-insensitive tags, missing classifications and stale selections", () => {
    const scope = buildOverviewOptionScope(transactions, categories, filters);
    expect(scope.tags).toEqual(["Maison", "Vacances", NO_TAG_VALUE]);
    expect(scope.stats.tags.get("Maison")?.transactionCount).toBe(2);
    expect(
      filterOverviewTransactions(transactions, {
        ...filters,
        tags: ["MAISON"],
      }),
    ).toHaveLength(2);
    expect(
      filterOverviewTransactions(transactions, {
        ...filters,
        tags: [NO_TAG_VALUE],
      }),
    ).toHaveLength(1);
    expect(
      filterOverviewTransactions(transactions, {
        ...filters,
        subcategoryKeys: [NO_SUBCATEGORY_VALUE],
      }),
    ).toHaveLength(2);
    expect(
      filterOverviewTransactions(transactions, {
        ...filters,
        tags: normalizeVisibleSelectionValues(
          ["Maison", "Vacances"],
          scope.allValues.tags,
        ),
      }),
    ).toHaveLength(2);
    expect(
      filterOverviewTransactions(
        transactions,
        normalizeOverviewFilters(
          { ...filters, tags: ["Removed"] },
          scope.allValues,
        ),
      ),
    ).toHaveLength(0);
  });
  it("round-trips CSV and XLSX classifications through review and confirmation", async () => {
    const bundle = createUserDataBundle({
      categories,
      transactions,
      tags: [],
      trackedAccounts: ["Compte test"],
      classificationMemory: [],
      accountBalanceChecks: [],
      initialAccountBalances: {},
    });
    const csv = new TextEncoder().encode(createPrivateDataCsv(bundle));
    const xlsx = createPrivateDataWorkbookXlsx(bundle);
    const imports = [
      await analyzeCsvImport(csv, "roundtrip.csv"),
      await analyzeXlsxImport(
        xlsx.buffer.slice(
          xlsx.byteOffset,
          xlsx.byteOffset + xlsx.byteLength,
        ) as ArrayBuffer,
        "roundtrip.xlsx",
      ),
    ];
    for (const analysis of imports) {
      expect(analysis.transactions).toHaveLength(3);
      expect(analysis.transactions[0].amountCents).toBe(-1234);
      expect(analysis.transactions[0].importedTags).toEqual(["Maison"]);
      expect(analysis.transactions[0].importedSubcategory).toBe("Courses");
      let importedCategories: CategoryDefinition[] = [];
      const saved = buildImportReviewRows(
        analysis.transactions,
        [],
        [],
        [],
      ).map((row) => {
        importedCategories = ensureImportClassification(
          importedCategories,
          row.classification,
        );
        return buildConfirmedImportTransaction(
          row,
          analysis,
          [],
          importedCategories,
        );
      });
      expect(saved.map((t) => t?.tags)).toEqual(
        transactions.map((t) => t.tags),
      );
      expect(importedCategories).toHaveLength(1);
      expect(saved[0]?.subcategoryId).toBe(
        importedCategories[0].subcategories[0].id,
      );
    }
  });
});
