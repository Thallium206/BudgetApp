import { LearningSuggestions } from "./LearningSuggestions";
import { matchesImportSearch } from "./importComparison";
import {
  AUTO_FILL_CONFIDENCE,
  hasPossibleDuplicate,
  sortImportReviewRows,
} from "./importReviewModel";
import {
  CalendarDays,
  Check,
  ChevronRight,
  CircleAlert,
  Database,
  FileDown,
  FileSpreadsheet,
  FileUp,
  ListChecks,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import type { DragEvent as ReactDragEvent, ReactNode } from "react";
import { useEffect, useState } from "react";
import type {
  BudgetTransaction,
  CategoryCustomFieldDefinition,
  CategoryDefinition,
} from "../../domain/budgetModel";
import { normalizeSearchText } from "../../domain/textNormalization";
import type {
  CsvColumnMapping,
  CsvImportInspection,
} from "../../domain/transactionCsvImport";
import type { SpreadsheetImportAnalysis } from "../../domain/transactionImport";
import type { TransactionClassification } from "../../domain/transactionSimilarity";
import {
  formatAmount,
  formatCount,
  formatDate,
  formatNumber,
  pluralize,
} from "../../shared/formatters";
import type {
  ImportedDocument,
  ImportReviewState,
  ReviewRow,
  RowStatus,
} from "./importReviewTypes";

export function ImportReviewView({
  categories,
  confirmedCount,
  duplicateCount,
  existingTransactions,
  importState,
  importedTransactionCount,
  onAddDocuments,
  onApplyImport,
  onCancelImport,
  onConfirmCsvMapping,
  onConfirm,
  onConfirmAll,
  onConfirmAsNew,
  onExportCsv,
  onExportUserData,
  onExportXlsx,
  onImportUserData,
  onMarkAsExisting,
  onPrepareExistingUpdate,
  onQuickCreateCategory,
  onQuickCreateSubcategory,
  onQuickCreateTag,
  onReassignImportAccount,
  onReject,
  onSkipExisting,
  onResetMemory,
  onRestore,
  onSelect,
  onUseExistingAsTemplate,
  onUpdateClassification,
  onUpdateDetails,
  onUpdateImportRowAccount,
  onUndoConfirmation,
  onValidateImportAccount,
  pendingCount,
  selectedRow,
  tagCatalog,
  transferMessage,
  trackedAccounts,
  userDataFilePath,
}: {
  categories: CategoryDefinition[];
  confirmedCount: number;
  duplicateCount: number;
  existingTransactions: BudgetTransaction[];
  importState: ImportReviewState;
  importedTransactionCount: number;
  onAddDocuments: (files: FileList | null) => void;
  onApplyImport: (mode: "merge" | "replace") => void;
  onCancelImport: () => void;
  onConfirmCsvMapping: (documentId: string, mapping: CsvColumnMapping) => void;
  onConfirm: (id: string) => void;
  onConfirmAll: () => void;
  onConfirmAsNew: (id: string) => void;
  onExportCsv: () => void;
  onExportUserData: () => void;
  onExportXlsx: () => void;
  onImportUserData: (file: File | undefined) => void;
  onMarkAsExisting: (
    importRowId: string,
    existingTransactionId: string,
  ) => void;
  onPrepareExistingUpdate: (
    importRowId: string,
    existingTransactionId: string,
  ) => void;
  onQuickCreateCategory: (name: string) => string | undefined;
  onQuickCreateSubcategory: (
    categoryId: string,
    name: string,
  ) => string | undefined;
  onQuickCreateTag: (name: string) => string | undefined;
  onReassignImportAccount: (
    sourceAccountId: string,
    targetAccountId: string,
  ) => void;
  onReject: (id: string) => void;
  onSkipExisting: (id: string) => void;
  onResetMemory: () => void;
  onRestore: (id: string) => void;
  onSelect: (id: string) => void;
  onUseExistingAsTemplate: (
    importRowId: string,
    existingTransactionId: string,
  ) => void;
  onUpdateClassification: (
    id: string,
    classification: TransactionClassification,
  ) => void;
  onUpdateDetails: (
    id: string,
    patch: Partial<Pick<ReviewRow, "description" | "beneficiary">>,
  ) => void;
  onUpdateImportRowAccount: (rowId: string, accountId: string) => void;
  onUndoConfirmation: (id: string) => void;
  onValidateImportAccount: (accountId: string) => void;
  pendingCount: number;
  selectedRow?: ReviewRow;
  tagCatalog: string[];
  transferMessage: string;
  trackedAccounts: string[];
  userDataFilePath: string | undefined;
}) {
  const [isResetMemoryOpen, setIsResetMemoryOpen] = useState(false);
  useEffect(() => {
    document
      .querySelector<HTMLElement>(".transaction-list .is-selected")
      ?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
  }, [selectedRow?.id]);
  const totalConfirmationCount = importState.memoryEntries.reduce(
    (sum, entry) => sum + entry.confirmationCount,
    0,
  );
  const ignoredCount = importState.rows.filter(
    (row) => row.rowStatus === "proposal_rejected",
  ).length;
  const detectedAccountIds = importState.analysis
    ? getDetectedImportAccountIds(importState.analysis)
    : [];
  const allImportAccountsValidated = detectedAccountIds.every((accountId) =>
    importState.validatedAccountIds.includes(accountId),
  );

  return (
    <section className="view-stack">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Import/export</p>
          <h2>Importer, valider et exporter</h2>
        </div>
      </div>

      <div className="snapshot-band">
        <div className="snapshot-copy">
          <p className="eyebrow">Stockage du budget</p>
          <h2>
            {userDataFilePath
              ? "Tes données restent dans my_budget.dodo"
              : "Tes données sont enregistrées sur ton serveur"}
          </h2>
          <p>
            {userDataFilePath
              ? "Déplace ce fichier avec BudgetApp.exe pour retrouver ton budget sur un autre PC."
              : "Télécharge régulièrement un backup privé pour conserver une copie indépendante du serveur."}
          </p>
        </div>
        <div className="snapshot-actions">
          <span className="freshness-pill">
            <CalendarDays aria-hidden="true" size={15} />
            Données du budget
          </span>
        </div>
      </div>

      <DataExportPanel
        categoryCount={categories.length}
        onExportCsv={onExportCsv}
        onExportUserData={onExportUserData}
        onExportXlsx={onExportXlsx}
        onImportUserData={onImportUserData}
        tagCount={tagCatalog.length}
        transactionCount={importedTransactionCount}
        transferMessage={transferMessage}
        userDataFilePath={userDataFilePath}
      />

      <div className="section-heading import-section-heading">
        <div>
          <p className="eyebrow">Transactions externes</p>
          <h2>Préparer un nouvel import</h2>
        </div>
        <span className="section-note">
          Les documents restent locaux jusqu’à validation.
        </span>
      </div>

      <div className="import-flow-strip" aria-label="Étapes d'importation">
        <FlowStep
          active
          icon={<FileUp aria-hidden="true" size={17} />}
          label="Importer"
        />
        <FlowStep
          active={importState.pendingCsvImports.length > 0}
          icon={<SlidersHorizontal aria-hidden="true" size={17} />}
          label="Associer"
        />
        <FlowStep
          active={Boolean(importState.analysis)}
          icon={<Sparkles aria-hidden="true" size={17} />}
          label="Analyser"
        />
        <FlowStep
          active={pendingCount > 0}
          icon={<ListChecks aria-hidden="true" size={17} />}
          label="Valider"
        />
      </div>

      <DocumentImportPanel
        documents={importState.documents}
        onAddDocuments={onAddDocuments}
        onCancelImport={onCancelImport}
      />

      {importState.pendingCsvImports.map((pendingImport) => (
        <CsvColumnMappingPanel
          documentId={pendingImport.documentId}
          inspection={pendingImport.inspection}
          key={pendingImport.documentId}
          onConfirm={onConfirmCsvMapping}
          source={pendingImport.source}
        />
      ))}

      {importState.analysis ? (
        <ImportAnalysisPanel
          analysis={importState.analysis}
          accountOptions={trackedAccounts}
          accountsLocked={confirmedCount > 0}
          duplicateCount={duplicateCount}
          onReassignAccount={onReassignImportAccount}
          onValidateAccount={onValidateImportAccount}
          validatedAccountIds={importState.validatedAccountIds}
        />
      ) : null}

      {importState.analysisError ? (
        <div className="inline-confirmation-panel" role="alert">
          <div>
            <strong>Analyse impossible</strong>
            <p>{importState.analysisError}</p>
          </div>
        </div>
      ) : null}

      <div className="topbar-actions import-actions">
        <div className="summary-strip" aria-label="Résumé de validation">
          <Metric label="À confirmer" value={pendingCount} tone="warning" />
          <Metric
            label={pluralize(confirmedCount, "Confirmée", "Confirmées")}
            value={confirmedCount}
            tone="success"
          />
          <Metric
            label="Déjà présentes"
            value={
              importState.rows.filter((row) => row.rowStatus === "no_change")
                .length
            }
            tone="warning"
          />
          <Metric
            label={pluralize(ignoredCount, "Ignorée", "Ignorées")}
            value={ignoredCount}
            tone="danger"
          />
          <Metric
            label={pluralize(
              importState.memoryEntries.length,
              "Mémoire",
              "Mémoires",
            )}
            value={importState.memoryEntries.length}
            tone="neutral"
          />
          <Metric
            label={pluralize(
              totalConfirmationCount,
              "Validation",
              "Validations",
            )}
            value={totalConfirmationCount}
            tone="neutral"
          />
        </div>
        <button
          className="compact-button danger"
          disabled={importState.memoryEntries.length === 0}
          onClick={() => setIsResetMemoryOpen(true)}
          title="Réinitialiser la mémoire de classement"
          type="button"
        >
          <RotateCcw aria-hidden="true" size={16} />
          Réinitialiser la mémoire
        </button>
      </div>

      {isResetMemoryOpen ? (
        <div className="inline-confirmation-panel" role="alert">
          <div>
            <strong>Effacer la mémoire de classement ?</strong>
            <p>
              Les suggestions apprises seront supprimées. Les transactions
              restent intactes.
            </p>
          </div>
          <div className="inline-confirmation-actions">
            <button
              className="secondary-button"
              onClick={() => setIsResetMemoryOpen(false)}
              type="button"
            >
              Annuler
            </button>
            <button
              className="delete-transaction-button"
              onClick={() => {
                onResetMemory();
                setIsResetMemoryOpen(false);
              }}
              type="button"
            >
              Effacer
            </button>
          </div>
        </div>
      ) : null}

      {importState.lastLearning ? (
        <div className="learning-banner" role="status">
          <Database aria-hidden="true" size={18} />
          <span>
            {importState.lastLearning.action === "reinforced"
              ? "Mémoire renforcée"
              : "Nouvelle mémoire"}{" "}
            · {importState.lastLearning.beneficiary} ·{" "}
            {importState.lastLearning.category} · confirmée{" "}
            {formatCount(
              importState.lastLearning.confirmationCount,
              "fois",
              "fois",
            )}
          </span>
        </div>
      ) : null}

      {importState.analysis ? (
        <section
          className="import-close-panel"
          aria-labelledby="import-close-title"
        >
          <div>
            <p className="eyebrow">Fin de session</p>
            <h3 id="import-close-title">Clôturer cet import</h3>
            <p>
              {formatCount(
                confirmedCount,
                "transaction confirmée est déjà enregistrée",
                "transactions confirmées sont déjà enregistrées",
              )}
              .
              {pendingCount > 0
                ? ` ${formatCount(
                    pendingCount,
                    "proposition reste à décider",
                    "propositions restent à décider",
                  )} : accepte-les toutes ou clôture en les laissant de côté.`
                : " Toutes les propositions ont été traitées."}
              {ignoredCount > 0
                ? ` ${formatCount(
                    ignoredCount,
                    "ligne déjà ignorée restera de côté",
                    "lignes déjà ignorées resteront de côté",
                  )}.`
                : ""}
            </p>
          </div>
          <div className="import-close-actions">
            <button
              className="primary-button import-close-button import-all-button"
              disabled={!allImportAccountsValidated || pendingCount === 0}
              onClick={onConfirmAll}
              title={
                allImportAccountsValidated
                  ? undefined
                  : "Valide d’abord le compte de destination de l’import."
              }
              type="button"
            >
              <ListChecks aria-hidden="true" size={22} />
              {pendingCount > 0
                ? `Accepter les ${pendingCount} restantes`
                : "Toutes les propositions sont traitées"}
            </button>
            <button
              className="secondary-button import-close-button"
              onClick={() => {
                if (
                  pendingCount > 0 &&
                  !window.confirm(
                    `Terminer sans les ${pendingCount} propositions restantes ? Les transactions déjà enregistrées seront conservées.`,
                  )
                )
                  return;
                onApplyImport("merge");
              }}
              type="button"
            >
              <Check aria-hidden="true" size={22} />
              {pendingCount > 0
                ? `Terminer sans les ${pendingCount} restantes`
                : "Terminer l’import"}
            </button>
          </div>
        </section>
      ) : null}

      <section className={`workspace ${selectedRow ? "" : "is-empty"}`}>
        <div className="transaction-list" aria-label="Transactions importées">
          {importState.rows.length > 0 ? (
            sortImportReviewRows(importState.rows).map((row) => (
              <button
                className={`transaction-row ${row.rowStatus === "pending_user_confirmation" && row.importReviewKind === "new_transaction" ? (hasPossibleDuplicate(row) ? "is-possible-duplicate" : "is-pending-new") : ""} ${selectedRow?.id === row.id ? "is-selected" : ""} ${
                  row.rowStatus === "confirmed_by_user" ? "is-confirmed" : ""
                } ${
                  row.rowStatus === "proposal_rejected" ? "is-ignored" : ""
                } ${
                  row.importReviewKind !== "new_transaction" &&
                  row.rowStatus !== "confirmed_by_user"
                    ? `is-existing ${
                        row.importReviewKind === "existing_unchanged"
                          ? "is-existing-unchanged"
                          : "is-existing-improvement"
                      }`
                    : ""
                }`}
                key={row.id}
                onClick={() => onSelect(row.id)}
                type="button"
              >
                <span className="transaction-main">
                  <span className="transaction-description">
                    {row.rowStatus === "confirmed_by_user" ? (
                      <Check aria-label="Enregistrée" size={15} />
                    ) : null}
                    {row.description}
                  </span>
                  <span className="transaction-meta">
                    {formatDate(row.date)} · {row.accountId} ·{" "}
                    {row.importReviewKind !== "new_transaction"
                      ? `Déjà présente · ${statusLabel(row.rowStatus)}`
                      : row.rowStatus === "pending_user_confirmation" &&
                          hasPossibleDuplicate(row)
                        ? "Doublon possible · à vérifier"
                        : statusLabel(row.rowStatus)}
                  </span>
                </span>
                <span
                  className={
                    row.amountCents < 0 ? "amount outflow" : "amount inflow"
                  }
                >
                  {formatAmount(row.amountCents)}
                </span>
              </button>
            ))
          ) : (
            <div className="empty-review-state">
              <FileUp aria-hidden="true" size={22} />
              <strong>Aucune ligne à valider</strong>
              <span>
                Ajoute un document pour préparer les transactions avant
                confirmation.
              </span>
            </div>
          )}
        </div>

        {selectedRow ? (
          <ReviewPanel
            accountValidated={importState.validatedAccountIds.includes(
              selectedRow.accountId,
            )}
            accountOptions={trackedAccounts}
            categories={categories}
            existingTransactions={existingTransactions}
            row={selectedRow}
            onChange={(classification) =>
              onUpdateClassification(selectedRow.id, classification)
            }
            onChangeDetails={(patch) => onUpdateDetails(selectedRow.id, patch)}
            onChangeAccount={(accountId) =>
              onUpdateImportRowAccount(selectedRow.id, accountId)
            }
            onConfirm={() => onConfirm(selectedRow.id)}
            onConfirmAsNew={() => onConfirmAsNew(selectedRow.id)}
            onQuickCreateCategory={onQuickCreateCategory}
            onQuickCreateSubcategory={onQuickCreateSubcategory}
            onQuickCreateTag={onQuickCreateTag}
            onMarkAsExisting={(existingTransactionId) =>
              onMarkAsExisting(selectedRow.id, existingTransactionId)
            }
            onPrepareExistingUpdate={(existingTransactionId) =>
              onPrepareExistingUpdate(selectedRow.id, existingTransactionId)
            }
            onReject={() => onReject(selectedRow.id)}
            onSkipExisting={() => onSkipExisting(selectedRow.id)}
            onRestore={() => onRestore(selectedRow.id)}
            onUndoConfirmation={() => onUndoConfirmation(selectedRow.id)}
            onUseExistingAsTemplate={(existingTransactionId) =>
              onUseExistingAsTemplate(selectedRow.id, existingTransactionId)
            }
            tagCatalog={tagCatalog}
          />
        ) : null}
      </section>
    </section>
  );
}

function FlowStep({
  active,
  icon,
  label,
}: {
  active: boolean;
  icon: ReactNode;
  label: string;
}) {
  return (
    <span className={`flow-step ${active ? "is-active" : ""}`}>
      {icon}
      {label}
    </span>
  );
}

function DocumentImportPanel({
  documents,
  onAddDocuments,
  onCancelImport,
}: {
  documents: ImportedDocument[];
  onAddDocuments: (files: FileList | null) => void;
  onCancelImport: () => void;
}) {
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  function handleDragEnter(event: ReactDragEvent<HTMLLabelElement>) {
    event.preventDefault();
    event.stopPropagation();
    if (event.dataTransfer.types.includes("Files")) {
      setIsDraggingFile(true);
    }
  }

  function handleDragOver(event: ReactDragEvent<HTMLLabelElement>) {
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = "copy";
  }

  function handleDragLeave(event: ReactDragEvent<HTMLLabelElement>) {
    event.preventDefault();
    event.stopPropagation();
    const nextTarget = event.relatedTarget;
    if (
      nextTarget instanceof Node &&
      event.currentTarget.contains(nextTarget)
    ) {
      return;
    }
    setIsDraggingFile(false);
  }

  function handleDrop(event: ReactDragEvent<HTMLLabelElement>) {
    event.preventDefault();
    event.stopPropagation();
    setIsDraggingFile(false);
    if (event.dataTransfer.files.length > 0) {
      onAddDocuments(event.dataTransfer.files);
    }
  }

  return (
    <section className="document-import-panel">
      <label
        className={`document-dropzone ${isDraggingFile ? "is-dragging" : ""}`}
        onDragEnter={handleDragEnter}
        onDragLeave={handleDragLeave}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
      >
        <FileUp aria-hidden="true" size={22} />
        <span aria-live="polite">
          <strong>
            {isDraggingFile
              ? "Dépose le fichier ici"
              : "Importer des documents"}
          </strong>
          <small>
            {isDraggingFile
              ? "Relâche pour lancer l’analyse"
              : "Glisse-dépose un relevé PDF, CSV ou Excel, ou clique pour le choisir"}
          </small>
        </span>
        <input
          accept=".pdf,.csv,.xlsx,application/pdf,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          multiple
          onChange={(event) => {
            onAddDocuments(event.target.files);
            event.currentTarget.value = "";
          }}
          type="file"
        />
      </label>

      <div className="document-queue">
        <div className="queue-heading">
          <h3>
            {pluralize(
              documents.length,
              "Document importé",
              "Documents importés",
            )}
          </h3>
          <span>{formatNumber(documents.length)}</span>
        </div>
        {documents.length > 0 ? (
          <div className="document-list">
            {documents.map((document) => (
              <article className="document-row" key={document.id}>
                <div>
                  <strong>{document.name}</strong>
                  <small>
                    {document.kind} · {formatBytes(document.sizeBytes)} ·{" "}
                    {formatDate(document.addedAt.slice(0, 10))}
                  </small>
                  {document.transactionCount !== undefined ? (
                    <small>
                      {formatNumber(document.transactionCount)} transactions ·{" "}
                      {formatNumber(document.initialBalanceCount ?? 0)} montants
                      initiaux
                    </small>
                  ) : null}
                  {document.message ? <small>{document.message}</small> : null}
                </div>
                <span className={`status-badge status-${document.status}`}>
                  {documentStatusLabel(document.status)}
                </span>
              </article>
            ))}
          </div>
        ) : (
          <p className="empty-document-state">Aucun document en attente.</p>
        )}
        {documents.length > 0 ? (
          <div className="document-queue-actions">
            <button
              className="secondary-button import-cancel-button"
              onClick={onCancelImport}
              type="button"
            >
              <X aria-hidden="true" size={16} />
              Annuler l’import
            </button>
          </div>
        ) : null}
      </div>
    </section>
  );
}

function CsvColumnMappingPanel({
  documentId,
  inspection,
  onConfirm,
  source,
}: {
  documentId: string;
  inspection: CsvImportInspection;
  onConfirm: (documentId: string, mapping: CsvColumnMapping) => void;
  source: string;
}) {
  const [mapping, setMapping] = useState<CsvColumnMapping>(inspection.mapping);
  const fields: {
    key: keyof CsvColumnMapping;
    label: string;
    required: boolean;
  }[] = [
    { key: "dateIndex", label: "Date", required: true },
    { key: "descriptionIndex", label: "Description", required: true },
    { key: "amountIndex", label: "Montant", required: true },
    { key: "accountIndex", label: "Compte", required: false },
    { key: "categoryIndex", label: "Catégorie", required: false },
    { key: "referenceIndex", label: "Référence bancaire", required: false },
  ];
  const assignedIndexes = fields
    .map((field) => mapping[field.key])
    .filter((index): index is number => index !== undefined && index >= 0);
  const requiredFieldsAreMapped = fields
    .filter((field) => field.required)
    .every((field) => {
      const index = mapping[field.key];
      return index !== undefined && index >= 0;
    });
  const hasDuplicateMapping =
    new Set(assignedIndexes).size !== assignedIndexes.length;
  const mappingError = !requiredFieldsAreMapped
    ? "Associe les trois champs obligatoires."
    : hasDuplicateMapping
      ? "Une même colonne ne peut pas alimenter plusieurs champs."
      : "";

  function updateMapping(field: keyof CsvColumnMapping, value: string) {
    const index = value === "" ? undefined : Number(value);
    setMapping((current) => ({
      ...current,
      [field]: index,
    }));
  }

  return (
    <section className="csv-mapping-panel">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Association des colonnes</p>
          <h3>Vérifie la proposition pour {source}</h3>
          <p className="section-note">
            {formatNumber(inspection.headers.length)} colonnes détectées ·
            séparateur{" "}
            <strong>
              {inspection.delimiter === "\t"
                ? "tabulation"
                : inspection.delimiter}
            </strong>
          </p>
        </div>
        <span className="freshness-pill">
          <Sparkles aria-hidden="true" size={15} />
          Proposition automatique
        </span>
      </div>

      <div className="csv-mapping-list">
        {fields.map((field) => {
          const selectedIndex = mapping[field.key];
          const sampleValues =
            selectedIndex === undefined || selectedIndex < 0
              ? []
              : inspection.sampleRows
                  .map((row) => row[selectedIndex]?.trim())
                  .filter(Boolean)
                  .slice(0, 2);
          return (
            <label className="csv-mapping-row" key={field.key}>
              <span>
                <strong>{field.label}</strong>
                <small>{field.required ? "Obligatoire" : "Facultatif"}</small>
              </span>
              <select
                onChange={(event) =>
                  updateMapping(field.key, event.target.value)
                }
                value={
                  selectedIndex === undefined || selectedIndex < 0
                    ? ""
                    : String(selectedIndex)
                }
              >
                <option value="">
                  {field.required ? "Choisir une colonne…" : "Ne pas importer"}
                </option>
                {inspection.headers.map((header, index) => (
                  <option key={`${header}-${index}`} value={index}>
                    {header}
                  </option>
                ))}
              </select>
              <small className="csv-sample">
                {sampleValues.length > 0
                  ? sampleValues.join(" · ")
                  : "Aucun aperçu pour cette colonne"}
              </small>
            </label>
          );
        })}
      </div>

      <div className="csv-preview">
        <strong>Aperçu des premières lignes</strong>
        <div className="csv-preview-scroll">
          <table>
            <thead>
              <tr>
                {inspection.headers.map((header, index) => (
                  <th key={`${header}-${index}`}>{header}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {inspection.sampleRows.slice(0, 3).map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {inspection.headers.map((_, columnIndex) => (
                    <td key={columnIndex}>{row[columnIndex] || "—"}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="csv-mapping-actions">
        {mappingError ? (
          <span className="required-field-warning">{mappingError}</span>
        ) : null}
        <button
          className="primary-button"
          disabled={Boolean(mappingError)}
          onClick={() => onConfirm(documentId, mapping)}
          type="button"
        >
          <Check aria-hidden="true" size={16} />
          Valider et analyser
        </button>
      </div>
    </section>
  );
}

function ImportAnalysisPanel({
  accountOptions,
  accountsLocked,
  analysis,
  duplicateCount,
  onReassignAccount,
  onValidateAccount,
  validatedAccountIds,
}: {
  accountOptions: string[];
  accountsLocked: boolean;
  analysis: SpreadsheetImportAnalysis;
  duplicateCount: number;
  onReassignAccount: (sourceAccountId: string, targetAccountId: string) => void;
  onValidateAccount: (accountId: string) => void;
  validatedAccountIds: string[];
}) {
  const unsupportedTables = analysis.skippedSheets.filter(
    (sheet) => sheet.reason === "account_column_missing",
  );
  const detectedAccountIds = getDetectedImportAccountIds(analysis);
  const selectableAccountIds = [
    ...new Set([...accountOptions, ...detectedAccountIds]),
  ].sort((left, right) => left.localeCompare(right, "fr-BE"));
  return (
    <section className="import-analysis-panel">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Analyse terminée</p>
          <h3>
            {formatNumber(analysis.transactions.length)} transactions détectées
          </h3>
        </div>
        <span className="freshness-pill">
          <ShieldCheck aria-hidden="true" size={15} />
          Traitement local
        </span>
      </div>

      <div
        className="summary-strip"
        aria-label="Résumé de l'analyse du document"
      >
        <Metric
          label="Transactions"
          value={analysis.transactions.length}
          tone="neutral"
        />
        <Metric
          label="Comptes"
          value={detectedAccountIds.length}
          tone="neutral"
        />
        <Metric
          label="Doublons possibles"
          value={duplicateCount}
          tone={duplicateCount ? "warning" : "success"}
        />
        <Metric
          label="Catégories source"
          value={analysis.categoryLabels.length}
          tone="neutral"
        />
      </div>

      <div className="import-account-validation">
        <div>
          <p className="eyebrow">Validation obligatoire</p>
          <h3>Vérifie le compte de destination</h3>
          <p>
            Le compte a été déduit du document. Corrige-le si nécessaire, puis
            valide-le avant d’importer les transactions.
          </p>
        </div>
        <div className="initial-balance-grid">
          {detectedAccountIds.map((accountId) => {
            const proposal = analysis.initialBalanceProposals.find(
              (candidate) => candidate.accountId === accountId,
            );
            const isValidated = validatedAccountIds.includes(accountId);
            return (
              <article
                className={`initial-balance-card import-account-card ${
                  isValidated ? "is-validated" : "requires-validation"
                }`}
                key={accountId}
              >
                <label>
                  Compte de destination
                  <select
                    disabled={accountsLocked}
                    onChange={(event) =>
                      onReassignAccount(accountId, event.target.value)
                    }
                    value={accountId}
                  >
                    {selectableAccountIds.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </label>
                {proposal ? (
                  <small>
                    Valeur initiale proposée :{" "}
                    {formatAmount(proposal.amountCents)} ·{" "}
                    {proposal.explanation}
                  </small>
                ) : null}
                <button
                  className={
                    isValidated ? "secondary-button" : "primary-button"
                  }
                  disabled={accountsLocked || isValidated}
                  onClick={() => onValidateAccount(accountId)}
                  type="button"
                >
                  <Check aria-hidden="true" size={16} />
                  {isValidated ? "Compte validé" : "Valider ce compte"}
                </button>
              </article>
            );
          })}
        </div>
        {accountsLocked ? (
          <p className="section-note">
            Le compte ne peut plus être changé après la validation d’une
            transaction.
          </p>
        ) : null}
      </div>

      {unsupportedTables.length > 0 ? (
        <p className="section-note">
          {formatNumber(unsupportedTables.length)} table(s) annexe(s)
          ignorée(s), car aucune colonne de compte n’a été trouvée :{" "}
          {unsupportedTables.map((sheet) => sheet.name).join(", ")}.
        </p>
      ) : null}
    </section>
  );
}

function documentStatusLabel(status: ImportedDocument["status"]): string {
  switch (status) {
    case "queued":
      return "À analyser";
    case "analyzing":
      return "Analyse…";
    case "awaiting_mapping":
      return "Colonnes à valider";
    case "ready_for_review":
      return "Prêt";
    case "error":
      return "Erreur";
  }
}

function getDetectedImportAccountIds(
  analysis: SpreadsheetImportAnalysis,
): string[] {
  return [
    ...new Set([
      ...analysis.transactions.map((transaction) => transaction.accountId),
      ...analysis.initialBalanceProposals.map((proposal) => proposal.accountId),
    ]),
  ].sort((left, right) => left.localeCompare(right, "fr-BE"));
}

function DataExportPanel({
  categoryCount,
  onExportCsv,
  onExportUserData,
  onExportXlsx,
  onImportUserData,
  tagCount,
  transactionCount,
  transferMessage,
  userDataFilePath,
}: {
  categoryCount: number;
  onExportCsv: () => void;
  onExportUserData: () => void;
  onExportXlsx: () => void;
  onImportUserData: (file: File | undefined) => void;
  tagCount: number;
  transactionCount: number;
  transferMessage: string;
  userDataFilePath: string | undefined;
}) {
  return (
    <section className="data-export-panel">
      <div className="export-panel-copy">
        <span className="export-icon">
          <FileDown aria-hidden="true" size={20} />
        </span>
        <div>
          <p className="eyebrow">Exportation</p>
          <h3>Exporter les données privées</h3>
          <p>
            Le fichier my_budget.dodo contient toutes les données privées
            utilisées par BudgetApp.
          </p>
          {userDataFilePath ? (
            <small>Fichier actif : {userDataFilePath}</small>
          ) : null}
        </div>
      </div>

      <div className="export-stats" aria-label="Contenu exportable">
        <span>{formatCount(transactionCount, "transaction")}</span>
        <span>{formatCount(categoryCount, "catégorie")}</span>
        <span>{formatCount(tagCount, "tag")}</span>
      </div>

      <div className="export-actions">
        <label className="secondary-button export-button">
          <FileUp aria-hidden="true" size={16} />
          Restaurer un backup
          <input
            accept=".dodo,.json,.budgetapp.json,application/json"
            className="visually-hidden"
            onChange={(event) => {
              onImportUserData(event.target.files?.[0]);
              event.target.value = "";
            }}
            type="file"
          />
        </label>
        <button
          className="primary-button export-button"
          onClick={onExportUserData}
          type="button"
        >
          <FileDown aria-hidden="true" size={16} />
          Backup privé
        </button>
        <button
          className="secondary-button export-button"
          onClick={onExportCsv}
          type="button"
        >
          <FileDown aria-hidden="true" size={16} />
          Export CSV
        </button>
        <button
          className="primary-button export-button"
          onClick={onExportXlsx}
          type="button"
        >
          <FileSpreadsheet aria-hidden="true" size={16} />
          Export XLSX
        </button>
      </div>
      {transferMessage ? (
        <p className="export-status-message" role="status">
          <Check aria-hidden="true" size={16} />
          {transferMessage}
        </p>
      ) : null}
    </section>
  );
}

function ReviewPanel({
  accountOptions,
  accountValidated,
  categories,
  existingTransactions,
  row,
  tagCatalog,
  onChange,
  onChangeAccount,
  onChangeDetails,
  onConfirm,
  onConfirmAsNew,
  onMarkAsExisting,
  onPrepareExistingUpdate,
  onQuickCreateCategory,
  onQuickCreateSubcategory,
  onQuickCreateTag,
  onReject,
  onRestore,
  onSkipExisting,
  onUndoConfirmation,
  onUseExistingAsTemplate,
}: {
  accountOptions: string[];
  accountValidated: boolean;
  categories: CategoryDefinition[];
  existingTransactions: BudgetTransaction[];
  row: ReviewRow;
  tagCatalog: string[];
  onChange: (classification: TransactionClassification) => void;
  onChangeAccount: (accountId: string) => void;
  onChangeDetails: (
    patch: Partial<Pick<ReviewRow, "description" | "beneficiary">>,
  ) => void;
  onConfirm: () => void;
  onConfirmAsNew: () => void;
  onMarkAsExisting: (existingTransactionId: string) => void;
  onPrepareExistingUpdate: (existingTransactionId: string) => void;
  onQuickCreateCategory: (name: string) => string | undefined;
  onQuickCreateSubcategory: (
    categoryId: string,
    name: string,
  ) => string | undefined;
  onQuickCreateTag: (name: string) => string | undefined;
  onReject: () => void;
  onRestore: () => void;
  onSkipExisting: () => void;
  onUndoConfirmation: () => void;
  onUseExistingAsTemplate: (existingTransactionId: string) => void;
}) {
  const [existingTransactionSearch, setExistingTransactionSearch] =
    useState("");
  const [existingMatchTab, setExistingMatchTab] = useState<
    "suggestions" | "all"
  >("suggestions");
  const [minimumConfidencePercent, setMinimumConfidencePercent] = useState(25);
  const [accountOnly, setAccountOnly] = useState(true);
  const [comparisonLimit, setComparisonLimit] = useState(50);
  const [comparisonDate, setComparisonDate] = useState("");
  useEffect(() => {
    setComparisonLimit(50);
  }, [
    existingTransactionSearch,
    existingMatchTab,
    accountOnly,
    minimumConfidencePercent,
    comparisonDate,
    row.id,
  ]);
  useEffect(() => {
    setExistingTransactionSearch("");
    setExistingMatchTab("suggestions");
    setMinimumConfidencePercent(25);
    setAccountOnly(true);
    setComparisonDate("");
  }, [row.id]);
  const confidencePercent = row.suggestion
    ? Math.round(row.suggestion.confidence * 100)
    : 0;
  const isConfirmed = row.rowStatus === "confirmed_by_user";
  const isIgnored = row.rowStatus === "proposal_rejected";
  const isExistingTransaction = row.importReviewKind !== "new_transaction";
  const matchedExistingTransaction = row.existingTransactionId
    ? existingTransactions.find(
        (transaction) => transaction.id === row.existingTransactionId,
      )
    : undefined;
  const matchedExistingClassification = matchedExistingTransaction
    ? classificationFromBudgetTransaction(
        matchedExistingTransaction,
        categories,
      )
    : undefined;
  const matchedExistingCategory = matchedExistingTransaction
    ? categories.find(
        (category) => category.id === matchedExistingTransaction.categoryId,
      )
    : undefined;
  const matchedExistingCustomFields = Object.entries(
    matchedExistingTransaction?.customFields ?? {},
  ).map(([fieldId, value]) => ({
    label:
      matchedExistingCategory?.customFields?.find(
        (field) => field.id === fieldId,
      )?.label ?? fieldId,
    value,
  }));
  const matchedExistingSource = matchedExistingTransaction
    ? [
        matchedExistingTransaction.source,
        matchedExistingTransaction.sourceSheet,
        matchedExistingTransaction.sourceRowNumber
          ? `ligne ${matchedExistingTransaction.sourceRowNumber}`
          : undefined,
      ]
        .filter(Boolean)
        .join(" · ")
    : "";
  const isExistingImprovement = row.importReviewKind === "existing_improvement";
  const originalClassification = row.originalClassification;
  const descriptionChanged =
    isExistingImprovement &&
    normalizeSearch(row.description) !==
      normalizeSearch(row.originalDescription ?? "");
  const beneficiaryChanged =
    isExistingImprovement &&
    normalizeSearch(
      row.classification.normalizedBeneficiary ?? row.beneficiary ?? "",
    ) !== normalizeSearch(originalClassification?.normalizedBeneficiary ?? "");
  const categoryChanged =
    isExistingImprovement &&
    normalizeSearch(row.classification.category) !==
      normalizeSearch(originalClassification?.category ?? "");
  const subcategoryChanged =
    isExistingImprovement &&
    normalizeSearch(row.classification.subcategory ?? "") !==
      normalizeSearch(originalClassification?.subcategory ?? "");
  const tagsChanged =
    isExistingImprovement &&
    normalizedTagComparisonKey(row.classification.tags) !==
      normalizedTagComparisonKey(originalClassification?.tags ?? []);
  const noteChanged =
    isExistingImprovement && Boolean(row.classification.note?.trim());
  const selectedCategory = findCategoryByClassificationLabel(
    row.classification.category,
    categories,
  );
  const sortedCategories = categories
    .filter((category) => !category.archived)
    .sort((left, right) => left.name.localeCompare(right.name, "fr-BE"));
  const sortedSubcategories = [...(selectedCategory?.subcategories ?? [])]
    .filter((subcategory) => !subcategory.archived)
    .sort((left, right) => left.name.localeCompare(right.name, "fr-BE"));
  const sortedTags = [...tagCatalog].sort((left, right) =>
    left.localeCompare(right, "fr-BE"),
  );
  const selectableAccountIds = [
    ...new Set([...accountOptions, row.accountId]),
  ].sort((left, right) => left.localeCompare(right, "fr-BE"));
  const candidateConfidenceById = new Map(
    row.candidateMatches.map((candidate) => [
      candidate.existingTransactionId,
      candidate.confidence,
    ]),
  );
  const suggestionSourceTransactionId =
    row.suggestion?.matchedEntryId.startsWith("transaction-")
      ? row.suggestion.matchedEntryId.replace(/^transaction-/, "")
      : undefined;
  const primaryCandidate =
    row.candidateMatches.find(
      (candidate) =>
        candidate.existingTransactionId === suggestionSourceTransactionId,
    ) ?? row.candidateMatches[0];
  const primaryCandidateId = primaryCandidate?.existingTransactionId;
  const primaryCandidateIsSuggestionSource =
    Boolean(suggestionSourceTransactionId) &&
    primaryCandidateId === suggestionSourceTransactionId;
  const normalizedExistingSearch = normalizeSearch(existingTransactionSearch);
  const suggestedTransactionIds = new Set(
    row.candidateMatches
      .filter(
        (candidate) => candidate.confidence * 100 >= minimumConfidencePercent,
      )
      .map((candidate) => candidate.existingTransactionId),
  );
  const matchingTransactions = existingTransactions
    .filter(
      (transaction) => !accountOnly || transaction.accountId === row.accountId,
    )
    .filter(
      (transaction) => !comparisonDate || transaction.date === comparisonDate,
    )
    .filter((transaction) =>
      existingMatchTab === "all"
        ? true
        : suggestedTransactionIds.has(transaction.id),
    )
    .filter((transaction) =>
      matchesImportSearch(transaction, existingTransactionSearch, categories),
    )
    .sort((left, right) => {
      if (existingMatchTab === "suggestions") {
        return (
          (candidateConfidenceById.get(right.id) ?? 0) -
            (candidateConfidenceById.get(left.id) ?? 0) ||
          right.date.localeCompare(left.date)
        );
      }
      return (
        right.date.localeCompare(left.date) ||
        right.id.localeCompare(left.id, "fr-BE")
      );
    });
  const comparisonTransactions = matchingTransactions.slice(0, comparisonLimit);
  const customFields = selectedCategory?.customFields ?? [];
  const missingRequiredCustomFieldCount = customFields.filter(
    (field) =>
      field.required && !row.classification.customFields?.[field.id]?.trim(),
  ).length;
  const canConfirm =
    accountValidated &&
    row.rowStatus !== "no_change" &&
    Boolean(row.classification.category.trim()) &&
    missingRequiredCustomFieldCount === 0;
  const canCreateAsNew =
    accountValidated &&
    Boolean(row.classification.category.trim()) &&
    missingRequiredCustomFieldCount === 0;

  function patchClassification(patch: Partial<TransactionClassification>) {
    onChange({
      ...row.classification,
      ...patch,
      tags: patch.tags ?? row.classification.tags,
      customFields: patch.customFields ?? row.classification.customFields,
    });
  }

  function patchCustomFieldValue(fieldId: string, value: string) {
    patchClassification({
      customFields: {
        ...(row.classification.customFields ?? {}),
        [fieldId]: value,
      },
    });
  }

  function customFieldChanged(fieldId: string): boolean {
    return (
      isExistingImprovement &&
      normalizeSearch(row.classification.customFields?.[fieldId] ?? "") !==
        normalizeSearch(originalClassification?.customFields?.[fieldId] ?? "")
    );
  }

  return (
    <article className="review-panel">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Transaction sélectionnée</p>
          <h2>{row.description}</h2>
          <p className="selected-transaction-meta">
            <CalendarDays aria-hidden="true" size={15} />
            {formatDate(row.date)}
            <span>·</span>
            <strong className={row.amountCents < 0 ? "outflow" : "inflow"}>
              {formatAmount(row.amountCents)}
            </strong>
          </p>
        </div>
        <StatusBadge status={row.rowStatus} />
      </div>

      {!accountValidated ? (
        <div className="inline-confirmation-panel" role="alert">
          <div>
            <strong>Compte de destination à valider</strong>
            <p>
              Vérifie le compte détecté dans le résumé d’analyse avant de
              confirmer cette transaction.
            </p>
          </div>
        </div>
      ) : null}

      <div className="review-panel-columns">
        <aside className="review-insight-column">
          <LearningSuggestions
            row={row}
            categories={categories}
            onApply={onChange}
            disabled={
              isConfirmed ||
              isIgnored ||
              row.importReviewKind === "existing_unchanged"
            }
          />
          {isExistingTransaction ? (
            <div className="existing-transaction-notice" role="status">
              <CircleAlert aria-hidden="true" size={20} />
              <div className="existing-transaction-notice-content">
                <div className="existing-transaction-notice-heading">
                  <strong>Transaction déjà présente dans l’application</strong>
                  <span>
                    {row.importReviewKind === "existing_unchanged"
                      ? "Aucune nouvelle dépense ne sera créée et aucune correction n’est nécessaire."
                      : "La confirmation mettra uniquement à jour cette transaction, sans créer de doublon."}
                  </span>
                </div>
                {matchedExistingTransaction ? (
                  <dl className="existing-transaction-details">
                    <div>
                      <dt>Date</dt>
                      <dd>{formatDate(matchedExistingTransaction.date)}</dd>
                    </div>
                    <div>
                      <dt>Montant</dt>
                      <dd
                        className={
                          matchedExistingTransaction.amountCents < 0
                            ? "outflow"
                            : "inflow"
                        }
                      >
                        {formatAmount(matchedExistingTransaction.amountCents)}
                      </dd>
                    </div>
                    <div>
                      <dt>Compte</dt>
                      <dd>{matchedExistingTransaction.accountId}</dd>
                    </div>
                    <div>
                      <dt>Bénéficiaire</dt>
                      <dd>
                        {matchedExistingTransaction.beneficiary ||
                          "Non renseigné"}
                      </dd>
                    </div>
                    <div className="wide-detail">
                      <dt>Description</dt>
                      <dd>{matchedExistingTransaction.description}</dd>
                    </div>
                    <div className="wide-detail">
                      <dt>Libellé bancaire original</dt>
                      <dd>
                        {matchedExistingTransaction.originalBankLabel ||
                          "Non renseigné"}
                      </dd>
                    </div>
                    <div>
                      <dt>Catégorie</dt>
                      <dd>
                        {matchedExistingClassification?.category ||
                          "Sans catégorie"}
                      </dd>
                    </div>
                    <div>
                      <dt>Sous-catégorie</dt>
                      <dd>
                        {matchedExistingClassification?.subcategory || "Aucune"}
                      </dd>
                    </div>
                    <div className="wide-detail">
                      <dt>Tags</dt>
                      <dd>
                        {matchedExistingTransaction.tags.length > 0
                          ? matchedExistingTransaction.tags.join(", ")
                          : "Aucun"}
                      </dd>
                    </div>
                    {matchedExistingCustomFields.length > 0 ? (
                      <div className="wide-detail">
                        <dt>Champs personnalisés</dt>
                        <dd>
                          {matchedExistingCustomFields
                            .map((field) => `${field.label} : ${field.value}`)
                            .join(" · ")}
                        </dd>
                      </div>
                    ) : null}
                    <div className="wide-detail">
                      <dt>Source</dt>
                      <dd>{matchedExistingSource || "Non renseignée"}</dd>
                    </div>
                    <div className="wide-detail">
                      <dt>Identifiant</dt>
                      <dd className="transaction-technical-id">
                        {matchedExistingTransaction.id}
                      </dd>
                    </div>
                  </dl>
                ) : (
                  <p>
                    Une transaction existante possède la même date et le même
                    montant.
                  </p>
                )}
              </div>
            </div>
          ) : null}
          {row.importReviewKind === "existing_unchanged" ? (
            <div className="suggestion-band is-existing-transaction">
              <div className="suggestion-score">
                <ShieldCheck aria-hidden="true" size={18} />
                <strong>OK</strong>
                <span>déjà présente</span>
              </div>
              <div className="suggestion-details">
                <p>
                  La transaction du PDF correspond à une transaction existante
                  déjà correctement décrite et classée. Aucune modification
                  n’est proposée.
                </p>
              </div>
            </div>
          ) : row.suggestion ? (
            <div className="suggestion-band">
              <div className="suggestion-score">
                <Sparkles aria-hidden="true" size={18} />
                <strong>{confidencePercent} %</strong>
                <span>confiance</span>
              </div>
              <div className="suggestion-details">
                <p>
                  Champs préremplis automatiquement à partir de{" "}
                  {Math.round(AUTO_FILL_CONFIDENCE * 100)} % de confiance.
                  Vérifie-les avant de confirmer.
                </p>
                <ul>
                  {row.suggestion.reasons.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
                <div className="score-components" aria-label="Détail du score">
                  {row.suggestion.components.map((component) => (
                    <div
                      className={`score-component ${
                        component.key === "amount" ||
                        component.key === "date_frequency"
                          ? "is-priority"
                          : ""
                      }`}
                      key={component.key}
                    >
                      <span>
                        {component.label}
                        {component.key === "amount" ||
                        component.key === "date_frequency" ? (
                          <small>
                            Critère prioritaire · poids{" "}
                            {Math.round(component.weight * 100)} %
                          </small>
                        ) : null}
                      </span>
                      <progress
                        max={100}
                        value={Math.round(component.score * 100)}
                      />
                      <strong>{Math.round(component.score * 100)} %</strong>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : row.candidateMatches[0] ? (
            <div className="suggestion-band is-low-confidence">
              <div className="suggestion-score">
                <CircleAlert aria-hidden="true" size={18} />
                <strong>
                  {Math.round(row.candidateMatches[0].confidence * 100)} %
                </strong>
                <span>meilleur score</span>
              </div>
              <div className="suggestion-details">
                <strong>
                  Score insuffisant pour une suggestion automatique
                </strong>
                <p>
                  Plusieurs transactions ressortent tout de même de
                  l’historique. Compare-les ci-dessous pour choisir un doublon
                  éventuel ou un modèle.
                </p>
                <ul>
                  {row.candidateMatches[0].reasons.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
                <div
                  className="score-components"
                  aria-label="Détail du meilleur score"
                >
                  {row.candidateMatches[0].components.map((component) => (
                    <div
                      className={`score-component ${
                        component.key === "amount" ||
                        component.key === "date_frequency"
                          ? "is-priority"
                          : ""
                      }`}
                      key={component.key}
                    >
                      <span>
                        {component.label}
                        {component.key === "amount" ||
                        component.key === "date_frequency" ? (
                          <small>
                            Critère prioritaire · poids{" "}
                            {Math.round(component.weight * 100)} %
                          </small>
                        ) : null}
                      </span>
                      <progress
                        max={100}
                        value={Math.round(component.score * 100)}
                      />
                      <strong>{Math.round(component.score * 100)} %</strong>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="empty-suggestion">
              <CircleAlert aria-hidden="true" size={18} />
              <span>Aucune proposition fiable pour cette ligne.</span>
            </div>
          )}

          <section className="existing-match-panel">
            <div className="existing-match-heading">
              <div>
                <p className="eyebrow">Comparaison manuelle</p>
                <h3>Choisir une transaction correspondante</h3>
              </div>
              <span>
                {formatCount(
                  matchingTransactions.length,
                  existingMatchTab === "suggestions" ? "candidate" : "résultat",
                )}
              </span>
            </div>
            <div
              className="existing-match-tabs"
              role="tablist"
              aria-label="Source des comparaisons"
            >
              <button
                aria-selected={existingMatchTab === "suggestions"}
                className={
                  existingMatchTab === "suggestions" ? "is-active" : ""
                }
                onClick={() => setExistingMatchTab("suggestions")}
                role="tab"
                type="button"
              >
                Suggestions
              </button>
              <button
                aria-selected={existingMatchTab === "all"}
                className={existingMatchTab === "all" ? "is-active" : ""}
                onClick={() => setExistingMatchTab("all")}
                role="tab"
                type="button"
              >
                Historique du compte
              </button>
            </div>
            {existingMatchTab === "suggestions" ? (
              <label className="existing-confidence-control">
                <span>
                  Seuil minimum de confiance
                  <strong>{minimumConfidencePercent} %</strong>
                </span>
                <input
                  max="90"
                  min="5"
                  onChange={(event) =>
                    setMinimumConfidencePercent(Number(event.target.value))
                  }
                  step="5"
                  type="range"
                  value={minimumConfidencePercent}
                />
                <small>
                  Baisse le seuil pour afficher des rapprochements moins
                  évidents.
                </small>
              </label>
            ) : (
              <p className="existing-match-help">
                Toutes les opérations du compte {row.accountId}, des plus
                récentes aux plus anciennes. La recherche parcourt tout
                l’historique.
              </p>
            )}
            <label className="toggle-line">
              <input
                type="checkbox"
                checked={accountOnly}
                onChange={(event) => setAccountOnly(event.target.checked)}
              />
              Compte {row.accountId} uniquement
            </label>
            <label className="existing-match-date">
              Date de l’opération
              <input
                type="date"
                value={comparisonDate}
                onChange={(event) => setComparisonDate(event.target.value)}
              />
              {comparisonDate ? (
                <button
                  className="compact-button"
                  type="button"
                  onClick={() => setComparisonDate("")}
                >
                  Effacer la date
                </button>
              ) : null}
            </label>
            <label className="existing-match-search">
              {existingMatchTab === "all"
                ? "Rechercher dans toutes les transactions"
                : "Filtrer les suggestions affichées"}
              <span>
                <Search aria-hidden="true" size={16} />
                <input
                  onChange={(event) =>
                    setExistingTransactionSearch(event.target.value)
                  }
                  placeholder="Date (31/12/2026), libellé, montant, catégorie…"
                  value={existingTransactionSearch}
                />
              </span>
            </label>
            {existingMatchTab === "suggestions" &&
            !normalizedExistingSearch &&
            comparisonTransactions.length > 0 ? (
              <p className="existing-match-help">
                {primaryCandidateIsSuggestionSource
                  ? "La transaction mise en évidence est celle utilisée pour préremplir les champs proposés."
                  : row.suggestion
                    ? "La transaction mise en évidence a le meilleur score de comparaison disponible. La suggestion appliquée provient de l’historique appris."
                    : "La transaction mise en évidence a le meilleur score disponible. Le seuil de préremplissage n’est pas atteint."}
              </p>
            ) : null}
            <div className="existing-match-list">
              {comparisonTransactions.length > 0 ? (
                comparisonTransactions.map((transaction) => {
                  const classification = classificationFromBudgetTransaction(
                    transaction,
                    categories,
                  );
                  const candidateMatch = row.candidateMatches.find(
                    (candidate) =>
                      candidate.existingTransactionId === transaction.id,
                  );
                  const confidence = candidateMatch?.confidence;
                  const hasExactAmount = candidateMatch?.components.some(
                    (component) =>
                      component.key === "amount" && component.score === 1,
                  );
                  const hasExactDate =
                    candidateMatch?.components.some(
                      (component) =>
                        component.key === "date_frequency" &&
                        component.score === 1,
                    ) && transaction.date === row.date;
                  const isSelectedMatch =
                    row.importReviewKind !== "new_transaction" &&
                    row.existingTransactionId === transaction.id;
                  const isPrimaryCandidate =
                    existingMatchTab === "suggestions" &&
                    !normalizedExistingSearch &&
                    primaryCandidateId === transaction.id;
                  return (
                    <article
                      aria-label={
                        isPrimaryCandidate
                          ? primaryCandidateIsSuggestionSource
                            ? "Transaction source de la suggestion appliquée"
                            : "Transaction avec le meilleur score de comparaison"
                          : undefined
                      }
                      className={`existing-match-card ${isSelectedMatch ? "is-selected" : ""} ${
                        isPrimaryCandidate ? "is-primary-candidate" : ""
                      }`}
                      key={transaction.id}
                    >
                      {isPrimaryCandidate ? (
                        <div className="primary-candidate-badge">
                          <Sparkles aria-hidden="true" size={14} />
                          <strong>
                            {primaryCandidateIsSuggestionSource
                              ? "Suggestion appliquée"
                              : "Meilleur score"}
                          </strong>
                          {confidence !== undefined ? (
                            <span>
                              {Math.round(confidence * 100)} % de confiance
                            </span>
                          ) : null}
                        </div>
                      ) : null}
                      {hasExactAmount || hasExactDate ? (
                        <div
                          className={`match-signal-row ${
                            hasExactAmount && hasExactDate
                              ? "is-very-strong"
                              : ""
                          }`}
                        >
                          {hasExactAmount ? (
                            <span>Montant identique · critère prioritaire</span>
                          ) : null}
                          {hasExactDate ? (
                            <span>Même date · critère prioritaire</span>
                          ) : null}
                          {hasExactAmount && hasExactDate ? (
                            <strong>Correspondance très probable</strong>
                          ) : null}
                        </div>
                      ) : null}
                      <div className="existing-match-main">
                        <div>
                          <strong>{transaction.description}</strong>
                          <span>
                            {formatDate(transaction.date)} ·{" "}
                            {transaction.accountId} ·{" "}
                            {classification.category || "Sans catégorie"}
                            {classification.subcategory
                              ? ` / ${classification.subcategory}`
                              : ""}
                          </span>
                        </div>
                        <div className="existing-match-amount">
                          {confidence !== undefined ? (
                            <span>{Math.round(confidence * 100)} %</span>
                          ) : null}
                          <strong>
                            {formatAmount(transaction.amountCents)}
                          </strong>
                        </div>
                      </div>
                      {transaction.beneficiary ||
                      transaction.tags.length > 0 ? (
                        <p>
                          {[transaction.beneficiary, ...transaction.tags]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      ) : null}
                      <div className="existing-match-actions">
                        <button
                          className="secondary-button"
                          disabled={isConfirmed}
                          onClick={() =>
                            onUseExistingAsTemplate(transaction.id)
                          }
                          type="button"
                        >
                          Utiliser comme modèle
                        </button>
                        <button
                          className="primary-button"
                          disabled={isConfirmed || isSelectedMatch}
                          onClick={() => onMarkAsExisting(transaction.id)}
                          type="button"
                        >
                          {isSelectedMatch
                            ? "Correspondance choisie"
                            : "C’est la même transaction"}
                        </button>
                        <button
                          className="secondary-button update-existing-match-button"
                          disabled={isConfirmed}
                          onClick={() =>
                            onPrepareExistingUpdate(transaction.id)
                          }
                          type="button"
                        >
                          Mettre à jour
                        </button>
                      </div>
                    </article>
                  );
                })
              ) : (
                <p className="empty-existing-match">
                  {normalizedExistingSearch
                    ? "Aucune transaction existante ne correspond à cette recherche."
                    : existingMatchTab === "suggestions"
                      ? "Aucun candidat à ce seuil. Baisse-le ou ouvre l’onglet Historique du compte."
                      : "Aucune transaction disponible dans l’historique."}
                </p>
              )}
            </div>
            {matchingTransactions.length > comparisonTransactions.length ? (
              <button
                className="secondary-button"
                type="button"
                onClick={() => setComparisonLimit((limit) => limit + 50)}
              >
                Afficher les suivantes ({comparisonTransactions.length} /{" "}
                {matchingTransactions.length})
              </button>
            ) : null}
          </section>
        </aside>

        <div className="review-edit-column">
          <fieldset
            className="review-edit-fields"
            disabled={isConfirmed || isIgnored}
          >
            <div className="field-grid">
              <label className="wide-field import-account-destination-field">
                Compte de destination
                <select
                  onChange={(event) => onChangeAccount(event.target.value)}
                  value={row.accountId}
                >
                  {selectableAccountIds.map((accountId) => (
                    <option key={accountId} value={accountId}>
                      {accountId}
                    </option>
                  ))}
                </select>
                <small>
                  Ce choix concerne uniquement cette transaction et recalcule
                  ses correspondances.
                </small>
              </label>
              <label
                className={`wide-field ${descriptionChanged ? "has-proposed-change" : ""}`}
              >
                <ProposedChangeLabel changed={descriptionChanged}>
                  Description proposée
                </ProposedChangeLabel>
                <input
                  value={row.description}
                  onChange={(event) =>
                    onChangeDetails({ description: event.target.value })
                  }
                  placeholder="Description claire pour le budget"
                />
              </label>
              <label className="wide-field">
                Libellé bancaire original
                <textarea readOnly rows={2} value={row.importedDescription} />
              </label>
              <div
                className={`import-classification-field ${
                  categoryChanged ? "has-proposed-change" : ""
                }`}
              >
                <label>
                  <ProposedChangeLabel changed={categoryChanged}>
                    Catégorie
                  </ProposedChangeLabel>
                  <select
                    value={row.classification.category}
                    onChange={(event) => {
                      const category = findCategoryByClassificationLabel(
                        event.target.value,
                        categories,
                      );
                      patchClassification({
                        category: event.target.value,
                        customFields: pruneCustomFieldValues(
                          row.classification.customFields,
                          category?.customFields ?? [],
                        ),
                      });
                    }}
                  >
                    <option value="">À compléter</option>
                    {sortedCategories.map((category) => (
                      <option key={category.id} value={category.name}>
                        {category.name}
                      </option>
                    ))}
                  </select>
                </label>
                <QuickCreateControl
                  actionLabel="Nouvelle catégorie"
                  onCreate={(name) => {
                    const createdName = onQuickCreateCategory(name);
                    if (!createdName) {
                      return false;
                    }
                    patchClassification({
                      category: createdName,
                      subcategory: undefined,
                      customFields: undefined,
                    });
                    return true;
                  }}
                  placeholder="Nom de la catégorie"
                />
              </div>
              <div
                className={`import-classification-field ${
                  subcategoryChanged ? "has-proposed-change" : ""
                }`}
              >
                <label>
                  <ProposedChangeLabel changed={subcategoryChanged}>
                    Sous-catégorie
                  </ProposedChangeLabel>
                  <select
                    disabled={!selectedCategory}
                    value={row.classification.subcategory ?? ""}
                    onChange={(event) =>
                      patchClassification({ subcategory: event.target.value })
                    }
                  >
                    <option value="">
                      {selectedCategory
                        ? "Aucune sous-catégorie"
                        : "Choisis une catégorie"}
                    </option>
                    {sortedSubcategories.map((subcategory) => (
                      <option key={subcategory.id} value={subcategory.name}>
                        {subcategory.name}
                      </option>
                    ))}
                  </select>
                </label>
                <QuickCreateControl
                  actionLabel="Nouvelle sous-catégorie"
                  disabled={!selectedCategory}
                  disabledHint="Choisis d’abord une catégorie"
                  onCreate={(name) => {
                    if (!selectedCategory) {
                      return false;
                    }
                    const createdName = onQuickCreateSubcategory(
                      selectedCategory.id,
                      name,
                    );
                    if (!createdName) {
                      return false;
                    }
                    patchClassification({ subcategory: createdName });
                    return true;
                  }}
                  placeholder="Nom de la sous-catégorie"
                />
              </div>
              <label
                className={`beneficiary-field ${beneficiaryChanged ? "has-proposed-change" : ""}`}
              >
                <ProposedChangeLabel changed={beneficiaryChanged}>
                  Bénéficiaire normalisé
                </ProposedChangeLabel>
                <input
                  value={
                    row.classification.normalizedBeneficiary ??
                    row.beneficiary ??
                    ""
                  }
                  onChange={(event) => {
                    onChangeDetails({ beneficiary: event.target.value });
                    patchClassification({
                      normalizedBeneficiary: event.target.value,
                    });
                  }}
                  placeholder="Optionnel"
                />
              </label>
              <div
                className={`tag-editor-field ${tagsChanged ? "has-proposed-change" : ""}`}
              >
                <label>
                  <ProposedChangeLabel changed={tagsChanged}>
                    Tags
                  </ProposedChangeLabel>
                  <select
                    onChange={(event) => {
                      if (!event.target.value) {
                        return;
                      }
                      patchClassification({
                        tags: mergeTagCatalog(row.classification.tags, [
                          event.target.value,
                        ]),
                      });
                      event.target.value = "";
                    }}
                    value=""
                  >
                    <option value="">Ajouter un tag existant…</option>
                    {sortedTags
                      .filter(
                        (tag) =>
                          !row.classification.tags.some((selectedTag) =>
                            areTagsEqual(selectedTag, tag),
                          ),
                      )
                      .map((tag) => (
                        <option key={tag} value={tag}>
                          {tag}
                        </option>
                      ))}
                  </select>
                </label>
                {row.classification.tags.length > 0 ? (
                  <div
                    className="selected-tag-row"
                    aria-label="Tags sélectionnés"
                  >
                    {row.classification.tags
                      .slice()
                      .sort((left, right) => left.localeCompare(right, "fr-BE"))
                      .map((tag) => (
                        <button
                          className="selected-tag-chip"
                          key={tag}
                          onClick={() =>
                            patchClassification({
                              tags: row.classification.tags.filter(
                                (selectedTag) =>
                                  !areTagsEqual(selectedTag, tag),
                              ),
                            })
                          }
                          title={`Retirer le tag ${tag}`}
                          type="button"
                        >
                          {tag}
                          <X aria-hidden="true" size={13} />
                        </button>
                      ))}
                  </div>
                ) : null}
                <QuickCreateControl
                  actionLabel="Nouveau tag"
                  onCreate={(name) => {
                    const createdName = onQuickCreateTag(name);
                    if (!createdName) {
                      return false;
                    }
                    patchClassification({
                      tags: mergeTagCatalog(row.classification.tags, [
                        createdName,
                      ]),
                    });
                    return true;
                  }}
                  placeholder="Nom du tag"
                />
              </div>
              <label
                className={`wide-field ${noteChanged ? "has-proposed-change" : ""}`}
              >
                <ProposedChangeLabel changed={noteChanged}>
                  Note réutilisable
                </ProposedChangeLabel>
                <textarea
                  value={row.classification.note ?? ""}
                  onChange={(event) =>
                    patchClassification({ note: event.target.value })
                  }
                  placeholder="Optionnel"
                  rows={3}
                />
              </label>
            </div>

            {customFields.length > 0 ? (
              <section className="transaction-custom-fields">
                <div className="section-heading compact-heading">
                  <div>
                    <p className="eyebrow">Données suivies</p>
                    <h3>{selectedCategory?.name}</h3>
                  </div>
                </div>
                <div className="transaction-custom-field-grid">
                  {customFields.map((field) => (
                    <label
                      className={
                        customFieldChanged(field.id)
                          ? "has-proposed-change"
                          : ""
                      }
                      key={field.id}
                    >
                      <ProposedChangeLabel
                        changed={customFieldChanged(field.id)}
                      >
                        {field.label}
                      </ProposedChangeLabel>
                      <span className="unit-input">
                        <input
                          inputMode={
                            field.type === "number" ? "decimal" : undefined
                          }
                          onChange={(event) =>
                            patchCustomFieldValue(field.id, event.target.value)
                          }
                          placeholder={field.required ? "Requis" : "Optionnel"}
                          type={field.type === "date" ? "date" : "text"}
                          value={
                            row.classification.customFields?.[field.id] ?? ""
                          }
                        />
                        {field.unit ? <small>{field.unit}</small> : null}
                      </span>
                    </label>
                  ))}
                </div>
                {missingRequiredCustomFieldCount > 0 ? (
                  <p className="required-field-warning">
                    {formatCount(
                      missingRequiredCustomFieldCount,
                      "champ requis",
                      "champs requis",
                    )}{" "}
                    à compléter.
                  </p>
                ) : null}
              </section>
            ) : null}
          </fieldset>

          <footer className="panel-actions">
            {isConfirmed ? (
              <button
                className="secondary-button undo-confirmation-button"
                onClick={onUndoConfirmation}
                type="button"
              >
                <RotateCcw aria-hidden="true" size={17} />
                Annuler la confirmation
              </button>
            ) : isIgnored ? (
              <button
                className="secondary-button"
                onClick={onRestore}
                type="button"
              >
                <RotateCcw aria-hidden="true" size={17} />
                Reprendre cette transaction
              </button>
            ) : isExistingTransaction ? (
              <div className="existing-transaction-decision-actions">
                {row.importReviewKind === "existing_improvement" ? (
                  <button
                    className="primary-button"
                    disabled={!canConfirm}
                    onClick={onConfirm}
                    type="button"
                  >
                    <Check aria-hidden="true" size={18} />
                    Mettre à jour la transaction
                  </button>
                ) : null}
                <button
                  className="secondary-button create-from-existing-button"
                  disabled={!canCreateAsNew}
                  onClick={onConfirmAsNew}
                  type="button"
                >
                  <Plus aria-hidden="true" size={18} />
                  Créer une nouvelle dépense sur ce modèle
                </button>
                <button
                  className="secondary-button danger"
                  onClick={onSkipExisting}
                  type="button"
                >
                  <ChevronRight aria-hidden="true" size={18} />
                  Conserver l’existant et ignorer cet import
                </button>
              </div>
            ) : (
              <>
                <button
                  className="secondary-button"
                  onClick={onRestore}
                  title="Recalculer la proposition"
                  type="button"
                >
                  <RotateCcw aria-hidden="true" size={17} />
                  Restaurer
                </button>
                <button
                  className="secondary-button danger"
                  onClick={onReject}
                  type="button"
                >
                  <X aria-hidden="true" size={17} />
                  {row.importReviewKind === "new_transaction"
                    ? "Ignorer la suggestion"
                    : "Conserver l’existant"}
                </button>
                <button
                  className="primary-button"
                  disabled={!canConfirm}
                  onClick={onConfirm}
                  type="button"
                >
                  <Check aria-hidden="true" size={18} />
                  Confirmer et continuer
                </button>
              </>
            )}
          </footer>

          <div className="safety-note">
            <ShieldCheck aria-hidden="true" size={18} />
            <span>
              {isConfirmed
                ? "Transaction confirmée. Annule la confirmation pour modifier à nouveau ses champs."
                : isIgnored
                  ? "Transaction ignorée : elle ne sera ni créée ni utilisée pour modifier une écriture existante."
                  : isExistingTransaction
                    ? "Choisis explicitement entre modifier l’écriture existante, créer une nouvelle dépense ou ignorer cette ligne."
                    : "Préremplie seulement pour validation; pas d’écriture définitive sans confirmation."}
            </span>
          </div>
        </div>
      </div>
    </article>
  );
}

function ProposedChangeLabel({
  changed,
  children,
}: {
  changed: boolean;
  children: ReactNode;
}) {
  return (
    <span className="proposed-change-label">
      <span>{children}</span>
      {changed ? <strong>Modification proposée</strong> : null}
    </span>
  );
}

function QuickCreateControl({
  actionLabel,
  disabled = false,
  disabledHint,
  onCreate,
  placeholder,
}: {
  actionLabel: string;
  disabled?: boolean;
  disabledHint?: string;
  onCreate: (name: string) => boolean;
  placeholder: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [value, setValue] = useState("");

  function submit() {
    const trimmedValue = value.trim();
    if (!trimmedValue || !onCreate(trimmedValue)) {
      return;
    }
    setValue("");
    setIsOpen(false);
  }

  if (!isOpen) {
    return (
      <button
        aria-expanded="false"
        className="quick-create-trigger"
        disabled={disabled}
        onClick={() => setIsOpen(true)}
        title={disabled ? disabledHint : actionLabel}
        type="button"
      >
        <Plus aria-hidden="true" size={14} />
        {actionLabel}
      </button>
    );
  }

  return (
    <form
      className="quick-create-control"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <input
        aria-label={actionLabel}
        autoFocus
        onChange={(event) => setValue(event.target.value)}
        placeholder={placeholder}
        value={value}
      />
      <button
        className="quick-create-confirm"
        disabled={!value.trim()}
        type="submit"
      >
        <Check aria-hidden="true" size={15} />
        Ajouter
      </button>
      <button
        aria-label={`Annuler : ${actionLabel}`}
        className="quick-create-cancel"
        onClick={() => {
          setIsOpen(false);
          setValue("");
        }}
        type="button"
      >
        <X aria-hidden="true" size={15} />
      </button>
    </form>
  );
}

function MetricCard({
  label,
  muted,
  value,
}: {
  label: string;
  muted?: boolean;
  value: string;
}) {
  return (
    <article className={`metric-card ${muted ? "is-muted" : ""}`}>
      <span>{label}</span>
      <strong>{value}</strong>
    </article>
  );
}

function Metric({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "warning" | "success" | "neutral" | "danger";
}) {
  return (
    <div className={`metric metric-${tone}`}>
      <span>{label}</span>
      <strong>{formatNumber(value)}</strong>
    </div>
  );
}

function StatusBadge({ status }: { status: RowStatus }) {
  return (
    <span className={`status-badge status-${status}`}>
      {statusLabel(status)}
    </span>
  );
}

function statusLabel(status: RowStatus): string {
  switch (status) {
    case "confirmed_by_user":
      return "Confirmée";
    case "proposal_rejected":
      return "Ignorée";
    case "pending_user_confirmation":
      return "À confirmer";
    case "no_change":
      return "Aucune modification";
  }
}

function formatBytes(sizeBytes: number): string {
  if (sizeBytes < 1024) {
    return `${sizeBytes} o`;
  }
  if (sizeBytes < 1024 * 1024) {
    return `${(sizeBytes / 1024).toFixed(1)} Ko`;
  }
  return `${(sizeBytes / (1024 * 1024)).toFixed(1)} Mo`;
}

function normalizeSearch(value: string): string {
  return normalizeSearchText(value);
}

function mergeTagCatalog(...tagGroups: string[][]): string[] {
  const tagsByKey = new Map<string, string>();
  for (const tag of tagGroups.flat()) {
    const normalized = tag.replace(/\s+/g, " ").trim();
    if (normalized) {
      tagsByKey.set(normalizeSearch(normalized), normalized);
    }
  }
  return [...tagsByKey.values()].sort((left, right) =>
    left.localeCompare(right, "fr-BE"),
  );
}

function findCategoryByClassificationLabel(
  categoryLabel: string,
  categories: CategoryDefinition[],
): CategoryDefinition | undefined {
  const normalizedLabel = normalizeSearch(categoryLabel);
  return categories.find(
    (category) =>
      normalizeSearch(category.name) === normalizedLabel ||
      normalizeSearch(category.id) === normalizedLabel,
  );
}

function pruneCustomFieldValues(
  customFields: Record<string, string> | undefined,
  fields: CategoryCustomFieldDefinition[],
): Record<string, string> | undefined {
  if (!customFields || fields.length === 0) {
    return undefined;
  }
  const allowedFieldIds = new Set(fields.map((field) => field.id));
  const values = Object.fromEntries(
    Object.entries(customFields)
      .filter(
        ([fieldId, value]) => allowedFieldIds.has(fieldId) && value.trim(),
      )
      .map(([fieldId, value]) => [fieldId, value.trim()]),
  );
  return Object.keys(values).length > 0 ? values : undefined;
}

function classificationFromBudgetTransaction(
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

function normalizedTagComparisonKey(tags: string[]): string {
  return [...tags].map(normalizeSearch).sort().join("|");
}

function isUnclassifiedCategory(categoryName: string): boolean {
  const normalized = normalizeSearch(categoryName);
  return (
    !normalized ||
    normalized === "sans categorie" ||
    normalized === "non classe" ||
    normalized === "a classer"
  );
}

function areTagsEqual(left: string, right: string): boolean {
  return normalizeSearch(left) === normalizeSearch(right);
}
