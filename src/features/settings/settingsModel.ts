import type {
  BudgetTransaction,
  CategoryCustomFieldDefinition,
  CategoryDefinition,
} from "../../domain/budgetModel";
import type { ImportReviewState } from "../imports/importReviewTypes";
import {
  FILTER_NONE_VALUE,
  isNoFilterSelection,
  uniqueStringValues,
} from "../overview/overviewFilters";

export interface TagSettingsRow {
  categoryCount: number;
  categoryNames: string[];
  lastTransactionDate?: string;
  netCents: number;
  tag: string;
  transactionCount: number;
}

export function cloneCategoryDefinition(
  category: CategoryDefinition,
): CategoryDefinition {
  return {
    ...category,
    customFields: category.customFields?.map((field) => ({ ...field })) ?? [],
    subcategories: category.subcategories.map((subcategory) => ({
      ...subcategory,
    })),
  };
}

export function normalizeCategoryForSave(
  category: CategoryDefinition,
): CategoryDefinition {
  return {
    ...category,
    color: category.color || "#3158a6",
    customFields: (category.customFields ?? []).map((field) => ({
      ...field,
      label: field.label.trim(),
      unit: field.unit?.trim() || undefined,
    })),
    name: category.name.trim(),
    subcategories: category.subcategories.map((subcategory) => ({
      ...subcategory,
      name: subcategory.name.trim(),
    })),
  };
}

export function areCategoryDefinitionsEqual(
  left: CategoryDefinition,
  right: CategoryDefinition,
): boolean {
  return (
    JSON.stringify(normalizeCategoryForSave(left)) ===
    JSON.stringify(normalizeCategoryForSave(right))
  );
}

export function updateCategoryFilterAfterDelete(
  values: string[],
  deletedCategoryId: string,
  targetCategoryId?: string,
): string[] {
  if (values.length === 0 || isNoFilterSelection(values)) {
    return values;
  }

  const nextValues = uniqueStringValues(
    values
      .map((categoryId) =>
        categoryId === deletedCategoryId
          ? (targetCategoryId ?? "")
          : categoryId,
      )
      .filter(Boolean),
  );

  return nextValues.length > 0 ? nextValues : [FILTER_NONE_VALUE];
}

export function uniqueId(baseId: string, existingIds: string[]): string {
  if (!existingIds.includes(baseId)) {
    return baseId;
  }

  let suffix = 2;
  while (existingIds.includes(`${baseId}-${suffix}`)) {
    suffix += 1;
  }
  return `${baseId}-${suffix}`;
}

export function inferFileKind(fileName: string): string {
  const extension = fileName.split(".").pop()?.toLowerCase();
  switch (extension) {
    case "csv":
      return "CSV";
    case "pdf":
      return "PDF";
    case "png":
    case "jpg":
    case "jpeg":
    case "webp":
      return "Image";
    case "xls":
    case "xlsx":
      return "Excel";
    default:
      return "Document";
  }
}

export function getAvailableTags(transactions: BudgetTransaction[]): string[] {
  return mergeTagCatalog(
    transactions.flatMap((transaction) => transaction.tags),
  );
}

export function mergeTagCatalog(...tagGroups: string[][]): string[] {
  const tagByKey = new Map<string, string>();

  for (const tag of tagGroups.flat()) {
    const normalizedTag = normalizeTagName(tag);
    const tagKey = getTagKey(normalizedTag);
    if (normalizedTag && !tagByKey.has(tagKey)) {
      tagByKey.set(tagKey, normalizedTag);
    }
  }

  return [...tagByKey.values()].sort((left, right) =>
    left.localeCompare(right, "fr-BE", { sensitivity: "base" }),
  );
}

export function normalizeTagName(tagName: string): string {
  return tagName.replace(/\s+/g, " ").trim();
}

export function getTagKey(tagName: string): string {
  return normalizeUiSearch(tagName);
}

export function areTagsEqual(left: string, right: string): boolean {
  return getTagKey(left) === getTagKey(right);
}

export function getTagValidationError(
  tagName: string,
  tagCatalog: string[],
  currentTagName?: string,
): string {
  if (!tagName) {
    return "Le nom du tag ne peut pas être vide.";
  }
  if (tagName.includes(",")) {
    return "Un tag ne peut pas contenir de virgule.";
  }
  if (
    tagCatalog.some(
      (tag) =>
        areTagsEqual(tag, tagName) &&
        (!currentTagName || !areTagsEqual(tag, currentTagName)),
    )
  ) {
    return "Ce tag existe déjà.";
  }

  return "";
}

export function buildTagSettingsRows(
  transactions: BudgetTransaction[],
  categories: CategoryDefinition[],
  tagCatalog: string[],
): TagSettingsRow[] {
  const categoryNameById = new Map(
    categories.map((category) => [category.id, category.name]),
  );
  const rowsByTagKey = new Map<string, TagSettingsRow>();

  for (const tag of tagCatalog) {
    rowsByTagKey.set(getTagKey(tag), {
      categoryCount: 0,
      categoryNames: [],
      netCents: 0,
      tag,
      transactionCount: 0,
    });
  }

  for (const transaction of transactions) {
    for (const tag of mergeTagCatalog(transaction.tags)) {
      const tagKey = getTagKey(tag);
      const row = rowsByTagKey.get(tagKey) ?? {
        categoryCount: 0,
        categoryNames: [],
        netCents: 0,
        tag,
        transactionCount: 0,
      };
      const categoryName =
        categoryNameById.get(transaction.categoryId) ?? transaction.categoryId;

      row.transactionCount += 1;
      row.netCents += transaction.amountCents;
      if (!row.categoryNames.includes(categoryName)) {
        row.categoryNames.push(categoryName);
        row.categoryCount = row.categoryNames.length;
      }
      if (
        !row.lastTransactionDate ||
        transaction.date > row.lastTransactionDate
      ) {
        row.lastTransactionDate = transaction.date;
      }
      rowsByTagKey.set(tagKey, row);
    }
  }

  return [...rowsByTagKey.values()]
    .map((row) => ({
      ...row,
      categoryNames: row.categoryNames.sort((left, right) =>
        left.localeCompare(right, "fr-BE", { sensitivity: "base" }),
      ),
    }))
    .sort((left, right) =>
      left.tag.localeCompare(right.tag, "fr-BE", { sensitivity: "base" }),
    );
}

export function replaceTagInList(
  tags: string[],
  tagName: string,
  nextTagName: string,
): string[] {
  return mergeTagCatalog(
    tags.map((tag) => (areTagsEqual(tag, tagName) ? nextTagName : tag)),
  );
}

export function replaceTagInSelectedValues(
  selectedTags: string[],
  tagName: string,
  nextTagName: string,
): string[] {
  if (selectedTags.length === 0 || isNoFilterSelection(selectedTags)) {
    return selectedTags;
  }

  return mergeTagCatalog(
    selectedTags.map((tag) => (areTagsEqual(tag, tagName) ? nextTagName : tag)),
  );
}

export function removeTagFromSelectedValues(
  selectedTags: string[],
  tagName: string,
): string[] {
  if (selectedTags.length === 0 || isNoFilterSelection(selectedTags)) {
    return selectedTags;
  }

  const nextTags = selectedTags.filter((tag) => !areTagsEqual(tag, tagName));
  return nextTags.length > 0 ? nextTags : [FILTER_NONE_VALUE];
}

export function renameImportStateTag(
  importState: ImportReviewState,
  tagName: string,
  nextTagName: string,
): ImportReviewState {
  return {
    ...importState,
    memoryEntries: importState.memoryEntries.map((entry) => ({
      ...entry,
      classification: {
        ...entry.classification,
        tags: replaceTagInList(entry.classification.tags, tagName, nextTagName),
      },
    })),
    rows: importState.rows.map((row) => ({
      ...row,
      classification: {
        ...row.classification,
        tags: replaceTagInList(row.classification.tags, tagName, nextTagName),
      },
    })),
  };
}

export function deleteImportStateTag(
  importState: ImportReviewState,
  tagName: string,
): ImportReviewState {
  return {
    ...importState,
    memoryEntries: importState.memoryEntries.map((entry) => ({
      ...entry,
      classification: {
        ...entry.classification,
        tags: entry.classification.tags.filter(
          (tag) => !areTagsEqual(tag, tagName),
        ),
      },
    })),
    rows: importState.rows.map((row) => ({
      ...row,
      classification: {
        ...row.classification,
        tags: row.classification.tags.filter(
          (tag) => !areTagsEqual(tag, tagName),
        ),
      },
    })),
  };
}

export function formatBytes(sizeBytes: number): string {
  if (sizeBytes < 1024) {
    return `${sizeBytes} o`;
  }
  if (sizeBytes < 1024 * 1024) {
    return `${(sizeBytes / 1024).toFixed(1)} Ko`;
  }
  return `${(sizeBytes / (1024 * 1024)).toFixed(1)} Mo`;
}

export function normalizeUiSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}

export function findCategoryByClassificationLabel(
  categoryLabel: string,
  categories: CategoryDefinition[],
): CategoryDefinition | undefined {
  const normalizedCategoryLabel = normalizeUiSearch(categoryLabel);
  return categories.find(
    (category) =>
      normalizeUiSearch(category.name) === normalizedCategoryLabel ||
      normalizeUiSearch(category.id) === normalizedCategoryLabel,
  );
}

export function pruneCustomFieldValues(
  values: Record<string, string> | undefined,
  fields: CategoryCustomFieldDefinition[],
): Record<string, string> | undefined {
  if (!values) {
    return undefined;
  }

  const allowedFieldIds = new Set(fields.map((field) => field.id));
  const prunedValues = Object.entries(values).reduce<Record<string, string>>(
    (currentValues, [fieldId, value]) => {
      if (allowedFieldIds.has(fieldId)) {
        currentValues[fieldId] = value;
      }
      return currentValues;
    },
    {},
  );

  return Object.keys(prunedValues).length > 0 ? prunedValues : undefined;
}
