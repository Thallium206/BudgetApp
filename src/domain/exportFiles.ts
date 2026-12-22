import type { UserDataBundle } from "../modules/userData/userDataStore";
import type { BudgetTransaction, CategoryDefinition } from "./budgetModel";

type CellValue = string | number | boolean | undefined;

interface Worksheet {
  name: string;
  rows: CellValue[][];
}

export interface PrivateDataExportModel {
  worksheets: Worksheet[];
}

interface TransactionExportRow {
  id: string;
  date: string;
  year: string;
  month: string;
  account: string;
  description: string;
  originalBankLabel: string;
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

const xlsxMimeType =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const csvMimeType = "text/csv;charset=utf-8";

export const budgetExportMimeTypes = {
  csv: csvMimeType,
  xlsx: xlsxMimeType,
};

export function createBudgetExportFileStem(now = new Date()): string {
  return `budget-export-${now.toISOString().slice(0, 10)}`;
}

export function createPrivateDataCsv(bundle: UserDataBundle): string {
  return toSectionedCsv(createPrivateDataExportModel(bundle).worksheets);
}

export function createPrivateDataWorkbookXlsx(
  bundle: UserDataBundle,
): Uint8Array {
  return createXlsxWorkbook(createPrivateDataExportModel(bundle).worksheets);
}

export function createPrivateDataExportModel(
  bundle: UserDataBundle,
): PrivateDataExportModel {
  const transactionRows = buildTransactionExportRows(
    bundle.transactions,
    bundle.categories,
  );
  const worksheets: Worksheet[] = [
    {
      name: "Metadata",
      rows: buildMetadataExportRows(bundle),
    },
    {
      name: "Accounts",
      rows: buildAccountExportRows(bundle),
    },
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
          "Libelle bancaire original",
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
          row.originalBankLabel,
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
        ...buildCategoryExportRows(bundle.categories),
      ],
    },
    {
      name: "Tags",
      rows: [
        [
          "Tag",
          "Transactions",
          "Total net EUR",
          "Premiere date",
          "Derniere date",
          "Categories",
        ],
        ...buildTagExportRows(
          bundle.transactions,
          bundle.categories,
          bundle.tags,
        ),
      ],
    },
    {
      name: "Classification memory",
      rows: buildClassificationMemoryExportRows(bundle),
    },
    {
      name: "Balance checks",
      rows: buildBalanceCheckExportRows(bundle),
    },
    {
      name: "Private data",
      rows: buildPrivateDataLeafRows(bundle),
    },
  ];

  return { worksheets };
}

function buildMetadataExportRows(bundle: UserDataBundle): CellValue[][] {
  return [
    ["Setting", "Value"],
    ["Backup version", bundle.version],
    ["Exported at", bundle.exportedAt],
    ["Transactions", bundle.transactions.length],
    ["Tracked accounts", bundle.trackedAccounts.length],
    ["Categories", bundle.categories.length],
    ["Tags", bundle.tags.length],
    ["Classification memory entries", bundle.classificationMemory.length],
    ["Balance checks", bundle.accountBalanceChecks.length],
  ];
}

function buildAccountExportRows(bundle: UserDataBundle): CellValue[][] {
  const accounts = new Set([
    ...bundle.trackedAccounts,
    ...Object.keys(bundle.initialAccountBalances),
    ...bundle.transactions.map((transaction) => transaction.accountId),
  ]);

  return [
    [
      "Account",
      "Tracked",
      "Initial balance EUR",
      "Initial balance cents",
      "Transactions",
      "Movement total EUR",
      "Current balance EUR",
    ],
    ...[...accounts]
      .sort((left, right) =>
        left.localeCompare(right, "fr-BE", { sensitivity: "base" }),
      )
      .map((accountId) => {
        const transactions = bundle.transactions.filter(
          (transaction) => transaction.accountId === accountId,
        );
        const initialBalanceCents =
          bundle.initialAccountBalances[accountId] ?? 0;
        const movementCents = transactions.reduce(
          (sum, transaction) => sum + transaction.amountCents,
          0,
        );

        return [
          accountId,
          bundle.trackedAccounts.includes(accountId) ? "yes" : "no",
          initialBalanceCents / 100,
          initialBalanceCents,
          transactions.length,
          movementCents / 100,
          (initialBalanceCents + movementCents) / 100,
        ];
      }),
  ];
}

function buildClassificationMemoryExportRows(
  bundle: UserDataBundle,
): CellValue[][] {
  return [
    [
      "ID",
      "Account",
      "Description",
      "Amount cents",
      "Category",
      "Subcategory",
      "Beneficiary",
      "Tags",
      "Custom fields",
      "Confirmation count",
      "Confirmed at",
    ],
    ...bundle.classificationMemory.map((entry) => [
      entry.id,
      entry.accountId,
      entry.description,
      entry.amountCents,
      entry.classification.category,
      entry.classification.subcategory ?? "",
      entry.beneficiary ?? entry.classification.normalizedBeneficiary ?? "",
      entry.classification.tags.join(", "),
      formatCustomFields(entry.classification.customFields),
      entry.confirmationCount,
      entry.confirmedAt,
    ]),
  ];
}

function buildBalanceCheckExportRows(bundle: UserDataBundle): CellValue[][] {
  return [
    [
      "ID",
      "Account",
      "Balance EUR",
      "Balance cents",
      "Date",
      "Source",
      "Source sheet",
      "Source period",
      "Source row",
    ],
    ...bundle.accountBalanceChecks.map((check) => [
      check.id,
      check.accountId,
      check.balanceCents / 100,
      check.balanceCents,
      check.date,
      check.source,
      check.sourceSheet,
      check.sourcePeriodLabel ?? check.sourcePeriodKey ?? "",
      check.sourceRowNumber,
    ]),
  ];
}

function buildPrivateDataLeafRows(bundle: UserDataBundle): CellValue[][] {
  const rows: CellValue[][] = [["Path", "Type", "Value"]];
  appendPrivateDataLeaves(rows, bundle, "$");
  return rows;
}

function appendPrivateDataLeaves(
  rows: CellValue[][],
  value: unknown,
  path: string,
): void {
  if (Array.isArray(value)) {
    if (value.length === 0) {
      rows.push([path, "array", "[]"]);
      return;
    }
    value.forEach((item, index) =>
      appendPrivateDataLeaves(rows, item, `${path}[${index}]`),
    );
    return;
  }
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value);
    if (entries.length === 0) {
      rows.push([path, "object", "{}"]);
      return;
    }
    entries.forEach(([key, item]) =>
      appendPrivateDataLeaves(rows, item, `${path}.${key}`),
    );
    return;
  }

  rows.push([
    path,
    value === null ? "null" : typeof value,
    value === null ? "" : String(value),
  ]);
}

function buildTransactionExportRows(
  transactions: BudgetTransaction[],
  categories: CategoryDefinition[],
): TransactionExportRow[] {
  const categoryById = new Map(
    categories.map((category) => [category.id, category]),
  );

  return [...transactions]
    .sort(
      (left, right) =>
        left.date.localeCompare(right.date) || left.id.localeCompare(right.id),
    )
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
        originalBankLabel: transaction.originalBankLabel ?? "",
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
        sourceSheet:
          transaction.sourceSheet ?? transaction.sourcePeriodLabel ?? "",
        sourceRowNumber: transaction.sourceRowNumber?.toString() ?? "",
      };
    });
}

function buildCategoryExportRows(
  categories: CategoryDefinition[],
): CellValue[][] {
  return categories.flatMap((category) => {
    const customFields = (category.customFields ?? [])
      .map((field) =>
        [
          field.label,
          field.type,
          field.unit ? `unite: ${field.unit}` : "",
          field.required ? "requis" : "",
        ]
          .filter(Boolean)
          .join(" / "),
      )
      .join("; ");
    const subcategories =
      category.subcategories.length > 0 ? category.subcategories : [undefined];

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
  catalogTags: string[],
): CellValue[][] {
  const categoryById = new Map(
    categories.map((category) => [category.id, category.name]),
  );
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
      current.firstDate =
        transaction.date < current.firstDate
          ? transaction.date
          : current.firstDate;
      current.lastDate =
        transaction.date > current.lastDate
          ? transaction.date
          : current.lastDate;
      current.categories.add(
        categoryById.get(transaction.categoryId) ?? transaction.categoryId,
      );
      tagStats.set(tag, current);
    }
  }

  for (const tag of catalogTags) {
    if (!tagStats.has(tag)) {
      tagStats.set(tag, {
        categories: new Set<string>(),
        count: 0,
        firstDate: "",
        lastDate: "",
        netCents: 0,
      });
    }
  }

  return [...tagStats.entries()]
    .sort(([left], [right]) =>
      left.localeCompare(right, "fr-BE", { sensitivity: "base" }),
    )
    .map(([tag, stats]) => [
      tag,
      stats.count,
      stats.netCents / 100,
      stats.firstDate,
      stats.lastDate,
      [...stats.categories]
        .sort((left, right) => left.localeCompare(right, "fr-BE"))
        .join(", "),
    ]);
}

function formatCustomFields(
  customFields: BudgetTransaction["customFields"],
): string {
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

function toSectionedCsv(worksheets: Worksheet[]): string {
  const rows = worksheets.flatMap((worksheet, index) => [
    ...(index > 0 ? [[]] : []),
    [`[${worksheet.name}]`],
    ...worksheet.rows,
  ]);
  return toCsv(rows);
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
  files.set(
    "xl/_rels/workbook.xml.rels",
    createWorkbookRelsXml(worksheets.length),
  );
  files.set("xl/styles.xml", createStylesXml());

  worksheets.forEach((worksheet, index) => {
    files.set(
      `xl/worksheets/sheet${index + 1}.xml`,
      createWorksheetXml(worksheet.rows),
    );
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
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${worksheetOverrides}</Types>`;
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
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relationships}<Relationship Id="rId${sheetCount + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;
}

function createStylesXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/><family val="2"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF24516B"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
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
  const columnCount = rows.reduce(
    (maximum, row) => Math.max(maximum, row.length),
    0,
  );
  const columns = Array.from({ length: columnCount }, (_, columnIndex) => {
    const width = Math.min(
      40,
      Math.max(
        10,
        ...rows
          .slice(0, 200)
          .map((row) => String(row[columnIndex] ?? "").length + 2),
      ),
    );
    return `<col min="${columnIndex + 1}" max="${columnIndex + 1}" width="${width}" customWidth="1"/>`;
  }).join("");
  const sheetRows = rows
    .map((row, rowIndex) => {
      const rowNumber = rowIndex + 1;
      const cells = row
        .map((value, columnIndex) =>
          createCellXml(
            toColumnName(columnIndex + 1),
            rowNumber,
            value,
            rowIndex === 0,
          ),
        )
        .join("");
      return `<row r="${rowNumber}">${cells}</row>`;
    })
    .join("");

  const lastCell =
    columnCount > 0
      ? `${toColumnName(columnCount)}${Math.max(rows.length, 1)}`
      : "A1";
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${columns}</cols><sheetData>${sheetRows}</sheetData><autoFilter ref="A1:${lastCell}"/></worksheet>`;
}

function createCellXml(
  columnName: string,
  rowNumber: number,
  value: CellValue,
  isHeader: boolean,
): string {
  const reference = `${columnName}${rowNumber}`;
  const style = isHeader ? ' s="1"' : "";
  if (typeof value === "number" && Number.isFinite(value)) {
    return `<c r="${reference}"${style}><v>${value}</v></c>`;
  }
  if (typeof value === "boolean") {
    return `<c r="${reference}"${style} t="b"><v>${value ? 1 : 0}</v></c>`;
  }

  return `<c r="${reference}"${style} t="inlineStr"><is><t>${escapeXmlText(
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
    const centralHeader = createCentralDirectoryHeader(
      fileNameBytes,
      contentBytes,
      crc,
      offset,
    );

    localParts.push(localHeader, contentBytes);
    centralParts.push(centralHeader);
    offset += localHeader.length + contentBytes.length;
  }

  const centralDirectoryOffset = offset;
  const centralDirectorySize = centralParts.reduce(
    (sum, part) => sum + part.length,
    0,
  );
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
