import type { BudgetTransaction, CategoryDefinition } from "./budgetModel";

type CellValue = string | number | boolean | undefined;

interface Worksheet {
  name: string;
  rows: CellValue[][];
}

interface TransactionExportRow {
  id: string;
  date: string;
  year: string;
  month: string;
  account: string;
  description: string;
  beneficiary: string;
  amountEur: number;
  amountCents: number;
  direction: string;
  category: string;
  subcategory: string;
  tags: string;
  customFields: string;
  source: string;
  sourceSheet: string;
  sourceRowNumber: string;
}

const xlsxMimeType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const csvMimeType = "text/csv;charset=utf-8";

export const budgetExportMimeTypes = {
  csv: csvMimeType,
  xlsx: xlsxMimeType,
};

export function createBudgetExportFileStem(now = new Date()): string {
  return `budget-export-${now.toISOString().slice(0, 10)}`;
}

export function createBudgetTransactionsCsv(
  transactions: BudgetTransaction[],
  categories: CategoryDefinition[],
): string {
  const rows = buildTransactionExportRows(transactions, categories);
  return toCsv([
    [
      "ID",
      "Date",
      "Annee",
      "Mois",
      "Compte",
      "Description",
      "Beneficiaire",
      "Montant EUR",
      "Montant cents",
      "Sens",
      "Categorie",
      "Sous-categorie",
      "Tags",
      "Champs personnalises",
      "Source",
      "Feuille source",
      "Ligne source",
    ],
    ...rows.map((row) => [
      row.id,
      row.date,
      row.year,
      row.month,
      row.account,
      row.description,
      row.beneficiary,
      row.amountEur,
      row.amountCents,
      row.direction,
      row.category,
      row.subcategory,
      row.tags,
      row.customFields,
      row.source,
      row.sourceSheet,
      row.sourceRowNumber,
    ]),
  ]);
}

export function createBudgetWorkbookXlsx(
  transactions: BudgetTransaction[],
  categories: CategoryDefinition[],
): Uint8Array {
  const transactionRows = buildTransactionExportRows(transactions, categories);
  const tagRows = buildTagExportRows(transactions, categories);
  const categoryRows = buildCategoryExportRows(categories);

  return createXlsxWorkbook([
    {
      name: "Transactions",
      rows: [
        [
          "ID",
          "Date",
          "Annee",
          "Mois",
          "Compte",
          "Description",
          "Beneficiaire",
          "Montant EUR",
          "Montant cents",
          "Sens",
          "Categorie",
          "Sous-categorie",
          "Tags",
          "Champs personnalises",
          "Source",
          "Feuille source",
          "Ligne source",
        ],
        ...transactionRows.map((row) => [
          row.id,
          row.date,
          row.year,
          row.month,
          row.account,
          row.description,
          row.beneficiary,
          row.amountEur,
          row.amountCents,
          row.direction,
          row.category,
          row.subcategory,
          row.tags,
          row.customFields,
          row.source,
          row.sourceSheet,
          row.sourceRowNumber,
        ]),
      ],
    },
    {
      name: "Categories",
      rows: [
        [
          "ID categorie",
          "Categorie",
          "Archivee",
          "Alerte solde",
          "Couleur",
          "ID sous-categorie",
          "Sous-categorie",
          "Sous-categorie archivee",
          "Champs speciaux",
        ],
        ...categoryRows,
      ],
    },
    {
      name: "Tags",
      rows: [
        ["Tag", "Transactions", "Total net EUR", "Premiere date", "Derniere date", "Categories"],
        ...tagRows,
      ],
    },
  ]);
}

function buildTransactionExportRows(
  transactions: BudgetTransaction[],
  categories: CategoryDefinition[],
): TransactionExportRow[] {
  const categoryById = new Map(categories.map((category) => [category.id, category]));

  return [...transactions]
    .sort((left, right) => left.date.localeCompare(right.date) || left.id.localeCompare(right.id))
    .map((transaction) => {
      const category = categoryById.get(transaction.categoryId);
      const subcategory = category?.subcategories.find(
        (candidate) => candidate.id === transaction.subcategoryId,
      );

      return {
        id: transaction.id,
        date: transaction.date,
        year: transaction.date.slice(0, 4),
        month: transaction.date.slice(0, 7),
        account: transaction.accountId,
        description: transaction.description,
        beneficiary: transaction.beneficiary ?? "",
        amountEur: transaction.amountCents / 100,
        amountCents: transaction.amountCents,
        direction:
          transaction.amountCents > 0
            ? "positif"
            : transaction.amountCents < 0
              ? "negatif"
              : "zero",
        category: category?.name ?? transaction.categoryId,
        subcategory: subcategory?.name ?? transaction.subcategoryId ?? "",
        tags: transaction.tags.join(", "),
        customFields: formatCustomFields(transaction.customFields),
        source: transaction.source ?? "",
        sourceSheet: transaction.sourceSheet ?? transaction.sourcePeriodLabel ?? "",
        sourceRowNumber: transaction.sourceRowNumber?.toString() ?? "",
      };
    });
}

function buildCategoryExportRows(categories: CategoryDefinition[]): CellValue[][] {
  return categories.flatMap((category) => {
    const customFields = (category.customFields ?? [])
      .map((field) =>
        [field.label, field.type, field.unit ? `unite: ${field.unit}` : "", field.required ? "requis" : ""]
          .filter(Boolean)
          .join(" / "),
      )
      .join("; ");
    const subcategories = category.subcategories.length > 0 ? category.subcategories : [undefined];

    return subcategories.map((subcategory) => [
      category.id,
      category.name,
      category.archived ? "oui" : "non",
      category.balanceAlertEnabled ? "oui" : "non",
      category.color,
      subcategory?.id ?? "",
      subcategory?.name ?? "",
      subcategory?.archived ? "oui" : subcategory ? "non" : "",
      customFields,
    ]);
  });
}

function buildTagExportRows(
  transactions: BudgetTransaction[],
  categories: CategoryDefinition[],
): CellValue[][] {
  const categoryById = new Map(categories.map((category) => [category.id, category.name]));
  const tagStats = new Map<
    string,
    {
      categories: Set<string>;
      count: number;
      firstDate: string;
      lastDate: string;
      netCents: number;
    }
  >();

  for (const transaction of transactions) {
    for (const tag of transaction.tags) {
      const current = tagStats.get(tag) ?? {
        categories: new Set<string>(),
        count: 0,
        firstDate: transaction.date,
        lastDate: transaction.date,
        netCents: 0,
      };

      current.count += 1;
      current.netCents += transaction.amountCents;
      current.firstDate = transaction.date < current.firstDate ? transaction.date : current.firstDate;
      current.lastDate = transaction.date > current.lastDate ? transaction.date : current.lastDate;
      current.categories.add(categoryById.get(transaction.categoryId) ?? transaction.categoryId);
      tagStats.set(tag, current);
    }
  }

  return [...tagStats.entries()]
    .sort(([left], [right]) => left.localeCompare(right, "fr-BE", { sensitivity: "base" }))
    .map(([tag, stats]) => [
      tag,
      stats.count,
      stats.netCents / 100,
      stats.firstDate,
      stats.lastDate,
      [...stats.categories].sort((left, right) => left.localeCompare(right, "fr-BE")).join(", "),
    ]);
}

function formatCustomFields(customFields: BudgetTransaction["customFields"]): string {
  if (!customFields || Object.keys(customFields).length === 0) {
    return "";
  }

  return Object.entries(customFields)
    .filter(([, value]) => value.trim())
    .map(([key, value]) => `${key}: ${value}`)
    .join("; ");
}

function toCsv(rows: CellValue[][]): string {
  return `\uFEFF${rows.map((row) => row.map(escapeCsvCell).join(";")).join("\r\n")}\r\n`;
}

function escapeCsvCell(value: CellValue): string {
  const text = value === undefined ? "" : String(value);
  if (/[;\r\n"]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function createXlsxWorkbook(worksheets: Worksheet[]): Uint8Array {
  const files = new Map<string, string>();

  files.set("[Content_Types].xml", createContentTypesXml(worksheets.length));
  files.set("_rels/.rels", createRootRelsXml());
  files.set("xl/workbook.xml", createWorkbookXml(worksheets));
  files.set("xl/_rels/workbook.xml.rels", createWorkbookRelsXml(worksheets.length));

  worksheets.forEach((worksheet, index) => {
    files.set(`xl/worksheets/sheet${index + 1}.xml`, createWorksheetXml(worksheet.rows));
  });

  return createZip(files);
}

function createContentTypesXml(sheetCount: number): string {
  const worksheetOverrides = Array.from(
    { length: sheetCount },
    (_, index) =>
      `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
  ).join("");

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${worksheetOverrides}</Types>`;
}

function createRootRelsXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
}

function createWorkbookRelsXml(sheetCount: number): string {
  const relationships = Array.from(
    { length: sheetCount },
    (_, index) =>
      `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`,
  ).join("");

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relationships}</Relationships>`;
}

function createWorkbookXml(worksheets: Worksheet[]): string {
  const sheets = worksheets
    .map(
      (worksheet, index) =>
        `<sheet name="${escapeXmlAttribute(sanitizeWorksheetName(worksheet.name))}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`,
    )
    .join("");

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets}</sheets></workbook>`;
}

function createWorksheetXml(rows: CellValue[][]): string {
  const sheetRows = rows
    .map((row, rowIndex) => {
      const rowNumber = rowIndex + 1;
      const cells = row
        .map((value, columnIndex) =>
          createCellXml(toColumnName(columnIndex + 1), rowNumber, value),
        )
        .join("");
      return `<row r="${rowNumber}">${cells}</row>`;
    })
    .join("");

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetRows}</sheetData></worksheet>`;
}

function createCellXml(columnName: string, rowNumber: number, value: CellValue): string {
  const reference = `${columnName}${rowNumber}`;
  if (typeof value === "number" && Number.isFinite(value)) {
    return `<c r="${reference}"><v>${value}</v></c>`;
  }
  if (typeof value === "boolean") {
    return `<c r="${reference}" t="b"><v>${value ? 1 : 0}</v></c>`;
  }

  return `<c r="${reference}" t="inlineStr"><is><t>${escapeXmlText(
    value === undefined ? "" : String(value),
  )}</t></is></c>`;
}

function toColumnName(columnIndex: number): string {
  let index = columnIndex;
  let name = "";

  while (index > 0) {
    const remainder = (index - 1) % 26;
    name = String.fromCharCode(65 + remainder) + name;
    index = Math.floor((index - 1) / 26);
  }

  return name;
}

function sanitizeWorksheetName(name: string): string {
  return name.replace(/[\\/?*:[\]]/g, " ").slice(0, 31) || "Feuille";
}

function escapeXmlText(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeXmlAttribute(value: string): string {
  return escapeXmlText(value).replace(/"/g, "&quot;");
}

function createZip(files: Map<string, string>): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const [fileName, content] of files.entries()) {
    const fileNameBytes = encoder.encode(fileName);
    const contentBytes = encoder.encode(content);
    const crc = crc32(contentBytes);
    const localHeader = createLocalFileHeader(fileNameBytes, contentBytes, crc);
    const centralHeader = createCentralDirectoryHeader(fileNameBytes, contentBytes, crc, offset);

    localParts.push(localHeader, contentBytes);
    centralParts.push(centralHeader);
    offset += localHeader.length + contentBytes.length;
  }

  const centralDirectoryOffset = offset;
  const centralDirectorySize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const endRecord = createEndOfCentralDirectoryRecord(
    files.size,
    centralDirectorySize,
    centralDirectoryOffset,
  );

  return concatBytes([...localParts, ...centralParts, endRecord]);
}

function createLocalFileHeader(
  fileNameBytes: Uint8Array,
  contentBytes: Uint8Array,
  crc: number,
): Uint8Array {
  const header = new Uint8Array(30 + fileNameBytes.length);
  const view = new DataView(header.buffer);

  view.setUint32(0, 0x04034b50, true);
  view.setUint16(4, 20, true);
  view.setUint16(6, 0, true);
  view.setUint16(8, 0, true);
  view.setUint16(10, 0, true);
  view.setUint16(12, 0, true);
  view.setUint32(14, crc, true);
  view.setUint32(18, contentBytes.length, true);
  view.setUint32(22, contentBytes.length, true);
  view.setUint16(26, fileNameBytes.length, true);
  view.setUint16(28, 0, true);
  header.set(fileNameBytes, 30);

  return header;
}

function createCentralDirectoryHeader(
  fileNameBytes: Uint8Array,
  contentBytes: Uint8Array,
  crc: number,
  localHeaderOffset: number,
): Uint8Array {
  const header = new Uint8Array(46 + fileNameBytes.length);
  const view = new DataView(header.buffer);

  view.setUint32(0, 0x02014b50, true);
  view.setUint16(4, 20, true);
  view.setUint16(6, 20, true);
  view.setUint16(8, 0, true);
  view.setUint16(10, 0, true);
  view.setUint16(12, 0, true);
  view.setUint16(14, 0, true);
  view.setUint32(16, crc, true);
  view.setUint32(20, contentBytes.length, true);
  view.setUint32(24, contentBytes.length, true);
  view.setUint16(28, fileNameBytes.length, true);
  view.setUint16(30, 0, true);
  view.setUint16(32, 0, true);
  view.setUint16(34, 0, true);
  view.setUint16(36, 0, true);
  view.setUint32(38, 0, true);
  view.setUint32(42, localHeaderOffset, true);
  header.set(fileNameBytes, 46);

  return header;
}

function createEndOfCentralDirectoryRecord(
  fileCount: number,
  centralDirectorySize: number,
  centralDirectoryOffset: number,
): Uint8Array {
  const record = new Uint8Array(22);
  const view = new DataView(record.buffer);

  view.setUint32(0, 0x06054b50, true);
  view.setUint16(4, 0, true);
  view.setUint16(6, 0, true);
  view.setUint16(8, fileCount, true);
  view.setUint16(10, fileCount, true);
  view.setUint32(12, centralDirectorySize, true);
  view.setUint32(16, centralDirectoryOffset, true);
  view.setUint16(20, 0, true);

  return record;
}

function concatBytes(parts: Uint8Array[]): Uint8Array {
  const totalLength = parts.reduce((sum, part) => sum + part.length, 0);
  const output = new Uint8Array(totalLength);
  let offset = 0;

  for (const part of parts) {
    output.set(part, offset);
    offset += part.length;
  }

  return output;
}

const crcTable = createCrcTable();

function createCrcTable(): Uint32Array {
  const table = new Uint32Array(256);

  for (let index = 0; index < 256; index += 1) {
    let crc = index;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
    }
    table[index] = crc >>> 0;
  }

  return table;
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;

  for (const byte of bytes) {
    crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }

  return (crc ^ 0xffffffff) >>> 0;
}
