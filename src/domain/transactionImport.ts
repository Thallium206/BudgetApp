import {
  ensureImportClassification,
  parseImportedTags,
} from "./importClassification";
import {
  createCategoryId,
  type AccountBalanceCheck,
  type BudgetTransaction,
  type CategoryDefinition,
} from "./budgetModel";
import { normalizeDescription, normalizeLabel } from "./textNormalization";

export interface ParsedImportTransaction {
  accountId: string;
  amountCents: number;
  bankReference?: string;
  date: string;
  description: string;
  id: string;
  importedCategory?: string;
  importedSubcategory?: string;
  importedTags?: string[];
  originalBankLabel?: string;
  source: string;
  sourcePeriodIndex: number;
  sourcePeriodKey: string;
  sourcePeriodLabel: string;
  sourceRowNumber: number;
  sourceSheet: string;
}

export interface InitialBalanceProposal {
  accountId: string;
  amountCents: number;
  confidence: "explicit" | "derived" | "fallback";
  explanation: string;
  sourceRowNumber?: number;
  sourceSheet?: string;
}

export interface SkippedImportSheet {
  name: string;
  reason: "no_transaction_table" | "account_column_missing";
}

export interface SpreadsheetImportAnalysis {
  accountBalanceChecks: AccountBalanceCheck[];
  categoryLabels: string[];
  initialBalanceProposals: InitialBalanceProposal[];
  skippedSheets: SkippedImportSheet[];
  source: string;
  transactions: ParsedImportTransaction[];
}

export interface MaterializedSpreadsheetImport {
  categories: CategoryDefinition[];
  transactions: BudgetTransaction[];
}

export type DuplicateMatchKind = "exact" | "same_date_and_amount";

export interface DuplicateMatch {
  existingTransactionId: string;
  kind: DuplicateMatchKind;
}

export function resolveImportedAccountIds(
  analysis: SpreadsheetImportAnalysis,
  accountNumbers: Record<string, string>,
): SpreadsheetImportAnalysis {
  const accountNameByIdentifier = new Map<string, string>();
  for (const [accountId, accountNumber] of Object.entries(accountNumbers)) {
    const normalizedNumber = normalizeAccountIdentifier(accountNumber);
    if (normalizedNumber) {
      accountNameByIdentifier.set(normalizedNumber, accountId);
    }
  }

  const resolveAccountId = (accountId: string) =>
    accountNameByIdentifier.get(normalizeAccountIdentifier(accountId)) ??
    accountId;

  return {
    ...analysis,
    accountBalanceChecks: analysis.accountBalanceChecks.map((check) => ({
      ...check,
      accountId: resolveAccountId(check.accountId),
    })),
    initialBalanceProposals: analysis.initialBalanceProposals.map(
      (proposal) => ({
        ...proposal,
        accountId: resolveAccountId(proposal.accountId),
      }),
    ),
    transactions: analysis.transactions.map((transaction) => ({
      ...transaction,
      accountId: resolveAccountId(transaction.accountId),
    })),
  };
}

export function reassignImportedAccountId(
  analysis: SpreadsheetImportAnalysis,
  sourceAccountId: string,
  targetAccountId: string,
): SpreadsheetImportAnalysis {
  const trimmedTarget = targetAccountId.trim();
  if (!trimmedTarget || sourceAccountId === trimmedTarget) {
    return analysis;
  }
  const replaceAccountId = (accountId: string) =>
    accountId === sourceAccountId ? trimmedTarget : accountId;

  return {
    ...analysis,
    accountBalanceChecks: analysis.accountBalanceChecks.map((check) => ({
      ...check,
      accountId: replaceAccountId(check.accountId),
    })),
    initialBalanceProposals: analysis.initialBalanceProposals.map(
      (proposal) => ({
        ...proposal,
        accountId: replaceAccountId(proposal.accountId),
      }),
    ),
    transactions: analysis.transactions.map((transaction) => ({
      ...transaction,
      accountId: replaceAccountId(transaction.accountId),
    })),
  };
}

export function normalizeAccountIdentifier(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

const HEADER_ALIASES = {
  account: ["compte", "account", "account name", "nom du compte"],
  amount: ["montant", "amount", "valeur", "value"],
  category: ["categorie", "category"],
  date: ["date", "date operation", "date transaction"],
  description: ["description", "libelle", "details", "communication"],
  originalBankLabel: [
    "libelle bancaire original",
    "original bank label",
    "libelle original",
  ],
} as const;

interface HeaderMapping {
  accountIndex: number;
  amountIndex: number;
  categoryIndex?: number;
  subcategoryIndex?: number;
  tagsIndex?: number;
  dateIndex: number;
  descriptionIndex: number;
  headerRowIndex: number;
  originalBankLabelIndex?: number;
}

interface OpeningRow {
  accountId: string;
  amountCents: number;
  date: string;
  periodIndex: number;
  periodKey: string;
  periodLabel: string;
  rowNumber: number;
  sheetName: string;
}

export async function analyzeXlsxImport(
  data: ArrayBuffer | Uint8Array,
  source = "Import.xlsx",
): Promise<SpreadsheetImportAnalysis> {
  const XLSX = await import("xlsx");
  const workbook = XLSX.read(data, {
    cellDates: true,
    dense: true,
    type: "array",
  });
  const transactions: ParsedImportTransaction[] = [];
  const openingRows: OpeningRow[] = [];
  const skippedSheets: SkippedImportSheet[] = [];
  const categoryLabels = new Map<string, string>();
  let periodIndex = 0;

  for (const sheetName of workbook.SheetNames) {
    if (
      ["RawData", "Metadata", "Transactions"].every((name) =>
        workbook.SheetNames.includes(name),
      ) &&
      sheetName !== "Transactions"
    )
      continue;
    const sheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      defval: undefined,
      header: 1,
      raw: true,
    });
    const mappingResult = findHeaderMapping(rows);
    if (!mappingResult.mapping) {
      skippedSheets.push({
        name: sheetName,
        reason: mappingResult.hasTransactionHeaders
          ? "account_column_missing"
          : "no_transaction_table",
      });
      continue;
    }

    const mapping = mappingResult.mapping;
    const periodLabel = sheetName;
    const periodKey = periodKeyFromSheetName(sheetName, periodIndex);
    for (
      let rowIndex = mapping.headerRowIndex + 1;
      rowIndex < rows.length;
      rowIndex += 1
    ) {
      const row = rows[rowIndex];
      const description = cellText(row[mapping.descriptionIndex]);
      const originalBankLabel =
        mapping.originalBankLabelIndex === undefined
          ? description
          : cellText(row[mapping.originalBankLabelIndex]) || description;
      const accountId = cellText(row[mapping.accountIndex]);
      const amountCents = parseAmountCents(row[mapping.amountIndex]);
      const date = parseDate(row[mapping.dateIndex]);
      const importedCategory =
        mapping.categoryIndex === undefined
          ? ""
          : cellText(row[mapping.categoryIndex]);

      if (!description || !accountId || amountCents === undefined || !date) {
        continue;
      }

      const rowNumber = rowIndex + 1;
      if (isOpeningBalanceRow(description, importedCategory)) {
        openingRows.push({
          accountId,
          amountCents,
          date,
          periodIndex,
          periodKey,
          periodLabel,
          rowNumber,
          sheetName,
        });
        continue;
      }

      if (importedCategory) {
        categoryLabels.set(
          normalizeLabel(importedCategory),
          importedCategory.trim(),
        );
      }
      transactions.push({
        accountId,
        amountCents,
        date,
        description,
        id: makeImportId(source, sheetName, rowNumber),
        importedCategory: importedCategory || undefined,
        importedSubcategory:
          mapping.subcategoryIndex === undefined
            ? undefined
            : cellText(row[mapping.subcategoryIndex]),
        importedTags:
          mapping.tagsIndex === undefined
            ? undefined
            : parseImportedTags(cellText(row[mapping.tagsIndex])),
        originalBankLabel,
        source,
        sourcePeriodIndex: periodIndex,
        sourcePeriodKey: periodKey,
        sourcePeriodLabel: periodLabel,
        sourceRowNumber: rowNumber,
        sourceSheet: sheetName,
      });
    }
    periodIndex += 1;
  }

  const accountBalanceChecks = buildBalanceChecks(
    source,
    openingRows,
    transactions,
  );
  const initialBalanceProposals = buildInitialBalanceProposals(
    openingRows,
    transactions,
  );
  return {
    accountBalanceChecks,
    categoryLabels: [...categoryLabels.values()].sort((left, right) =>
      left.localeCompare(right, "fr-BE"),
    ),
    initialBalanceProposals,
    skippedSheets,
    source,
    transactions,
  };
}

export function findDuplicateMatches(
  importedTransactions: ParsedImportTransaction[],
  existingTransactions: BudgetTransaction[],
): Map<string, DuplicateMatch> {
  const existingByDateAndAmount = new Map<string, BudgetTransaction[]>();
  for (const transaction of existingTransactions) {
    const key = duplicateKey(
      transaction.accountId,
      transaction.date,
      transaction.amountCents,
    );
    existingByDateAndAmount.set(key, [
      ...(existingByDateAndAmount.get(key) ?? []),
      transaction,
    ]);
  }

  const matches = new Map<string, DuplicateMatch>();
  const usedExistingIds = new Set<string>();
  for (const imported of importedTransactions) {
    const candidates =
      existingByDateAndAmount
        .get(
          duplicateKey(imported.accountId, imported.date, imported.amountCents),
        )
        ?.filter((candidate) => !usedExistingIds.has(candidate.id)) ?? [];
    if (candidates.length === 0) {
      continue;
    }
    const exact = candidates.find(
      (candidate) =>
        normalizeDescription(candidate.description) ===
        normalizeDescription(imported.description),
    );
    const match = exact ?? candidates[0];
    matches.set(imported.id, {
      existingTransactionId: match.id,
      kind: exact ? "exact" : "same_date_and_amount",
    });
    usedExistingIds.add(match.id);
  }
  return matches;
}

export function materializeSpreadsheetImport(
  analysis: SpreadsheetImportAnalysis,
  existingCategories: CategoryDefinition[],
  existingTransactions: BudgetTransaction[] = [],
): MaterializedSpreadsheetImport {
  let categories: CategoryDefinition[] = existingCategories.map((category) => ({
    ...category,
    customFields: category.customFields?.map((field) => ({ ...field })),
    subcategories: category.subcategories.map((subcategory) => ({
      ...subcategory,
    })),
  }));
  const categoryIdByLabel = new Map(
    categories.map((category) => [normalizeLabel(category.name), category.id]),
  );
  const reusableTransactions =
    buildReusableTransactionQueues(existingTransactions);
  const unmatchedCategoryLabels = new Set<string>();
  let hasUncategorizedTransaction = false;
  for (const transaction of analysis.transactions) {
    if (takeReusableTransaction(reusableTransactions, transaction)) {
      continue;
    }
    if (transaction.importedCategory) {
      unmatchedCategoryLabels.add(transaction.importedCategory);
    } else {
      hasUncategorizedTransaction = true;
    }
  }
  const uncategorizedLabel = "À classer";
  const requiredLabels = [
    ...unmatchedCategoryLabels,
    ...(hasUncategorizedTransaction ? [uncategorizedLabel] : []),
  ];
  for (const label of requiredLabels) {
    const key = normalizeLabel(label);
    if (!key || categoryIdByLabel.has(key)) {
      continue;
    }
    const id = uniqueCategoryId(createCategoryId(label), categories);
    categories.push({
      archived: false,
      balanceAlertEnabled: false,
      color: categoryColor(key),
      customFields: [],
      id,
      name: label,
      subcategories: [],
    });
    categoryIdByLabel.set(key, id);
  }
  const uncategorizedId =
    categoryIdByLabel.get(normalizeLabel(uncategorizedLabel)) ?? "a-classer";
  for (const row of analysis.transactions)
    if (row.importedSubcategory !== undefined && row.importedCategory)
      categories = ensureImportClassification(categories, {
        category: row.importedCategory,
        subcategory: row.importedSubcategory,
      });
  const reusableForMaterialization =
    buildReusableTransactionQueues(existingTransactions);
  const transactions = analysis.transactions.map<BudgetTransaction>(
    (transaction) => {
      const reusable = takeReusableTransaction(
        reusableForMaterialization,
        transaction,
      );
      return {
        accountId: transaction.accountId,
        amountCents: transaction.amountCents,
        beneficiary: reusable?.beneficiary,
        categoryId:
          reusable?.categoryId ??
          categoryIdByLabel.get(
            normalizeLabel(transaction.importedCategory ?? ""),
          ) ??
          uncategorizedId,
        customFields: reusable?.customFields
          ? { ...reusable.customFields }
          : undefined,
        date: transaction.date,
        description: transaction.description,
        id: reusable?.id ?? transaction.id,
        originalBankLabel:
          reusable?.originalBankLabel ??
          transaction.originalBankLabel ??
          transaction.description,
        source: transaction.source,
        sourcePeriodIndex: transaction.sourcePeriodIndex,
        sourcePeriodKey: transaction.sourcePeriodKey,
        sourcePeriodLabel: transaction.sourcePeriodLabel,
        sourceRowNumber: transaction.sourceRowNumber,
        sourceSheet: transaction.sourceSheet,
        subcategoryId:
          transaction.importedSubcategory !== undefined
            ? categories
                .find(
                  (c) =>
                    normalizeLabel(c.name) ===
                    normalizeLabel(
                      transaction.importedCategory || uncategorizedLabel,
                    ),
                )
                ?.subcategories.find(
                  (s) =>
                    normalizeLabel(s.name) ===
                    normalizeLabel(transaction.importedSubcategory || ""),
                )?.id
            : reusable?.subcategoryId,
        tags:
          transaction.importedTags !== undefined
            ? [...transaction.importedTags]
            : reusable
              ? [...reusable.tags]
              : [],
      };
    },
  );
  return { categories, transactions };
}

function buildReusableTransactionQueues(
  transactions: BudgetTransaction[],
): Map<string, BudgetTransaction[]> {
  const queues = new Map<string, BudgetTransaction[]>();
  for (const transaction of transactions) {
    const key = reusableTransactionKey(transaction);
    queues.set(key, [...(queues.get(key) ?? []), transaction]);
  }
  return queues;
}

function takeReusableTransaction(
  queues: Map<string, BudgetTransaction[]>,
  transaction: Pick<
    BudgetTransaction,
    "accountId" | "amountCents" | "date" | "description"
  >,
): BudgetTransaction | undefined {
  const queue = queues.get(reusableTransactionKey(transaction));
  return queue?.shift();
}

function reusableTransactionKey(
  transaction: Pick<
    BudgetTransaction,
    "accountId" | "amountCents" | "date" | "description"
  >,
): string {
  return [
    normalizeLabel(transaction.accountId),
    transaction.date,
    transaction.amountCents,
    normalizeDescription(transaction.description),
  ].join("|");
}

function findHeaderMapping(rows: unknown[][]): {
  hasTransactionHeaders: boolean;
  mapping?: HeaderMapping;
} {
  for (let rowIndex = 0; rowIndex < Math.min(rows.length, 25); rowIndex += 1) {
    const headers = rows[rowIndex].map((value) =>
      normalizeHeader(cellText(value)),
    );
    const descriptionIndex = findHeaderIndex(
      headers,
      HEADER_ALIASES.description,
    );
    const eurosIndex = findHeaderIndex(headers, ["montant eur", "amount eur"]);
    const amountIndex =
      eurosIndex >= 0
        ? eurosIndex
        : findHeaderIndex(headers, HEADER_ALIASES.amount);
    const dateIndex = findHeaderIndex(headers, HEADER_ALIASES.date);
    const accountIndex = findHeaderIndex(headers, HEADER_ALIASES.account);
    const hasTransactionHeaders =
      descriptionIndex >= 0 && amountIndex >= 0 && dateIndex >= 0;
    if (!hasTransactionHeaders) {
      continue;
    }
    if (accountIndex < 0) {
      return { hasTransactionHeaders: true };
    }
    const categoryIndex = findHeaderIndex(headers, HEADER_ALIASES.category);
    const originalBankLabelIndex = findHeaderIndex(
      headers,
      HEADER_ALIASES.originalBankLabel,
    );
    return {
      hasTransactionHeaders: true,
      mapping: {
        accountIndex,
        amountIndex,
        categoryIndex: categoryIndex >= 0 ? categoryIndex : undefined,
        subcategoryIndex: optionalColumn(headers, [
          "sous categorie",
          "subcategory",
          "sub category",
        ]),
        tagsIndex: optionalColumn(headers, ["tags", "tag", "etiquettes"]),
        dateIndex,
        descriptionIndex,
        headerRowIndex: rowIndex,
        originalBankLabelIndex:
          originalBankLabelIndex >= 0 ? originalBankLabelIndex : undefined,
      },
    };
  }
  return { hasTransactionHeaders: false };
}

function findHeaderIndex(
  headers: string[],
  aliases: readonly string[],
): number {
  const normalizedAliases = aliases.map(normalizeHeader);
  return headers.findIndex((header) => normalizedAliases.includes(header));
}

function normalizeHeader(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("fr-BE")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function cellText(value: unknown): string {
  return typeof value === "string" || typeof value === "number"
    ? String(value).trim()
    : "";
}

function parseAmountCents(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.round(value * 100);
  }
  if (typeof value !== "string") {
    return undefined;
  }
  const compact = value.replace(/\s|€|EUR/gi, "").trim();
  if (!compact) {
    return undefined;
  }
  const decimalSeparator =
    compact.lastIndexOf(",") > compact.lastIndexOf(".") ? "," : ".";
  const normalized = compact
    .replace(decimalSeparator === "," ? /\./g : /,/g, "")
    .replace(decimalSeparator, ".");
  const amount = Number(normalized);
  return Number.isFinite(amount) ? Math.round(amount * 100) : undefined;
}

function parseDate(value: unknown): string | undefined {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return formatDateParts(
      value.getFullYear(),
      value.getMonth() + 1,
      value.getDate(),
    );
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    const excelEpoch = Date.UTC(1899, 11, 30);
    const parsed = new Date(excelEpoch + Math.round(value) * 86_400_000);
    return formatDateParts(
      parsed.getUTCFullYear(),
      parsed.getUTCMonth() + 1,
      parsed.getUTCDate(),
    );
  }
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(trimmed);
  if (isoMatch) {
    return formatDateParts(
      Number(isoMatch[1]),
      Number(isoMatch[2]),
      Number(isoMatch[3]),
    );
  }
  const localMatch = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2}|\d{4})$/.exec(
    trimmed,
  );
  if (!localMatch) {
    return undefined;
  }
  const year = Number(localMatch[3]) + (localMatch[3].length === 2 ? 2000 : 0);
  return formatDateParts(year, Number(localMatch[2]), Number(localMatch[1]));
}

function formatDateParts(
  year: number,
  month: number,
  day: number,
): string | undefined {
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return undefined;
  }
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function isOpeningBalanceRow(description: string, category: string): boolean {
  if (normalizeLabel(category) === "debut") {
    return true;
  }
  return /^(argent )?(depart|debut)$/.test(normalizeLabel(description));
}

function buildBalanceChecks(
  source: string,
  openingRows: OpeningRow[],
  transactions: ParsedImportTransaction[],
): AccountBalanceCheck[] {
  return openingRows.map((opening) => {
    const periodTransactions = transactions.filter(
      (transaction) =>
        transaction.sourcePeriodIndex === opening.periodIndex &&
        transaction.accountId === opening.accountId,
    );
    const closingBalanceCents =
      opening.amountCents +
      periodTransactions.reduce(
        (sum, transaction) => sum + transaction.amountCents,
        0,
      );
    const closingSourceRowNumber = periodTransactions.reduce(
      (lastRow, transaction) => Math.max(lastRow, transaction.sourceRowNumber),
      opening.rowNumber,
    );
    return {
      accountId: opening.accountId,
      balanceCents: opening.amountCents,
      closingBalanceCents,
      closingBalanceSourceRowNumber: closingSourceRowNumber,
      date: opening.date,
      id: `balance-${fnv1a(`${source}|${opening.sheetName}|${opening.rowNumber}`)}`,
      source,
      sourcePeriodIndex: opening.periodIndex,
      sourcePeriodKey: opening.periodKey,
      sourcePeriodLabel: opening.periodLabel,
      sourceRowNumber: opening.rowNumber,
      sourceSheet: opening.sheetName,
    };
  });
}

function buildInitialBalanceProposals(
  openingRows: OpeningRow[],
  transactions: ParsedImportTransaction[],
): InitialBalanceProposal[] {
  const accounts = new Set(
    transactions.map((transaction) => transaction.accountId),
  );
  for (const opening of openingRows) {
    accounts.add(opening.accountId);
  }
  return [...accounts]
    .map((accountId): InitialBalanceProposal => {
      const firstOpening = openingRows
        .filter((opening) => opening.accountId === accountId)
        .sort(
          (left, right) =>
            left.periodIndex - right.periodIndex ||
            left.rowNumber - right.rowNumber,
        )[0];
      if (!firstOpening) {
        return {
          accountId,
          amountCents: 0,
          confidence: "fallback",
          explanation:
            "Aucun solde initial détecté : proposition neutre à confirmer.",
        };
      }
      const earlierMovements = transactions
        .filter(
          (transaction) =>
            transaction.accountId === accountId &&
            transaction.sourcePeriodIndex < firstOpening.periodIndex,
        )
        .reduce((sum, transaction) => sum + transaction.amountCents, 0);
      const amountCents = firstOpening.amountCents - earlierMovements;
      const isExplicitAtDocumentStart = earlierMovements === 0;
      return {
        accountId,
        amountCents,
        confidence: isExplicitAtDocumentStart ? "explicit" : "derived",
        explanation: isExplicitAtDocumentStart
          ? `Montant initial lu dans ${firstOpening.sheetName}, ligne ${firstOpening.rowNumber}.`
          : `Montant initial recalculé depuis ${firstOpening.sheetName}, ligne ${firstOpening.rowNumber}, et les mouvements antérieurs.`,
        sourceRowNumber: firstOpening.rowNumber,
        sourceSheet: firstOpening.sheetName,
      };
    })
    .sort((left, right) =>
      left.accountId.localeCompare(right.accountId, "fr-BE"),
    );
}

function periodKeyFromSheetName(
  sheetName: string,
  fallbackIndex: number,
): string {
  const months: Record<string, string> = {
    aout: "08",
    avril: "04",
    decembre: "12",
    fevrier: "02",
    janvier: "01",
    juillet: "07",
    juin: "06",
    mai: "05",
    mars: "03",
    novembre: "11",
    octobre: "10",
    septembre: "09",
  };
  const normalizedName = normalizeHeader(sheetName);
  const year = /\b(20\d{2})\b/.exec(normalizedName)?.[1];
  const month = Object.entries(months).find(([label]) =>
    normalizedName.includes(label),
  )?.[1];
  return year && month ? `${year}-${month}` : `periode-${fallbackIndex + 1}`;
}

function makeImportId(
  source: string,
  sheetName: string,
  rowNumber: number,
): string {
  return `import-${fnv1a(`${source}|${sheetName}|${rowNumber}`)}`;
}

function duplicateKey(
  accountId: string,
  date: string,
  amountCents: number,
): string {
  return `${normalizeLabel(accountId)}|${date}|${amountCents}`;
}

function fnv1a(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function uniqueCategoryId(
  baseId: string,
  categories: CategoryDefinition[],
): string {
  const existingIds = new Set(categories.map((category) => category.id));
  if (!existingIds.has(baseId)) {
    return baseId;
  }
  let suffix = 2;
  while (existingIds.has(`${baseId}-${suffix}`)) {
    suffix += 1;
  }
  return `${baseId}-${suffix}`;
}

function categoryColor(label: string): string {
  const palette = [
    "#3158a6",
    "#3f7d3a",
    "#a66b28",
    "#6e56a3",
    "#22768a",
    "#b45f4d",
    "#80723f",
    "#536d40",
  ];
  return palette[Number.parseInt(fnv1a(label).slice(-2), 16) % palette.length];
}

function optionalColumn(
  headers: string[],
  aliases: string[],
): number | undefined {
  const index = findHeaderIndex(headers, aliases);
  return index < 0 ? undefined : index;
}
