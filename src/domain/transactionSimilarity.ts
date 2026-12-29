import {
  containsAllTokens,
  extractExplicitReferences,
  normalizeDescription,
  normalizeLabel,
  tokenDiceSimilarity,
} from "./textNormalization";

export type AmountSign = "inflow" | "outflow" | "zero";

export interface TransactionClassification {
  category: string;
  subcategory?: string;
  normalizedBeneficiary?: string;
  tags: string[];
  note?: string;
  customFields?: Record<string, string>;
}

export interface ReusableFieldPolicy {
  note?: boolean;
  customFieldIds?: string[];
}

export interface ClassificationMemoryEntry {
  id: string;
  accountId: string;
  amountCents: number;
  date?: string;
  description: string;
  beneficiary?: string;
  bankReference?: string;
  recurringReference?: string;
  classification: TransactionClassification;
  reusableFields?: ReusableFieldPolicy;
  confirmationCount: number;
  confirmedAt: string;
}

export interface ImportedTransactionDraft {
  id: string;
  accountId: string;
  amountCents: number;
  date?: string;
  description: string;
  beneficiary?: string;
  bankReference?: string;
  recurringReference?: string;
}

export interface SimilarityComponent {
  key:
    | "account"
    | "sign"
    | "amount"
    | "date_frequency"
    | "beneficiary"
    | "description"
    | "reference"
    | "confirmation";
  label: string;
  score: number;
  weight: number;
}

export interface ClassificationSuggestion {
  classification: TransactionClassification;
  confidence: number;
  matchedEntryId: string;
  requiresUserConfirmation: true;
  canPersistWithoutConfirmation: false;
  reasons: string[];
  components: SimilarityComponent[];
}

export interface SuggestionOptions {
  confidenceThreshold?: number;
  closeAmountCents?: number;
}

export interface CandidateOptions extends SuggestionOptions {
  limit?: number;
  minimumConfidence?: number;
}

export interface ReviewTransactionDraft extends ImportedTransactionDraft {
  classification: TransactionClassification;
  validationStatus: "pending_user_confirmation";
  isPersisted: false;
  suggestion?: ClassificationSuggestion;
}

export interface ConfirmedTransactionForSave extends Omit<
  ReviewTransactionDraft,
  "validationStatus"
> {
  validationStatus: "confirmed_by_user";
  isPersisted: false;
  confirmedByUserAt: string;
}

export interface LearningOptions {
  idFactory?: (transaction: ConfirmedTransactionForSave) => string;
  now?: string;
  reusableFields?: ReusableFieldPolicy;
}

export interface ClassificationLearningResult {
  action: "created" | "reinforced";
  learnedEntry: ClassificationMemoryEntry;
  memoryEntries: ClassificationMemoryEntry[];
}

interface CandidateScore {
  entry: ClassificationMemoryEntry;
  confidence: number;
  reasons: string[];
  components: SimilarityComponent[];
}

const DEFAULT_CONFIDENCE_THRESHOLD = 0.72;
const DEFAULT_CLOSE_AMOUNT_CENTS = 500;

export function findClassificationSuggestion(
  draft: ImportedTransactionDraft,
  memoryEntries: ClassificationMemoryEntry[],
  options: SuggestionOptions = {},
): ClassificationSuggestion | undefined {
  const best = findClassificationCandidates(draft, memoryEntries, {
    ...options,
    limit: 1,
    minimumConfidence:
      options.confidenceThreshold ?? DEFAULT_CONFIDENCE_THRESHOLD,
  })[0];

  return best;
}

export function findClassificationCandidates(
  draft: ImportedTransactionDraft,
  memoryEntries: ClassificationMemoryEntry[],
  options: CandidateOptions = {},
): ClassificationSuggestion[] {
  const minimumConfidence = options.minimumConfidence ?? 0.35;
  const limit = Math.max(1, options.limit ?? 6);
  return memoryEntries
    .map((entry) => scoreCandidate(draft, entry, options))
    .filter((candidate): candidate is CandidateScore => candidate !== undefined)
    .filter((candidate) => candidate.confidence >= minimumConfidence)
    .sort((left, right) => right.confidence - left.confidence)
    .slice(0, limit)
    .map((candidate) => ({
      classification: copyReusableClassification(candidate.entry),
      confidence: candidate.confidence,
      matchedEntryId: candidate.entry.id,
      requiresUserConfirmation: true,
      canPersistWithoutConfirmation: false,
      reasons: candidate.reasons,
      components: candidate.components,
    }));
}

export function createReviewDraft(
  draft: ImportedTransactionDraft,
  suggestion?: ClassificationSuggestion,
): ReviewTransactionDraft {
  return {
    ...draft,
    classification: suggestion?.classification ?? { category: "", tags: [] },
    validationStatus: "pending_user_confirmation",
    isPersisted: false,
    suggestion,
  };
}

export function confirmReviewDraft(
  reviewDraft: ReviewTransactionDraft,
  options: { confirmedByUser: boolean; confirmedAt?: string },
): ConfirmedTransactionForSave {
  if (!options.confirmedByUser) {
    throw new Error(
      "Une transaction importee ne peut pas etre enregistree sans validation utilisateur.",
    );
  }

  return {
    ...reviewDraft,
    validationStatus: "confirmed_by_user",
    isPersisted: false,
    confirmedByUserAt: options.confirmedAt ?? new Date().toISOString(),
  };
}

export function recordConfirmedClassification(
  confirmedTransaction: ConfirmedTransactionForSave,
  memoryEntries: ClassificationMemoryEntry[],
  options: LearningOptions = {},
): ClassificationLearningResult {
  if (confirmedTransaction.validationStatus !== "confirmed_by_user") {
    throw new Error(
      "Le classement ne peut etre appris qu'apres validation utilisateur.",
    );
  }

  const confirmedAt = options.now ?? confirmedTransaction.confirmedByUserAt;
  const reusableFields =
    options.reusableFields ??
    reusableFieldsFromClassification(confirmedTransaction.classification);
  const matchingIndex = findReinforceableMemoryIndex(
    confirmedTransaction,
    memoryEntries,
  );

  if (matchingIndex >= 0) {
    const previousEntry = memoryEntries[matchingIndex];
    const learnedEntry: ClassificationMemoryEntry = {
      ...previousEntry,
      date: confirmedTransaction.date ?? previousEntry.date,
      beneficiary:
        confirmedTransaction.classification.normalizedBeneficiary ??
        confirmedTransaction.beneficiary ??
        previousEntry.beneficiary,
      bankReference:
        previousEntry.bankReference ?? confirmedTransaction.bankReference,
      recurringReference:
        previousEntry.recurringReference ??
        confirmedTransaction.recurringReference,
      classification: copyClassificationForMemory(
        confirmedTransaction.classification,
      ),
      reusableFields,
      confirmationCount: previousEntry.confirmationCount + 1,
      confirmedAt,
    };

    return {
      action: "reinforced",
      learnedEntry,
      memoryEntries: memoryEntries.map((entry, index) =>
        index === matchingIndex ? learnedEntry : entry,
      ),
    };
  }

  const learnedEntry = buildMemoryEntryFromConfirmedTransaction(
    confirmedTransaction,
    confirmedAt,
    reusableFields,
    options.idFactory,
  );

  return {
    action: "created",
    learnedEntry,
    memoryEntries: [...memoryEntries, learnedEntry],
  };
}

export function amountSign(amountCents: number): AmountSign {
  if (amountCents > 0) {
    return "inflow";
  }
  if (amountCents < 0) {
    return "outflow";
  }
  return "zero";
}

function scoreCandidate(
  draft: ImportedTransactionDraft,
  entry: ClassificationMemoryEntry,
  options: SuggestionOptions,
): CandidateScore | undefined {
  const draftSign = amountSign(draft.amountCents);
  const entrySign = amountSign(entry.amountCents);

  if (draftSign !== entrySign) {
    return undefined;
  }

  const components: SimilarityComponent[] = [];
  const reasons: string[] = [];

  const accountScore = draft.accountId === entry.accountId ? 1 : 0;
  components.push({
    key: "account",
    label: "Compte",
    score: accountScore,
    weight: 0.12,
  });
  if (accountScore === 1) {
    reasons.push("Meme compte");
  }

  components.push({
    key: "sign",
    label: "Signe du montant",
    score: 1,
    weight: 0.04,
  });
  reasons.push(
    draftSign === "outflow" ? "Deux sorties d'argent" : "Deux entrees d'argent",
  );

  const amountScoreValue = amountScore(
    Math.abs(draft.amountCents),
    Math.abs(entry.amountCents),
    options.closeAmountCents ?? DEFAULT_CLOSE_AMOUNT_CENTS,
  );
  components.push({
    key: "amount",
    label: "Montant",
    score: amountScoreValue,
    weight: 0.32,
  });
  if (amountScoreValue === 1) {
    reasons.push("Montant identique");
  } else if (amountScoreValue >= 0.75) {
    reasons.push("Montant proche");
  }

  const dateFrequency = dateFrequencyScore(draft.date, entry.date);
  if (dateFrequency) {
    components.push({
      key: "date_frequency",
      label: "Date",
      score: dateFrequency.score,
      weight: 0.28,
    });
    reasons.push(dateFrequency.reason);
  }

  const beneficiaryScoreValue = beneficiaryScore(draft, entry);
  const beneficiaryWeight = beneficiaryScoreValue > 0 ? 0.1 : 0.05;
  components.push({
    key: "beneficiary",
    label: "Beneficiaire",
    score: beneficiaryScoreValue,
    weight: beneficiaryWeight,
  });
  if (beneficiaryScoreValue >= 0.95) {
    reasons.push("Beneficiaire identique");
  } else if (beneficiaryScoreValue >= 0.75) {
    reasons.push("Beneficiaire reconnu dans la description");
  }

  const descriptionScoreValue = tokenDiceSimilarity(
    draft.description,
    entry.description,
  );
  components.push({
    key: "description",
    label: "Description normalisee",
    score: descriptionScoreValue,
    weight: 0.08,
  });
  if (descriptionScoreValue >= 0.85) {
    reasons.push("Description normalisee tres similaire");
  } else if (descriptionScoreValue >= 0.6) {
    reasons.push("Description normalisee similaire");
  }

  const referenceScoreValue = referenceScore(draft, entry);
  if (referenceScoreValue !== undefined) {
    components.push({
      key: "reference",
      label: "Reference recurrente",
      score: referenceScoreValue,
      weight: 0.06,
    });
    if (referenceScoreValue === 1) {
      reasons.push("Reference recurrente identique");
    }
  }

  const baseConfidence = weightedAverage(components);
  const confirmationBoost = repeatedConfirmationBoost(entry.confirmationCount);
  if (confirmationBoost > 0) {
    components.push({
      key: "confirmation",
      label: "Historique de confirmation",
      score: Math.min(1, confirmationBoost / 0.08),
      weight: 0,
    });
    reasons.push(`Classement deja confirme ${entry.confirmationCount} fois`);
  }

  const hasExactAmountAndDate =
    amountScoreValue === 1 &&
    draft.date !== undefined &&
    draft.date === entry.date;
  if (hasExactAmountAndDate) {
    reasons.unshift("Montant et date identiques — correspondance très forte");
  }
  const exactAmountAndDateFloor = accountScore === 1 ? 0.97 : 0.92;
  const nearDateIdentityMatch =
    accountScore === 1 &&
    amountScoreValue === 1 &&
    dateFrequency?.score === 0.96 &&
    (beneficiaryScoreValue >= 0.95 ||
      descriptionScoreValue >= 0.85 ||
      referenceScoreValue === 1);
  if (nearDateIdentityMatch) {
    reasons.unshift(
      "Doublon possible : même montant, identité similaire et date à deux jours près",
    );
  }
  const confidence = clamp(
    hasExactAmountAndDate
      ? Math.max(baseConfidence + confirmationBoost, exactAmountAndDateFloor)
      : Math.max(
          baseConfidence + confirmationBoost,
          nearDateIdentityMatch ? 0.96 : 0,
        ),
    0,
    0.99,
  );

  if (confidence < 0.05) {
    return undefined;
  }

  return {
    entry,
    confidence: roundConfidence(confidence),
    reasons,
    components,
  };
}

function copyReusableClassification(
  entry: ClassificationMemoryEntry,
): TransactionClassification {
  const reusableCustomFields = copyReusableCustomFields(
    entry.classification.customFields,
    entry.reusableFields?.customFieldIds,
  );

  const classification: TransactionClassification = {
    category: entry.classification.category,
    subcategory: entry.classification.subcategory,
    normalizedBeneficiary: entry.classification.normalizedBeneficiary,
    tags: [...entry.classification.tags],
    note: entry.reusableFields?.note ? entry.classification.note : undefined,
  };

  if (Object.keys(reusableCustomFields).length > 0) {
    classification.customFields = reusableCustomFields;
  }

  return classification;
}

function findReinforceableMemoryIndex(
  confirmedTransaction: ConfirmedTransactionForSave,
  memoryEntries: ClassificationMemoryEntry[],
): number {
  const suggestedEntryIndex = confirmedTransaction.suggestion
    ? memoryEntries.findIndex(
        (entry) =>
          entry.id === confirmedTransaction.suggestion?.matchedEntryId &&
          sameReusableClassification(
            entry.classification,
            confirmedTransaction.classification,
          ),
      )
    : -1;

  if (suggestedEntryIndex >= 0) {
    return suggestedEntryIndex;
  }

  return memoryEntries.findIndex(
    (entry) =>
      entry.accountId === confirmedTransaction.accountId &&
      amountSign(entry.amountCents) ===
        amountSign(confirmedTransaction.amountCents) &&
      entry.amountCents === confirmedTransaction.amountCents &&
      sameReusableClassification(
        entry.classification,
        confirmedTransaction.classification,
      ) &&
      sameStableIdentity(entry, confirmedTransaction),
  );
}

function sameStableIdentity(
  entry: ClassificationMemoryEntry,
  transaction: ConfirmedTransactionForSave,
): boolean {
  if (hasSharedReference(entry, transaction)) {
    return true;
  }

  const entryBeneficiary = normalizeLabel(
    entry.classification.normalizedBeneficiary ?? entry.beneficiary ?? "",
  );
  const transactionBeneficiary = normalizeLabel(
    transaction.classification.normalizedBeneficiary ??
      transaction.beneficiary ??
      "",
  );
  if (entryBeneficiary && entryBeneficiary === transactionBeneficiary) {
    return true;
  }

  return (
    normalizeDescription(entry.description) ===
    normalizeDescription(transaction.description)
  );
}

function hasSharedReference(
  entry: ClassificationMemoryEntry,
  transaction: ConfirmedTransactionForSave,
): boolean {
  const entryReferences = new Set(
    [
      entry.bankReference,
      entry.recurringReference,
      ...extractExplicitReferences(entry.description),
    ].filter(Boolean),
  );
  const transactionReferences = new Set(
    [
      transaction.bankReference,
      transaction.recurringReference,
      ...extractExplicitReferences(transaction.description),
    ].filter(Boolean),
  );

  if (entryReferences.size === 0 || transactionReferences.size === 0) {
    return false;
  }

  for (const reference of transactionReferences) {
    if (entryReferences.has(reference)) {
      return true;
    }
  }

  return false;
}

function sameReusableClassification(
  left: TransactionClassification,
  right: TransactionClassification,
): boolean {
  return (
    normalizeLabel(left.category) === normalizeLabel(right.category) &&
    normalizeLabel(left.subcategory ?? "") ===
      normalizeLabel(right.subcategory ?? "") &&
    normalizeLabel(left.normalizedBeneficiary ?? "") ===
      normalizeLabel(right.normalizedBeneficiary ?? "") &&
    canonicalTags(left.tags).join("|") === canonicalTags(right.tags).join("|")
  );
}

function buildMemoryEntryFromConfirmedTransaction(
  transaction: ConfirmedTransactionForSave,
  confirmedAt: string,
  reusableFields: ReusableFieldPolicy,
  idFactory?: (transaction: ConfirmedTransactionForSave) => string,
): ClassificationMemoryEntry {
  return {
    id: idFactory?.(transaction) ?? makeStableMemoryId(transaction),
    accountId: transaction.accountId,
    amountCents: transaction.amountCents,
    date: transaction.date,
    description: transaction.description,
    beneficiary:
      transaction.classification.normalizedBeneficiary ??
      transaction.beneficiary,
    bankReference: transaction.bankReference,
    recurringReference: transaction.recurringReference,
    classification: copyClassificationForMemory(transaction.classification),
    reusableFields,
    confirmationCount: 1,
    confirmedAt,
  };
}

function copyClassificationForMemory(
  classification: TransactionClassification,
): TransactionClassification {
  return {
    category: classification.category,
    subcategory: classification.subcategory || undefined,
    normalizedBeneficiary: classification.normalizedBeneficiary || undefined,
    tags: [...classification.tags],
    note: classification.note || undefined,
    customFields: classification.customFields
      ? { ...classification.customFields }
      : undefined,
  };
}

function reusableFieldsFromClassification(
  classification: TransactionClassification,
): ReusableFieldPolicy {
  return {
    note: Boolean(classification.note?.trim()),
    customFieldIds: [],
  };
}

function copyReusableCustomFields(
  customFields: Record<string, string> | undefined,
  reusableFieldIds: string[] | undefined,
): Record<string, string> {
  if (!customFields || !reusableFieldIds || reusableFieldIds.length === 0) {
    return {};
  }

  return reusableFieldIds.reduce<Record<string, string>>((values, fieldId) => {
    if (customFields[fieldId] !== undefined) {
      values[fieldId] = customFields[fieldId];
    }
    return values;
  }, {});
}

function canonicalTags(tags: string[]): string[] {
  return tags.map(normalizeLabel).filter(Boolean).sort();
}

function makeStableMemoryId(transaction: ConfirmedTransactionForSave): string {
  const signature = [
    transaction.accountId,
    transaction.amountCents,
    normalizeDescription(transaction.description),
    normalizeLabel(transaction.classification.category),
    normalizeLabel(transaction.classification.subcategory ?? ""),
    normalizeLabel(transaction.classification.normalizedBeneficiary ?? ""),
    canonicalTags(transaction.classification.tags).join(","),
  ].join("|");

  return `mem-${fnv1a(signature)}`;
}

function fnv1a(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function amountScore(
  currentAmount: number,
  previousAmount: number,
  closeAmountCents: number,
): number {
  const difference = Math.abs(currentAmount - previousAmount);

  if (difference === 0) {
    return 1;
  }

  if (difference <= closeAmountCents) {
    return 1 - difference / (closeAmountCents * 1.35);
  }

  const largest = Math.max(currentAmount, previousAmount, 1);
  const relativeDifference = difference / largest;

  if (relativeDifference <= 0.08) {
    return 0.55;
  }

  return 0;
}

function dateFrequencyScore(
  draftDate: string | undefined,
  entryDate: string | undefined,
): { reason: string; score: number } | undefined {
  const draftParts = parseIsoDateParts(draftDate);
  const entryParts = parseIsoDateParts(entryDate);
  if (!draftParts || !entryParts) {
    return undefined;
  }

  if (draftDate === entryDate) {
    return { reason: "Même date d’opération", score: 1 };
  }
  const nearbyDays =
    Math.abs(
      Date.UTC(draftParts.year, draftParts.month - 1, draftParts.day) -
        Date.UTC(entryParts.year, entryParts.month - 1, entryParts.day),
    ) / 86_400_000;
  if (nearbyDays <= 2) {
    return {
      reason: `Date proche (écart de ${nearbyDays} jour${nearbyDays > 1 ? "s" : ""})`,
      score: 0.96,
    };
  }
  if (
    draftParts.year !== entryParts.year &&
    draftParts.month === entryParts.month &&
    draftParts.day === entryParts.day
  ) {
    return { reason: "Même échéance annuelle", score: 1 };
  }
  if (
    draftParts.month !== entryParts.month &&
    draftParts.day === entryParts.day
  ) {
    return { reason: "Même jour du mois", score: 0.98 };
  }

  const dayOfMonthDifference = Math.abs(draftParts.day - entryParts.day);
  if (draftParts.month !== entryParts.month && dayOfMonthDifference <= 2) {
    return { reason: "Échéance mensuelle à quelques jours près", score: 0.78 };
  }

  const draftTimestamp = Date.UTC(
    draftParts.year,
    draftParts.month - 1,
    draftParts.day,
  );
  const entryTimestamp = Date.UTC(
    entryParts.year,
    entryParts.month - 1,
    entryParts.day,
  );
  const dayDifference = Math.round(
    Math.abs(draftTimestamp - entryTimestamp) / 86_400_000,
  );
  if (dayDifference > 0 && dayDifference % 7 === 0) {
    return { reason: "Même jour de la semaine", score: 0.88 };
  }

  return { reason: "Pas de récurrence calendaire nette", score: 0 };
}

function parseIsoDateParts(
  value: string | undefined,
): { day: number; month: number; year: number } | undefined {
  if (!value) {
    return undefined;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return undefined;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const timestamp = Date.UTC(year, month - 1, day);
  const parsed = new Date(timestamp);
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() + 1 !== month ||
    parsed.getUTCDate() !== day
  ) {
    return undefined;
  }
  return { day, month, year };
}

function beneficiaryScore(
  draft: ImportedTransactionDraft,
  entry: ClassificationMemoryEntry,
): number {
  const draftBeneficiary = draft.beneficiary
    ? normalizeLabel(draft.beneficiary)
    : "";
  const entryBeneficiary = entry.beneficiary
    ? normalizeLabel(entry.beneficiary)
    : normalizeLabel(entry.classification.normalizedBeneficiary ?? "");

  if (!entryBeneficiary) {
    return 0;
  }

  if (draftBeneficiary) {
    return tokenDiceSimilarity(draftBeneficiary, entryBeneficiary);
  }

  if (containsAllTokens(draft.description, entryBeneficiary)) {
    return 0.88;
  }

  const normalizedDraftDescription = normalizeDescription(draft.description);
  const normalizedEntryDescription = normalizeDescription(entry.description);
  if (
    normalizedEntryDescription &&
    normalizedDraftDescription.includes(entryBeneficiary)
  ) {
    return 0.78;
  }

  return 0;
}

function referenceScore(
  draft: ImportedTransactionDraft,
  entry: ClassificationMemoryEntry,
): number | undefined {
  const draftReferences = new Set(
    [
      draft.bankReference,
      draft.recurringReference,
      ...extractExplicitReferences(draft.description),
    ].filter(Boolean),
  );
  const entryReferences = new Set(
    [
      entry.bankReference,
      entry.recurringReference,
      ...extractExplicitReferences(entry.description),
    ].filter(Boolean),
  );

  if (draftReferences.size === 0 && entryReferences.size === 0) {
    return undefined;
  }

  for (const reference of draftReferences) {
    if (entryReferences.has(reference)) {
      return 1;
    }
  }

  return 0;
}

function repeatedConfirmationBoost(confirmationCount: number): number {
  if (confirmationCount < 2) {
    return 0;
  }

  return Math.min(0.08, Math.log2(confirmationCount) * 0.025);
}

function weightedAverage(components: SimilarityComponent[]): number {
  const activeComponents = components.filter(
    (component) => component.weight > 0,
  );
  const totalWeight = activeComponents.reduce(
    (sum, component) => sum + component.weight,
    0,
  );

  if (totalWeight === 0) {
    return 0;
  }

  return (
    activeComponents.reduce(
      (sum, component) => sum + component.score * component.weight,
      0,
    ) / totalWeight
  );
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function roundConfidence(value: number): number {
  return Math.round(value * 1000) / 1000;
}
