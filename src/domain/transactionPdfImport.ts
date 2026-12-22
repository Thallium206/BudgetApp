import type { TextItem } from "pdfjs-dist/types/src/display/api";
import type {
  InitialBalanceProposal,
  ParsedImportTransaction,
  SpreadsheetImportAnalysis,
} from "./transactionImport";

interface PositionedText {
  text: string;
  x: number;
  y: number;
}

interface PdfTextRow {
  pageNumber: number;
  text: string;
}

const LOCAL_DATE_PATTERN = /^(\d{2})\/(\d{2})\/(\d{4})\b/;
const AMOUNT_PATTERN = /([+-])\s*([\d\s.]+(?:,\d{1,2})?)\s*EUR\s*$/i;

export async function analyzePdfImport(
  data: ArrayBuffer | Uint8Array,
  source = "Transactions.pdf",
  accountId = "Keytrade",
): Promise<SpreadsheetImportAnalysis> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  if (typeof window !== "undefined") {
    const workerUrl = new URL(
      "pdfjs-dist/legacy/build/pdf.worker.min.mjs",
      import.meta.url,
    ).toString();
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  }

  const bytes =
    data instanceof Uint8Array
      ? new Uint8Array(data)
      : new Uint8Array(data.slice(0));
  const document = await pdfjs.getDocument({ data: bytes }).promise;
  const rows: PdfTextRow[] = [];

  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
    const page = await document.getPage(pageNumber);
    const content = await page.getTextContent();
    rows.push(
      ...groupPageText(
        content.items
          .filter((item): item is TextItem => "str" in item)
          .map((item) => ({
            text: item.str.trim(),
            x: item.transform[4],
            y: item.transform[5],
          }))
          .filter((item) => item.text),
        pageNumber,
      ),
    );
  }

  const transactions = parseKeytradePdfRows(rows, source, accountId);
  const initialBalanceProposals: InitialBalanceProposal[] =
    transactions.length > 0
      ? [
          {
            accountId,
            amountCents: 0,
            confidence: "fallback",
            explanation:
              "Le relevé PDF ne contient pas de solde initial. Le solde déjà enregistré sera conservé lors d’un ajout.",
          },
        ]
      : [];

  return {
    accountBalanceChecks: [],
    categoryLabels: [],
    initialBalanceProposals,
    skippedSheets: [],
    source,
    transactions,
  };
}

export function parseKeytradePdfRows(
  rows: PdfTextRow[],
  source: string,
  accountId: string,
): ParsedImportTransaction[] {
  const transactions: ParsedImportTransaction[] = [];
  let current:
    | {
        amountCents: number;
        date: string;
        descriptionParts: string[];
        pageNumber: number;
      }
    | undefined;

  function commitCurrent() {
    if (!current) {
      return;
    }
    const rowNumber = transactions.length + 1;
    const periodKey = current.date.slice(0, 7);
    const originalBankLabel = current.descriptionParts
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    transactions.push({
      accountId,
      amountCents: current.amountCents,
      date: current.date,
      description: originalBankLabel,
      id: makePdfImportId(source, current.pageNumber, rowNumber),
      originalBankLabel,
      source,
      sourcePeriodIndex: Number(periodKey.replace("-", "")),
      sourcePeriodKey: periodKey,
      sourcePeriodLabel: periodKey,
      sourceRowNumber: rowNumber,
      sourceSheet: `Page ${current.pageNumber}`,
    });
    current = undefined;
  }

  for (const row of rows) {
    const dateMatch = LOCAL_DATE_PATTERN.exec(row.text);
    const amountMatch = AMOUNT_PATTERN.exec(row.text);

    if (dateMatch && amountMatch) {
      commitCurrent();
      const description = row.text
        .slice(dateMatch[0].length, amountMatch.index)
        .replace(/\s+/g, " ")
        .trim();
      current = {
        amountCents: parseEuropeanAmountCents(amountMatch[1], amountMatch[2]),
        date: `${dateMatch[3]}-${dateMatch[2]}-${dateMatch[1]}`,
        descriptionParts: description ? [description] : [],
        pageNumber: row.pageNumber,
      };
      continue;
    }

    if (
      current &&
      !/^(Date|Description|Montant)$/i.test(row.text) &&
      !/^(Votre compte|Keytrade Bank|Boulevard|Intermédiaire|T \+)/i.test(
        row.text,
      )
    ) {
      current.descriptionParts.push(row.text);
    }
  }

  commitCurrent();
  return transactions;
}

function groupPageText(
  items: PositionedText[],
  pageNumber: number,
): PdfTextRow[] {
  const lines: Array<{ y: number; items: PositionedText[] }> = [];
  const sorted = [...items].sort(
    (left, right) => right.y - left.y || left.x - right.x,
  );

  for (const item of sorted) {
    const line = lines.find(
      (candidate) => Math.abs(candidate.y - item.y) <= 2.5,
    );
    if (line) {
      line.items.push(item);
    } else {
      lines.push({ y: item.y, items: [item] });
    }
  }

  return lines
    .sort((left, right) => right.y - left.y)
    .map((line) => ({
      pageNumber,
      text: line.items
        .sort((left, right) => left.x - right.x)
        .map((item) => item.text)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim(),
    }))
    .filter((row) => row.text);
}

function parseEuropeanAmountCents(sign: string, value: string): number {
  const amount = Number(value.replace(/\s|\./g, "").replace(",", "."));
  return Math.round(amount * 100) * (sign === "-" ? -1 : 1);
}

function makePdfImportId(
  source: string,
  pageNumber: number,
  rowNumber: number,
): string {
  return `import-${fnv1a(`${source}|pdf|${pageNumber}|${rowNumber}`)}`;
}

function fnv1a(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}
