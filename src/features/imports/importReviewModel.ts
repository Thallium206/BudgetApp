import { classificationFromImport } from "../../domain/importClassification";
import type {
  AccountBalanceCheck,
  BudgetTransaction,
  CategoryDefinition,
} from "../../domain/budgetModel";
import {
  findDuplicateMatches,
  type ParsedImportTransaction,
  type SpreadsheetImportAnalysis,
} from "../../domain/transactionImport";
import {
  createReviewDraft,
  findClassificationCandidates,
  findClassificationSuggestion,
  type ClassificationLearningResult,
  type ClassificationMemoryEntry,
  type ImportedTransactionDraft,
  type TransactionClassification,
} from "../../domain/transactionSimilarity";
import { loadClassificationMemory } from "../../modules/userData/userDataStore";
import type {
  ConfirmationLearningUndo,
  ConfirmationTransactionUndo,
  ImportReviewKind,
  ImportReviewState,
  LearningNotice,
  ReviewRow,
  RowStatus,
} from "./importReviewTypes";

export function createInitialImportState(): ImportReviewState {
  const memoryEntries = loadClassificationMemory([]);
  return {
    memoryEntries,
    rows: [],
    documents: [],
    pendingCsvImports: [],
    validatedAccountIds: [],
  };
}

export const AUTO_FILL_CONFIDENCE = 0.85;

export function buildImportReviewRows(
  transactions: ParsedImportTransaction[],
  memoryEntries: ClassificationMemoryEntry[],
  existingTransactions: BudgetTransaction[],
  categories: CategoryDefinition[],
): ReviewRow[] {
  const duplicateMatches = findDuplicateMatches(
    transactions,
    existingTransactions,
  );
  const categoryById = new Map(
    categories.map((category) => [category.id, category]),
  );
  const transactionMemory = existingTransactions
    .map((transaction): ClassificationMemoryEntry | undefined => {
      const category = categoryById.get(transaction.categoryId);
      if (!category) {
        return undefined;
      }
      const subcategory = category.subcategories.find(
        (candidate) => candidate.id === transaction.subcategoryId,
      );
      return {
        id: `transaction-${transaction.id}`,
        accountId: transaction.accountId,
        amountCents: transaction.amountCents,
        date: transaction.date,
        description: transaction.description,
        beneficiary: transaction.beneficiary ?? transaction.description,
        classification: {
          category: isUnclassifiedCategory(category.name) ? "" : category.name,
          subcategory: subcategory?.name,
          normalizedBeneficiary: transaction.beneficiary,
          tags: [...transaction.tags],
          customFields: transaction.customFields
            ? { ...transaction.customFields }
            : undefined,
        },
        confirmationCount: 1,
        confirmedAt: "1970-01-01T00:00:00.000Z",
      };
    })
    .filter((entry): entry is ClassificationMemoryEntry => Boolean(entry));
  const suggestionMemory = [...transactionMemory, ...memoryEntries].filter(
    (entry) => entry.classification.category.trim(),
  );

  return transactions.map((transaction) => {
    const duplicate = duplicateMatches.get(transaction.id);
    const existing = duplicate
      ? existingTransactions.find(
          (candidate) => candidate.id === duplicate.existingTransactionId,
        )
      : undefined;
    const inferredBeneficiary = inferImportedBeneficiary(
      transaction.description,
    );
    const draft: ImportedTransactionDraft = {
      id: transaction.id,
      accountId: transaction.accountId,
      amountCents: transaction.amountCents,
      bankReference: transaction.bankReference,
      date: transaction.date,
      description: transaction.description,
      beneficiary: inferredBeneficiary,
    };
    const memoryWithoutCurrent = existing
      ? suggestionMemory.filter(
          (entry) => entry.id !== `transaction-${existing.id}`,
        )
      : suggestionMemory;
    const suggestion = findClassificationSuggestion(
      draft,
      memoryWithoutCurrent,
      {
        confidenceThreshold: AUTO_FILL_CONFIDENCE,
      },
    );
    const candidateMatches = findClassificationCandidates(
      draft,
      transactionMemory.filter(
        (entry) => entry.id !== `transaction-${existing?.id ?? ""}`,
      ),
      {
        limit: Math.max(50, transactionMemory.length),
        minimumConfidence: 0.05,
      },
    ).map((candidate) => ({
      components: candidate.components,
      confidence: candidate.confidence,
      existingTransactionId: candidate.matchedEntryId.replace(
        /^transaction-/,
        "",
      ),
      reasons: candidate.reasons,
    }));

    if (!existing) {
      const classification = suggestion?.classification ?? {
        category: "",
        tags: [],
      };
      const beneficiary =
        inferredBeneficiary ??
        classification.normalizedBeneficiary ??
        undefined;
      classification.normalizedBeneficiary = beneficiary;
      const description =
        beneficiary || conciseImportedDescription(transaction.description);
      return {
        ...createReviewDraft(
          { ...draft, description, beneficiary },
          suggestion,
        ),
        classification: classificationFromImport(transaction, classification),
        date: transaction.date,
        candidateMatches,
        importedDescription:
          transaction.originalBankLabel ?? transaction.description,
        importReviewKind: "new_transaction",
        rowStatus: "pending_user_confirmation",
      };
    }

    const originalClassification = classificationFromBudgetTransaction(
      existing,
      categories,
    );
    const classification = classificationFromImport(
      transaction,
      mergeClassificationImprovements(
        originalClassification,
        suggestion?.classification,
        inferredBeneficiary,
      ),
    );
    const beneficiary =
      classification.normalizedBeneficiary ??
      existing.beneficiary ??
      inferredBeneficiary;
    const description =
      looksLikeRawBankDescription(existing.description) && beneficiary
        ? beneficiary
        : existing.description;
    const hasChanges =
      normalizeUiSearch(description) !==
        normalizeUiSearch(existing.description) ||
      normalizeUiSearch(beneficiary ?? "") !==
        normalizeUiSearch(existing.beneficiary ?? "") ||
      !sameImportClassification(classification, originalClassification);
    const importReviewKind: ImportReviewKind = hasChanges
      ? "existing_improvement"
      : "existing_unchanged";
    const rowStatus: RowStatus = hasChanges
      ? "pending_user_confirmation"
      : "no_change";

    return {
      ...createReviewDraft(
        {
          ...draft,
          description,
          beneficiary,
        },
        suggestion,
      ),
      classification,
      candidateMatches,
      date: transaction.date,
      existingTransactionId: existing.id,
      importedDescription:
        transaction.originalBankLabel ?? transaction.description,
      importReviewKind,
      originalClassification,
      originalDescription: existing.description,
      rowStatus,
      validationStatus: rowStatus,
    };
  });
}

export function classificationFromBudgetTransaction(
  transaction: BudgetTransaction,
  categories: CategoryDefinition[],
): TransactionClassification {
  const category = categories.find(
    (candidate) => candidate.id === transaction.categoryId,
  );
  const subcategory = category?.subcategories.find(
    (candidate) => candidate.id === transaction.subcategoryId,
  );
  return {
    category:
      category && !isUnclassifiedCategory(category.name) ? category.name : "",
    subcategory: subcategory?.name,
    normalizedBeneficiary: transaction.beneficiary,
    tags: [...transaction.tags],
    customFields: transaction.customFields
      ? { ...transaction.customFields }
      : undefined,
  };
}

export function mergeClassificationImprovements(
  current: TransactionClassification,
  suggestion: TransactionClassification | undefined,
  inferredBeneficiary: string | undefined,
): TransactionClassification {
  return {
    ...current,
    category: current.category || suggestion?.category || "",
    subcategory: current.subcategory || suggestion?.subcategory,
    normalizedBeneficiary:
      current.normalizedBeneficiary ||
      inferredBeneficiary ||
      suggestion?.normalizedBeneficiary,
    tags:
      current.tags.length > 0
        ? [...current.tags]
        : [...(suggestion?.tags ?? [])],
    customFields: current.customFields ?? suggestion?.customFields,
  };
}

export function sameImportClassification(
  left: TransactionClassification,
  right: TransactionClassification,
): boolean {
  return (
    normalizeUiSearch(left.category) === normalizeUiSearch(right.category) &&
    normalizeUiSearch(left.subcategory ?? "") ===
      normalizeUiSearch(right.subcategory ?? "") &&
    normalizeUiSearch(left.normalizedBeneficiary ?? "") ===
      normalizeUiSearch(right.normalizedBeneficiary ?? "") &&
    normalizedTagComparisonKey(left.tags) ===
      normalizedTagComparisonKey(right.tags)
  );
}

export function normalizedTagComparisonKey(tags: string[]): string {
  return [...tags].map(normalizeUiSearch).sort().join("|");
}

export function applyReviewRowToTransaction(
  transaction: BudgetTransaction,
  row: ReviewRow,
  categories: CategoryDefinition[],
): BudgetTransaction {
  const selectedCategory = findCategoryByClassificationLabel(
    row.classification.category,
    categories,
  );
  const selectedSubcategory = selectedCategory?.subcategories.find(
    (subcategory) =>
      normalizeUiSearch(subcategory.name) ===
      normalizeUiSearch(row.classification.subcategory ?? ""),
  );
  return {
    ...transaction,
    accountId: row.accountId,
    beneficiary:
      row.classification.normalizedBeneficiary?.trim() ||
      row.beneficiary?.trim() ||
      undefined,
    categoryId: selectedCategory?.id ?? transaction.categoryId,
    customFields: row.classification.customFields
      ? { ...row.classification.customFields }
      : undefined,
    description: row.description.trim(),
    originalBankLabel:
      transaction.originalBankLabel?.trim() ||
      row.importedDescription.trim() ||
      undefined,
    subcategoryId: selectedSubcategory?.id,
    tags: [...row.classification.tags],
  };
}

export function buildConfirmedImportTransaction(
  row: ReviewRow,
  analysis: SpreadsheetImportAnalysis | undefined,
  existingTransactions: BudgetTransaction[],
  categories: CategoryDefinition[],
): BudgetTransaction | undefined {
  if (
    row.importReviewKind === "existing_improvement" &&
    row.existingTransactionId
  ) {
    const existingTransaction = existingTransactions.find(
      (transaction) => transaction.id === row.existingTransactionId,
    );
    return existingTransaction
      ? applyReviewRowToTransaction(existingTransaction, row, categories)
      : undefined;
  }
  if (row.importReviewKind !== "new_transaction") {
    return undefined;
  }
  const importedTransaction = analysis?.transactions.find(
    (transaction) => transaction.id === row.id,
  );
  const selectedCategory = findCategoryByClassificationLabel(
    row.classification.category,
    categories,
  );
  if (!importedTransaction || !selectedCategory) {
    return undefined;
  }
  return applyReviewRowToTransaction(
    {
      accountId: importedTransaction.accountId,
      amountCents: importedTransaction.amountCents,
      categoryId: selectedCategory.id,
      date: importedTransaction.date,
      description: importedTransaction.description,
      id: importedTransaction.id,
      originalBankLabel:
        importedTransaction.originalBankLabel ??
        importedTransaction.description,
      source: importedTransaction.source,
      sourcePeriodIndex: importedTransaction.sourcePeriodIndex,
      sourcePeriodKey: importedTransaction.sourcePeriodKey,
      sourcePeriodLabel: importedTransaction.sourcePeriodLabel,
      sourceRowNumber: importedTransaction.sourceRowNumber,
      sourceSheet: importedTransaction.sourceSheet,
      tags: [],
    },
    row,
    categories,
  );
}

export function convertImportReviewRowToNewTransaction(
  row: ReviewRow,
): ReviewRow {
  return {
    ...row,
    existingTransactionId: undefined,
    importReviewKind: "new_transaction",
    originalClassification: undefined,
    originalDescription: undefined,
    rowStatus: "pending_user_confirmation",
    validationStatus: "pending_user_confirmation",
  };
}

export function cloneBudgetTransaction(
  transaction: BudgetTransaction,
): BudgetTransaction {
  return {
    ...transaction,
    customFields: transaction.customFields
      ? { ...transaction.customFields }
      : undefined,
    tags: [...transaction.tags],
  };
}

export function rollbackConfirmedImportTransaction(
  transactions: BudgetTransaction[],
  undo: ConfirmationTransactionUndo | undefined,
): BudgetTransaction[] {
  if (!undo) {
    return transactions;
  }
  if (undo.action === "created") {
    return transactions.filter(
      (transaction) => transaction.id !== undo.transactionId,
    );
  }
  if (!undo.previousTransaction) {
    return transactions;
  }
  return transactions.map((transaction) =>
    transaction.id === undo.transactionId
      ? cloneBudgetTransaction(undo.previousTransaction as BudgetTransaction)
      : transaction,
  );
}

export function ignoreImportReviewRow(row: ReviewRow): ReviewRow {
  return {
    ...row,
    classification:
      row.importReviewKind === "new_transaction"
        ? { category: "", tags: [] }
        : (row.originalClassification ?? row.classification),
    description:
      row.importReviewKind === "new_transaction"
        ? row.importedDescription
        : (row.originalDescription ?? row.description),
    validationStatus: "proposal_rejected",
    rowStatus: "proposal_rejected",
    suggestion: undefined,
  };
}

export function findNextImportReviewRowId(
  rows: ReviewRow[],
  currentRowId: string,
): string | undefined {
  const ordered = sortImportReviewRows(rows);
  const currentIndex = ordered.findIndex((row) => row.id === currentRowId);
  if (currentIndex < 0) return undefined;
  const isReviewable = (row: ReviewRow) =>
    row.rowStatus === "pending_user_confirmation";
  // The list is newest first; review proceeds upward, from oldest to newest.
  return [
    ...ordered.slice(0, currentIndex).reverse(),
    ...ordered.slice(currentIndex + 1).reverse(),
  ].find(isReviewable)?.id;
}

export function inferImportedBeneficiary(
  description: string,
): string | undefined {
  const transferMatch = /\b(?:vers|de)\s*:\s*(.+)$/i.exec(description);
  if (transferMatch) {
    return cleanBeneficiaryCandidate(transferMatch[1]);
  }
  const directDebitMatch =
    /\bDirect Debit\s+(.+?)(?=\s+[A-Z]{2}\d{12,}|\s+\d+\s+[A-ZÀ-Ÿ]|$)/i.exec(
      description,
    );
  if (directDebitMatch) {
    return cleanBeneficiaryCandidate(directDebitMatch[1]);
  }
  const cardMatch =
    /(?:DebitCard\s+)?\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}(?::\d{2})?\s*-\s*(.+?)(?=\s+vers\s*:|$)/i.exec(
      description,
    );
  if (cardMatch) {
    return cleanBeneficiaryCandidate(cardMatch[1]);
  }
  return undefined;
}

export function cleanBeneficiaryCandidate(value: string): string | undefined {
  const cleaned = value
    .replace(/\b[A-Z]{2}\d{12,}\b.*$/i, "")
    .replace(/\s+\d+(?:[.,]\d{1,2})?\s*EUR.*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || undefined;
}

export function conciseImportedDescription(description: string): string {
  return description
    .replace(/\s+(?:vers|de)\s*:.*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function looksLikeRawBankDescription(description: string): boolean {
  return (
    description.length > 80 ||
    /\b(?:DebitCard|Direct Debit|Credit Transfer|Virement|vers\s*:|de\s*:)\b/i.test(
      description,
    )
  );
}

export function isUnclassifiedCategory(categoryName: string): boolean {
  return /^(?:a|à)\s+classer$/i.test(categoryName.trim());
}

export function findBestImportedAccountId(
  fileName: string,
  trackedAccounts: string[],
): string {
  const keytradeAccount = trackedAccounts.find((accountId) =>
    normalizeUiSearch(accountId).includes("keytrade"),
  );
  if (keytradeAccount || normalizeUiSearch(fileName).includes("keytrade")) {
    return keytradeAccount ?? "Keytrade";
  }
  return trackedAccounts.length === 1 ? trackedAccounts[0] : "Keytrade";
}

export function makeLearningNotice(
  learning: ClassificationLearningResult,
): LearningNotice {
  return {
    action: learning.action,
    beneficiary:
      learning.learnedEntry.classification.normalizedBeneficiary ??
      learning.learnedEntry.beneficiary ??
      learning.learnedEntry.description,
    category: learning.learnedEntry.classification.category,
    confirmationCount: learning.learnedEntry.confirmationCount,
  };
}

export function cloneClassificationMemoryEntry(
  entry: ClassificationMemoryEntry,
): ClassificationMemoryEntry {
  return {
    ...entry,
    classification: {
      ...entry.classification,
      customFields: entry.classification.customFields
        ? { ...entry.classification.customFields }
        : undefined,
      tags: [...entry.classification.tags],
    },
    reusableFields: entry.reusableFields
      ? {
          ...entry.reusableFields,
          customFieldIds: entry.reusableFields.customFieldIds
            ? [...entry.reusableFields.customFieldIds]
            : undefined,
        }
      : undefined,
  };
}

export function rollbackConfirmationLearning(
  memoryEntries: ClassificationMemoryEntry[],
  undo: ConfirmationLearningUndo | undefined,
): ClassificationMemoryEntry[] {
  if (!undo) {
    return memoryEntries;
  }
  if (undo.action === "created") {
    return memoryEntries.filter((entry) => entry.id !== undo.learnedEntryId);
  }
  if (!undo.previousEntry) {
    return memoryEntries;
  }
  return memoryEntries.map((entry) =>
    entry.id === undo.learnedEntryId
      ? cloneClassificationMemoryEntry(
          undo.previousEntry as ClassificationMemoryEntry,
        )
      : entry,
  );
}

export function downloadBlob(fileName: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function copyBytesToArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const output = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(output).set(bytes);
  return output;
}

export function mergeBalanceChecks(
  currentChecks: AccountBalanceCheck[],
  importedChecks: AccountBalanceCheck[],
): AccountBalanceCheck[] {
  const currentIds = new Set(currentChecks.map((check) => check.id));
  return [
    ...currentChecks,
    ...importedChecks.filter((check) => !currentIds.has(check.id)),
  ];
}

function normalizeUiSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("fr-BE")
    .replace(/\s+/g, " ")
    .trim();
}

function findCategoryByClassificationLabel(
  categoryLabel: string,
  categories: CategoryDefinition[],
): CategoryDefinition | undefined {
  const normalizedLabel = normalizeUiSearch(categoryLabel);
  return categories.find(
    (category) =>
      normalizeUiSearch(category.name) === normalizedLabel ||
      normalizeUiSearch(category.id) === normalizedLabel,
  );
}

/** Keep chronology stable; moving the selection never reorders the list. */
export function sortImportReviewRows(rows: ReviewRow[]): ReviewRow[] {
  return [...rows].sort(
    (a, b) =>
      (b.date ?? "").localeCompare(a.date ?? "") || a.id.localeCompare(b.id),
  );
}

/** Refresh comparisons without discarding in-progress edits or confirmation history. */
export function refreshImportComparisons(
  state: ImportReviewState,
  previousTransactions: BudgetTransaction[],
  transactions: BudgetTransaction[],
  previousCategories: CategoryDefinition[],
  categories: CategoryDefinition[],
): ImportReviewState {
  if (!state.analysis || !state.rows.length) return state;
  const rowsById = new Map(state.rows.map((row) => [row.id, row]));
  const source = state.analysis.transactions.map((transaction) => ({
    ...transaction,
    accountId: rowsById.get(transaction.id)?.accountId ?? transaction.accountId,
  }));
  const oldRows = new Map(
    buildImportReviewRows(
      source,
      state.memoryEntries,
      previousTransactions,
      previousCategories,
    ).map((row) => [row.id, row]),
  );
  const freshRows = new Map(
    buildImportReviewRows(
      source,
      state.memoryEntries,
      transactions,
      categories,
    ).map((row) => [row.id, row]),
  );
  const equal = (a: unknown, b: unknown) =>
    JSON.stringify(a) === JSON.stringify(b);
  return {
    ...state,
    rows: state.rows.map((row) => {
      if (
        row.rowStatus === "confirmed_by_user" ||
        row.rowStatus === "proposal_rejected"
      )
        return row;
      const fresh = freshRows.get(row.id);
      const old = oldRows.get(row.id);
      if (!fresh || !old) return row;
      const linked = transactions.find(
        (transaction) => transaction.id === row.existingTransactionId,
      );
      const previousLinked = previousTransactions.find(
        (transaction) => transaction.id === row.existingTransactionId,
      );
      const before = previousLinked
        ? classificationFromBudgetTransaction(
            previousLinked,
            previousCategories,
          )
        : old.classification;
      const after = linked
        ? classificationFromBudgetTransaction(linked, categories)
        : fresh.classification;
      // Update only fields still equal to their original suggestion/source.
      const classification = { ...row.classification };
      for (const key of [
        "category",
        "subcategory",
        "normalizedBeneficiary",
        "tags",
        "customFields",
      ] as const) {
        if (equal(row.classification[key], before[key]))
          Object.assign(classification, { [key]: after[key] });
      }
      const description =
        row.description === (previousLinked?.description ?? old.description)
          ? (linked?.description ?? fresh.description)
          : row.description;
      const beneficiary =
        row.beneficiary === (previousLinked?.beneficiary ?? old.beneficiary)
          ? (linked?.beneficiary ?? fresh.beneficiary)
          : row.beneficiary;
      const missingLink = Boolean(row.existingTransactionId && !linked);
      return {
        ...row,
        classification,
        description,
        beneficiary,
        candidateMatches: fresh.candidateMatches,
        suggestion: fresh.suggestion,
        originalClassification: linked ? after : undefined,
        originalDescription: linked?.description,
        ...(missingLink
          ? {
              existingTransactionId: undefined,
              importReviewKind: "new_transaction" as const,
              rowStatus: "pending_user_confirmation" as const,
              validationStatus: "pending_user_confirmation" as const,
            }
          : {}),
      };
    }),
  };
}

export function hasPossibleDuplicate(row: ReviewRow): boolean {
  return row.candidateMatches.some(
    (candidate) =>
      candidate.confidence >= 0.9 &&
      candidate.components.some(
        (part) => part.key === "account" && part.score === 1,
      ) &&
      candidate.components.some(
        (part) => part.key === "amount" && part.score === 1,
      ) &&
      candidate.reasons.some(
        (reason) =>
          reason === "Même date d’opération" ||
          reason.startsWith("Date proche ("),
      ),
  );
}
