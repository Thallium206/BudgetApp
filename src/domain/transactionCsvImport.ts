import { parseImportedTags } from "./importClassification";
import { normalizeLabel } from "./textNormalization";
import type {
  InitialBalanceProposal,
  ParsedImportTransaction,
  SpreadsheetImportAnalysis,
} from "./transactionImport";

const HEADER_ALIASES = {
  account: ["compte", "account", "nom du compte", "numero de compte"],
  amount: ["montant", "amount", "transaction amount"],
  category: ["categorie", "category"],
  date: [
    "date",
    "date operation",
    "date transaction",
    "date comptable",
    "booking date",
  ],
  description: [
    "description",
    "libelle",
    "libelles",
    "details",
    "details du mouvement",
    "communication",
    "message",
  ],
  reference: [
    "extrait",
    "reference",
    "reference bancaire",
    "id transaction",
    "numero de mouvement",
  ],
} as const;

export interface CsvColumnMapping {
  accountIndex?: number;
  amountIndex: number;
  categoryIndex?: number;
  subcategoryIndex?: number;
  tagsIndex?: number;
  dateIndex: number;
  descriptionIndex: number;
  referenceIndex?: number;
}

export interface CsvImportInspection {
  delimiter: string;
  headerRowIndex: number;
  headers: string[];
  mapping: CsvColumnMapping;
  sampleRows: string[][];
}

export function inspectCsvImport(
  data: ArrayBuffer | Uint8Array,
): CsvImportInspection {
  const bytes =
    data instanceof Uint8Array
      ? new Uint8Array(data)
      : new Uint8Array(data.slice(0));
  const text = decodeCsvBytes(bytes);
  const delimiter = detectDelimiter(text);
  const rows = parseDelimitedRows(text, delimiter);
  const headerRowIndex = findCsvHeaderRowIndex(rows);
  if (headerRowIndex < 0) {
    throw new Error("Le fichier CSV est vide.");
  }

  const headers = rows[headerRowIndex].map((header, index) => {
    const trimmed = header.replace(/^\uFEFF/, "").trim();
    return trimmed || `Colonne ${index + 1}`;
  });
  const sampleRows = rows
    .slice(headerRowIndex + 1)
    .filter((row) => row.some((value) => value.trim()))
    .slice(0, 5)
    .map((row) => headers.map((_, index) => row[index] ?? ""));
  const mapping = proposeCsvColumnMapping(headers, sampleRows);

  return {
    delimiter,
    headerRowIndex,
    headers,
    mapping,
    sampleRows,
  };
}

export async function analyzeCsvImport(
  data: ArrayBuffer | Uint8Array,
  source = "Transactions.csv",
  fallbackAccountId = "Keytrade",
  confirmedMapping?: CsvColumnMapping,
): Promise<SpreadsheetImportAnalysis> {
  const bytes =
    data instanceof Uint8Array
      ? new Uint8Array(data)
      : new Uint8Array(data.slice(0));
  const text = decodeCsvBytes(bytes);
  const inspection = inspectCsvImport(bytes);
  const rows = parseDelimitedRows(text, inspection.delimiter);
  const headerRowIndex = inspection.headerRowIndex;
  if (headerRowIndex < 0) {
    return emptyCsvAnalysis(source);
  }
  const mapping = confirmedMapping ?? inspection.mapping;
  validateCsvColumnMapping(mapping, inspection.headers.length);

  const transactions: ParsedImportTransaction[] = [];
  const categoryLabels = new Map<string, string>();
  for (
    let rowIndex = headerRowIndex + 1;
    rowIndex < rows.length;
    rowIndex += 1
  ) {
    if (
      rows[rowIndex].length === 1 &&
      /^\[.+\]$/.test(rows[rowIndex][0].trim())
    )
      break;
    const row = rows[rowIndex];
    const date = parseCsvDate(row[mapping.dateIndex] ?? "");
    const description = (row[mapping.descriptionIndex] ?? "").trim();
    const amountCents = parseCsvAmountCents(row[mapping.amountIndex] ?? "");
    const accountId =
      (mapping.accountIndex === undefined
        ? ""
        : row[mapping.accountIndex]?.trim()) || fallbackAccountId;
    if (!date || !description || amountCents === undefined || !accountId) {
      continue;
    }
    const importedCategory =
      mapping.categoryIndex === undefined
        ? ""
        : (row[mapping.categoryIndex]?.trim() ?? "");
    if (importedCategory) {
      categoryLabels.set(normalizeLabel(importedCategory), importedCategory);
    }
    const rowNumber = rowIndex + 1;
    const periodKey = date.slice(0, 7);
    const bankReference =
      mapping.referenceIndex === undefined
        ? undefined
        : row[mapping.referenceIndex]?.trim() || undefined;
    transactions.push({
      accountId,
      amountCents,
      bankReference,
      date,
      description,
      id: makeCsvImportId(source, bankReference, rowNumber),
      importedCategory: importedCategory || undefined,
      importedSubcategory:
        mapping.subcategoryIndex === undefined
          ? undefined
          : row[mapping.subcategoryIndex]?.trim(),
      importedTags:
        mapping.tagsIndex === undefined
          ? undefined
          : parseImportedTags(row[mapping.tagsIndex] ?? ""),
      originalBankLabel: description,
      source,
      sourcePeriodIndex: Number(periodKey.replace("-", "")),
      sourcePeriodKey: periodKey,
      sourcePeriodLabel: periodKey,
      sourceRowNumber: rowNumber,
      sourceSheet: "CSV",
    });
  }

  const accountIds = [
    ...new Set(transactions.map((transaction) => transaction.accountId)),
  ];
  const initialBalanceProposals: InitialBalanceProposal[] = accountIds.map(
    (accountId) => ({
      accountId,
      amountCents: 0,
      confidence: "fallback",
      explanation:
        "Le fichier CSV ne contient pas de solde initial. Le solde déjà enregistré sera conservé lors d’un ajout.",
    }),
  );

  return {
    accountBalanceChecks: [],
    categoryLabels: [...categoryLabels.values()].sort((left, right) =>
      left.localeCompare(right, "fr-BE"),
    ),
    initialBalanceProposals,
    skippedSheets: [],
    source,
    transactions,
  };
}

function emptyCsvAnalysis(source: string): SpreadsheetImportAnalysis {
  return {
    accountBalanceChecks: [],
    categoryLabels: [],
    initialBalanceProposals: [],
    skippedSheets: [],
    source,
    transactions: [],
  };
}

function decodeCsvBytes(bytes: Uint8Array): string {
  const utf8 = new TextDecoder("utf-8").decode(bytes);
  const decoded =
    utf8.includes("\uFFFD") && typeof TextDecoder !== "undefined"
      ? new TextDecoder("windows-1252").decode(bytes)
      : utf8;
  return decoded.replace(/^\uFEFF/, "");
}

function detectDelimiter(text: string): string {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const candidates = [";", "\t", ","];
  return (
    candidates
      .map((delimiter) => ({
        delimiter,
        count: countUnquotedCharacters(firstLine, delimiter),
      }))
      .sort((left, right) => right.count - left.count)[0]?.delimiter ?? ";"
  );
}

function countUnquotedCharacters(value: string, character: string): number {
  let count = 0;
  let quoted = false;
  for (let index = 0; index < value.length; index += 1) {
    if (value[index] === '"') {
      if (quoted && value[index + 1] === '"') {
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (!quoted && value[index] === character) {
      count += 1;
    }
  }
  return count;
}

function parseDelimitedRows(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let value = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (character === '"') {
      if (quoted && text[index + 1] === '"') {
        value += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (!quoted && character === delimiter) {
      row.push(value);
      value = "";
    } else if (!quoted && (character === "\n" || character === "\r")) {
      if (character === "\r" && text[index + 1] === "\n") {
        index += 1;
      }
      row.push(value);
      rows.push(row);
      row = [];
      value = "";
    } else {
      value += character;
    }
  }
  if (value || row.length > 0) {
    row.push(value);
    rows.push(row);
  }
  return rows;
}

function findCsvHeaderRowIndex(rows: string[][]): number {
  const section = rows.findIndex(
    (row) => row.length === 1 && row[0].trim() === "[Transactions]",
  );
  if (section >= 0) return section + 1;
  const nonEmptyRows = rows
    .slice(0, 20)
    .map((row, index) => ({ index, row }))
    .filter(({ row }) => row.some((value) => value.trim()));
  if (nonEmptyRows.length === 0) {
    return -1;
  }
  const scoredRows = nonEmptyRows.map(({ index, row }) => ({
    index,
    score: row.reduce(
      (score, value) =>
        score +
        Object.values(HEADER_ALIASES).filter((aliases) =>
          aliases.some((alias) => headerMatchScore(value, alias) === 100),
        ).length,
      0,
    ),
  }));
  const best = scoredRows.sort((left, right) => right.score - left.score)[0];
  return best.score > 0 ? best.index : nonEmptyRows[0].index;
}

function proposeCsvColumnMapping(
  headers: string[],
  sampleRows: string[][],
): CsvColumnMapping {
  const usedIndexes = new Set<number>();
  const pick = (
    field: keyof typeof HEADER_ALIASES,
    valueScore: (values: string[]) => number = () => 0,
  ): number | undefined => {
    if (field === "amount") {
      const euros = headers.findIndex((h) =>
        ["montant eur", "amount eur"].includes(normalizeCsvHeader(h)),
      );
      if (euros >= 0) {
        usedIndexes.add(euros);
        return euros;
      }
    }
    const candidates = headers
      .map((header, index) => ({
        index,
        score:
          Math.max(
            ...HEADER_ALIASES[field].map((alias) =>
              headerMatchScore(header, alias),
            ),
          ) + valueScore(sampleRows.map((row) => row[index] ?? "")),
      }))
      .filter((candidate) => !usedIndexes.has(candidate.index))
      .sort((left, right) => right.score - left.score);
    const candidate = candidates[0];
    if (!candidate || candidate.score < 25) {
      return undefined;
    }
    usedIndexes.add(candidate.index);
    return candidate.index;
  };

  const dateIndex = pick("date", dateColumnScore);
  const amountIndex = pick("amount", amountColumnScore);
  const descriptionIndex = pick("description", descriptionColumnScore);
  const accountIndex = pick("account", accountColumnScore);
  const referenceIndex = pick("reference");
  const categoryIndex = pick("category");

  return {
    accountIndex,
    amountIndex: amountIndex ?? -1,
    categoryIndex,
    dateIndex: dateIndex ?? -1,
    descriptionIndex: descriptionIndex ?? -1,
    referenceIndex,
    subcategoryIndex: optionalColumn(headers, [
      "sous categorie",
      "subcategory",
      "sub category",
    ]),
    tagsIndex: optionalColumn(headers, ["tags", "tag", "etiquettes"]),
  };
}

function headerMatchScore(header: string, alias: string): number {
  const normalizedHeader = normalizeCsvHeader(header);
  const normalizedAlias = normalizeCsvHeader(alias);
  if (!normalizedHeader || !normalizedAlias) {
    return 0;
  }
  if (normalizedHeader === normalizedAlias) {
    return 100;
  }
  if (
    normalizedAlias.length >= 5 &&
    (normalizedHeader.includes(normalizedAlias) ||
      (normalizedHeader.length >= 5 &&
        normalizedAlias.includes(normalizedHeader)))
  ) {
    return 70;
  }
  return 0;
}

function validValueRatio(
  values: string[],
  predicate: (value: string) => boolean,
): number {
  const populated = values.filter((value) => value.trim());
  if (populated.length === 0) {
    return 0;
  }
  return populated.filter(predicate).length / populated.length;
}

function dateColumnScore(values: string[]): number {
  return Math.round(
    validValueRatio(values, (value) => Boolean(parseCsvDate(value))) * 45,
  );
}

function amountColumnScore(values: string[]): number {
  return Math.round(
    validValueRatio(
      values,
      (value) => parseCsvAmountCents(value) !== undefined,
    ) * 35,
  );
}

function descriptionColumnScore(values: string[]): number {
  const populated = values.filter((value) => value.trim());
  if (populated.length === 0) {
    return 0;
  }
  const averageLength =
    populated.reduce((sum, value) => sum + value.trim().length, 0) /
    populated.length;
  return averageLength >= 12 ? 25 : averageLength >= 5 ? 10 : 0;
}

function accountColumnScore(values: string[]): number {
  return Math.round(
    validValueRatio(values, (value) =>
      /[A-Z]{2}\s*\d{2}(?:\s*\d{4}){2,}/i.test(value),
    ) * 30,
  );
}

function validateCsvColumnMapping(
  mapping: CsvColumnMapping,
  columnCount: number,
): void {
  const requiredIndexes = [
    mapping.dateIndex,
    mapping.descriptionIndex,
    mapping.amountIndex,
  ];
  if (
    requiredIndexes.some(
      (index) => !Number.isInteger(index) || index < 0 || index >= columnCount,
    )
  ) {
    throw new Error(
      "Les colonnes Date, Description et Montant doivent être associées.",
    );
  }
  const assignedIndexes = [
    ...requiredIndexes,
    mapping.accountIndex,
    mapping.categoryIndex,
    mapping.referenceIndex,
  ].filter((index): index is number => index !== undefined);
  if (new Set(assignedIndexes).size !== assignedIndexes.length) {
    throw new Error(
      "Une colonne CSV ne peut être associée qu’à un seul champ.",
    );
  }
}

function normalizeCsvHeader(value: string): string {
  return normalizeLabel(value.replace(/^\uFEFF/, ""));
}

function parseCsvDate(value: string): string | undefined {
  const trimmed = value.trim();
  const localMatch = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2}|\d{4})$/.exec(
    trimmed,
  );
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(trimmed);
  const localYear = localMatch?.[3];
  const year = localYear
    ? Number(localYear) + (localYear.length === 2 ? 2000 : 0)
    : Number(isoMatch?.[1]);
  const month = Number(localMatch?.[2] ?? isoMatch?.[2]);
  const day = Number(localMatch?.[1] ?? isoMatch?.[3]);
  if (!year || month < 1 || month > 12 || day < 1 || day > 31) {
    return undefined;
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return undefined;
  }
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function parseCsvAmountCents(value: string): number | undefined {
  const compact = value
    .trim()
    .replace(/\s|\u00A0/g, "")
    .replace(/[€$£]/g, "");
  if (!compact) {
    return undefined;
  }
  const decimalSeparator =
    compact.includes(",") && compact.includes(".")
      ? compact.lastIndexOf(",") > compact.lastIndexOf(".")
        ? ","
        : "."
      : compact.includes(",")
        ? ","
        : ".";
  const thousandsSeparator = decimalSeparator === "," ? "." : ",";
  const normalized = compact
    .replace(new RegExp(`\\${thousandsSeparator}`, "g"), "")
    .replace(decimalSeparator, ".");
  const amount = Number(normalized);
  return Number.isFinite(amount) ? Math.round(amount * 100) : undefined;
}

function makeCsvImportId(
  source: string,
  bankReference: string | undefined,
  rowNumber: number,
): string {
  const sourceKey =
    source
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "csv";
  const referenceKey = bankReference
    ?.replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `csv-${sourceKey}-${referenceKey || `row-${rowNumber}`}`;
}

function optionalColumn(
  headers: string[],
  aliases: string[],
): number | undefined {
  const index = headers.findIndex((h) =>
    aliases.includes(normalizeCsvHeader(h)),
  );
  return index < 0 ? undefined : index;
}
