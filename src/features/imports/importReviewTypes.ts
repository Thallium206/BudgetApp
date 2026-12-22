import type { BudgetTransaction } from "../../domain/budgetModel";
import type { CsvImportInspection } from "../../domain/transactionCsvImport";
import type { SpreadsheetImportAnalysis } from "../../domain/transactionImport";
import type {
  ClassificationMemoryEntry,
  ReviewTransactionDraft,
  SimilarityComponent,
  TransactionClassification,
} from "../../domain/transactionSimilarity";

export type RowStatus =
  | "pending_user_confirmation"
  | "confirmed_by_user"
  | "proposal_rejected"
  | "no_change";
export type ImportReviewKind =
  "new_transaction" | "existing_improvement" | "existing_unchanged";

export interface ReviewRow extends Omit<
  ReviewTransactionDraft,
  "validationStatus"
> {
  candidateMatches: ImportCandidateMatch[];
  confirmationLearningUndo?: ConfirmationLearningUndo;
  confirmationTransactionUndo?: ConfirmationTransactionUndo;
  date: string;
  existingTransactionId?: string;
  importReviewKind: ImportReviewKind;
  importedDescription: string;
  originalClassification?: TransactionClassification;
  originalDescription?: string;
  validationStatus: RowStatus;
  rowStatus: RowStatus;
  confirmedByUserAt?: string;
}

export interface ConfirmationLearningUndo {
  action: "created" | "reinforced";
  learnedEntryId: string;
  previousEntry?: ClassificationMemoryEntry;
}

export interface ConfirmationTransactionUndo {
  action: "created" | "updated";
  previousTransaction?: BudgetTransaction;
  transactionId: string;
}

export interface ImportCandidateMatch {
  components: SimilarityComponent[];
  confidence: number;
  existingTransactionId: string;
  reasons: string[];
}

export interface LearningNotice {
  action: "created" | "reinforced";
  beneficiary: string;
  category: string;
  confirmationCount: number;
}

export interface ImportReviewState {
  analysis?: SpreadsheetImportAnalysis;
  analysisError?: string;
  memoryEntries: ClassificationMemoryEntry[];
  rows: ReviewRow[];
  documents: ImportedDocument[];
  lastLearning?: LearningNotice;
  pendingCsvImports: PendingCsvImport[];
  validatedAccountIds: string[];
}

export interface PendingCsvImport {
  data: Uint8Array;
  documentId: string;
  fallbackAccountId: string;
  inspection: CsvImportInspection;
  source: string;
}

export interface ImportedDocument {
  id: string;
  name: string;
  kind: string;
  sizeBytes: number;
  addedAt: string;
  initialBalanceCount?: number;
  message?: string;
  status:
    "queued" | "analyzing" | "awaiting_mapping" | "ready_for_review" | "error";
  transactionCount?: number;
}
