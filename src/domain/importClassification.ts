import { createCategoryId, type CategoryDefinition } from "./budgetModel";
import { normalizeLabel } from "./textNormalization";
import type { ParsedImportTransaction } from "./transactionImport";
import type { TransactionClassification } from "./transactionSimilarity";

export const parseImportedTags = (value: string) => [
  ...new Set(
    value
      .split(/[,;|]/)
      .map((tag) => tag.trim())
      .filter(Boolean),
  ),
];
export function classificationFromImport(
  row: ParsedImportTransaction,
  fallback: Partial<TransactionClassification> = {},
): TransactionClassification {
  return {
    ...fallback,
    category: row.importedCategory || fallback.category || "",
    subcategory:
      row.importedSubcategory !== undefined
        ? row.importedSubcategory || undefined
        : row.importedCategory &&
            normalizeLabel(row.importedCategory) !==
              normalizeLabel(fallback.category || "")
          ? undefined
          : fallback.subcategory,
    tags:
      row.importedTags !== undefined
        ? [...row.importedTags]
        : [...(fallback.tags || [])],
  };
}
export function ensureImportClassification(
  categories: CategoryDefinition[],
  classification: Pick<TransactionClassification, "category" | "subcategory">,
): CategoryDefinition[] {
  const name = classification.category.trim();
  if (!name) return categories;
  const unique = (base: string, ids: string[]) => {
    let id = base,
      n = 2;
    while (ids.includes(id)) id = `${base}-${n++}`;
    return id;
  };
  let category = categories.find(
    (item) => normalizeLabel(item.name) === normalizeLabel(name),
  );
  let result = categories;
  if (!category) {
    category = {
      id: unique(
        createCategoryId(name),
        categories.map((c) => c.id),
      ),
      name,
      color: "#3158a6",
      archived: false,
      balanceAlertEnabled: false,
      customFields: [],
      subcategories: [],
      reminderFrequency: "none",
    };
    result = [...categories, category];
  }
  const subcategory = classification.subcategory?.trim();
  if (
    subcategory &&
    !category.subcategories.some(
      (s) => normalizeLabel(s.name) === normalizeLabel(subcategory),
    )
  ) {
    const updated = {
      ...category,
      subcategories: [
        ...category.subcategories,
        {
          id: unique(
            createCategoryId(subcategory),
            category.subcategories.map((s) => s.id),
          ),
          name: subcategory,
          archived: false,
        },
      ],
    };
    result = result.map((c) => (c.id === updated.id ? updated : c));
  }
  return result;
}
