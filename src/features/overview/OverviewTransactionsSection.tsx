import { CalendarDays, Plus, Search, Trash2, X } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import type {
  BudgetTransaction,
  CategoryDefinition,
} from "../../domain/budgetModel";
import {
  formatMonthLabel,
  toggleSort,
  type EnrichedBudgetTransaction,
  type TransactionSort,
  type TransactionSortKey,
} from "../../domain/transactionFilters";
import {
  formatAmount,
  formatCount,
  formatDate,
  formatNumber,
  pluralize,
} from "../../shared/formatters";
import { parseAmountInputToCents } from "../../shared/formValues";
import { type OverviewFilters } from "./overviewFilters";
import { ConfirmDiscardDraft } from "./ConfirmDiscardDraft";

import {
  BatchEditField,
  TransactionBatchEditDraft,
  TransactionEditDraft,
  TransactionTotals,
  createManualBudgetTransaction,
  createTransactionBatchEditDraft,
  createTransactionEditDraft,
  defaultTransactionBatchEditDraft,
  ensureManualTransactionVisibleInOverviewFilters,
  getBatchEditFieldLabels,
  mergeTagCatalog,
  mergeTransactionBatchEditDraftWithCommonValues,
  parseTagsInput,
  pruneCustomFieldValues,
} from "./transactionEditModel";
import {
  TransactionBatchEditAccordion,
  TransactionEditAccordion,
} from "./TransactionEditors";
export function OverviewTransactionsSection({
  addTransactionRequest = 0,
  categories,
  highlightedDate,
  onlyExpenses,
  onAddTransaction,
  onDeleteTransaction,
  onDeleteTransactions,
  onQuickCreateCategory,
  onQuickCreateSubcategory,
  onQuickCreateTag,
  onChangeFilters,
  onChangeSearch,
  onChangeSort,
  onToggleOnlyExpenses,
  onDirtyChange,
  onUpdateTransaction,
  onUpdateTransactions,
  overviewFilters,
  search,
  sort,
  tagCatalog,
  totals,
  transactions,
  trackedAccounts,
}: {
  addTransactionRequest?: number;
  categories: CategoryDefinition[];
  highlightedDate?: string;
  onlyExpenses: boolean;
  onAddTransaction: (nextTransaction: BudgetTransaction) => void;
  onDeleteTransaction: (transactionId: string) => void;
  onDeleteTransactions: (transactionIds: string[]) => void;
  onQuickCreateCategory: (name: string) => string | undefined;
  onQuickCreateSubcategory: (
    categoryId: string,
    name: string,
  ) => string | undefined;
  onQuickCreateTag: (name: string) => string | undefined;
  onChangeFilters: Dispatch<SetStateAction<OverviewFilters>>;
  onChangeSearch: (nextSearch: string) => void;
  onChangeSort: Dispatch<SetStateAction<TransactionSort>>;
  onToggleOnlyExpenses: (nextValue: boolean) => void;
  onDirtyChange?: (dirty: boolean) => void;
  onUpdateTransaction: (nextTransaction: BudgetTransaction) => void;
  onUpdateTransactions: (nextTransactions: BudgetTransaction[]) => void;
  overviewFilters: OverviewFilters;
  search: string;
  sort: TransactionSort;
  tagCatalog: string[];
  totals: TransactionTotals;
  transactions: EnrichedBudgetTransaction[];
  trackedAccounts: string[];
}) {
  const handledAddRequest = useRef(0);
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);
  const [deleteConfirmationId, setDeleteConfirmationId] = useState<
    string | null
  >(null);
  const [batchConfirmationVisible, setBatchConfirmationVisible] =
    useState(false);
  const [batchDeleteConfirmationVisible, setBatchDeleteConfirmationVisible] =
    useState(false);
  const [batchDraft, setBatchDraft] = useState<TransactionBatchEditDraft>(
    defaultTransactionBatchEditDraft,
  );
  const [batchError, setBatchError] = useState("");
  const [editDraft, setEditDraft] = useState<TransactionEditDraft | null>(null);
  const [editBaseline, setEditBaseline] = useState<TransactionEditDraft | null>(
    null,
  );
  const [newTransaction, setNewTransaction] =
    useState<EnrichedBudgetTransaction | null>(null);
  const [batchEditorOpen, setBatchEditorOpen] = useState(false);
  const [editingTransaction, setEditingTransaction] =
    useState<EnrichedBudgetTransaction | null>(null);
  const [batchTransactions, setBatchTransactions] = useState<
    EnrichedBudgetTransaction[]
  >([]);
  const [editError, setEditError] = useState("");
  const [expandedTransactionId, setExpandedTransactionId] = useState<
    string | null
  >(null);
  const [selectedTransactionIds, setSelectedTransactionIds] = useState<
    string[]
  >([]);
  const visibleTransactionIdSet = useMemo(
    () => new Set(transactions.map((transaction) => transaction.id)),
    [transactions],
  );
  const selectedTransactionIdSet = useMemo(
    () => new Set(selectedTransactionIds),
    [selectedTransactionIds],
  );
  const selectedTransactions = useMemo(
    () =>
      batchEditorOpen
        ? batchTransactions
        : transactions.filter((transaction) =>
            selectedTransactionIdSet.has(transaction.id),
          ),
    [
      selectedTransactionIdSet,
      transactions,
      batchEditorOpen,
      batchTransactions,
    ],
  );
  const highlightedTransactionCount = highlightedDate
    ? transactions.filter((transaction) => transaction.date === highlightedDate)
        .length
    : 0;
  const selectedBatchCategory = categories.find(
    (category) => category.id === batchDraft.categoryId,
  );
  const selectedBatchFieldLabels = getBatchEditFieldLabels(
    batchDraft.enabledFields,
  );
  const batchAccountOptions = useMemo(
    () =>
      Array.from(
        new Set(
          [
            ...trackedAccounts,
            ...transactions.map((transaction) => transaction.accountId),
            batchDraft.accountId,
          ]
            .map((accountId) => accountId.trim())
            .filter(Boolean),
        ),
      ).sort((left, right) => left.localeCompare(right, "fr-BE")),
    [batchDraft.accountId, trackedAccounts, transactions],
  );

  const isDirty = Boolean(
    (editDraft && JSON.stringify(editDraft) !== JSON.stringify(editBaseline)) ||
    (batchEditorOpen && batchDraft.enabledFields.length > 0),
  );

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    if (!isDirty) return;
    function preventLoss(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", preventLoss);
    return () => window.removeEventListener("beforeunload", preventLoss);
  }, [isDirty]);

  function requestDiscard(action: () => void, needsConfirmation = isDirty) {
    if (needsConfirmation) setPendingAction(() => action);
    else action();
  }

  function confirmDiscard() {
    const action = pendingAction;
    setPendingAction(null);
    action?.();
  }

  function closeEditor() {
    setEditDraft(null);
    setEditBaseline(null);
    setNewTransaction(null);
    setEditingTransaction(null);
    setExpandedTransactionId(null);
    setDeleteConfirmationId(null);
    setEditError("");
    setBatchEditorOpen(false);
    setBatchDraft(defaultTransactionBatchEditDraft);
    setBatchConfirmationVisible(false);
  }

  function cancelEditor() {
    requestDiscard(closeEditor);
  }

  useEffect(() => {
    if (!addTransactionRequest) {
      handledAddRequest.current = 0;
      return;
    }
    if (handledAddRequest.current === addTransactionRequest) return;
    handledAddRequest.current = addTransactionRequest;
    addManualTransaction();
  }, [addTransactionRequest]);

  useEffect(() => {
    if (
      expandedTransactionId &&
      !newTransaction &&
      !isDirty &&
      !transactions.some(
        (transaction) => transaction.id === expandedTransactionId,
      )
    ) {
      setDeleteConfirmationId(null);
      setEditDraft(null);
      setEditBaseline(null);
      setEditingTransaction(null);
      setEditError("");
      setExpandedTransactionId(null);
    }
  }, [expandedTransactionId, transactions, newTransaction, isDirty]);

  useEffect(() => {
    if (batchEditorOpen) return;
    setSelectedTransactionIds((currentIds) => {
      const nextIds = currentIds.filter((transactionId) =>
        visibleTransactionIdSet.has(transactionId),
      );
      return nextIds.length === currentIds.length ? currentIds : nextIds;
    });
  }, [visibleTransactionIdSet, batchEditorOpen]);

  useEffect(() => {
    if (selectedTransactionIds.length === 0) {
      setBatchConfirmationVisible(false);
      setBatchDeleteConfirmationVisible(false);
      setBatchError("");
    }
  }, [selectedTransactionIds.length]);

  useEffect(() => {
    setBatchDraft((currentDraft) =>
      mergeTransactionBatchEditDraftWithCommonValues(
        currentDraft,
        createTransactionBatchEditDraft(selectedTransactions),
      ),
    );
    setBatchConfirmationVisible(false);
    setBatchDeleteConfirmationVisible(false);
    setBatchError("");
  }, [selectedTransactions]);

  function sortBy(key: TransactionSortKey) {
    onChangeSort((currentSort) => toggleSort(currentSort, key));
  }

  function toggleBatchField(field: BatchEditField, enabled: boolean) {
    setBatchDraft((currentDraft) => {
      let enabledFields = enabled
        ? currentDraft.enabledFields.includes(field)
          ? currentDraft.enabledFields
          : [...currentDraft.enabledFields, field]
        : currentDraft.enabledFields.filter((candidate) => candidate !== field);

      if (
        field === "subcategoryId" &&
        enabled &&
        !enabledFields.includes("categoryId")
      ) {
        enabledFields = [...enabledFields, "categoryId"];
      }
      if (field === "categoryId" && !enabled) {
        enabledFields = enabledFields.filter(
          (candidate) => candidate !== "subcategoryId",
        );
      }
      if (field === "tagsAdd" && enabled) {
        enabledFields = enabledFields.filter(
          (candidate) => candidate !== "tagsReplace",
        );
      }
      if (field === "tagsReplace" && enabled) {
        enabledFields = enabledFields.filter(
          (candidate) => candidate !== "tagsAdd",
        );
      }

      return {
        ...currentDraft,
        enabledFields,
        subcategoryId:
          field === "categoryId" && !enabled ? "" : currentDraft.subcategoryId,
      };
    });
    setBatchConfirmationVisible(false);
    setBatchError("");
  }

  function patchBatchDraft(
    patch: Partial<Omit<TransactionBatchEditDraft, "enabledFields">>,
  ) {
    setBatchDraft((currentDraft) => {
      const nextDraft = { ...currentDraft, ...patch };
      if (
        patch.categoryId !== undefined &&
        patch.categoryId !== currentDraft.categoryId
      ) {
        nextDraft.subcategoryId = "";
      }
      return nextDraft;
    });
    setBatchConfirmationVisible(false);
    setBatchError("");
  }

  function toggleTransactionSelection(transactionId: string) {
    requestDiscard(() => {
      if (batchEditorOpen) {
        closeEditor();
      }
      const isCurrentlySelected = selectedTransactionIdSet.has(transactionId);
      const nextSelectedIds = isCurrentlySelected
        ? selectedTransactionIds.filter(
            (currentId) => currentId !== transactionId,
          )
        : [...selectedTransactionIds, transactionId];

      setSelectedTransactionIds(nextSelectedIds);
      setBatchConfirmationVisible(false);
      setBatchError("");
    }, batchEditorOpen && isDirty);
  }

  function selectVisibleTransactions() {
    requestDiscard(() => {
      if (batchEditorOpen) {
        closeEditor();
      }
      setSelectedTransactionIds(
        transactions.map((transaction) => transaction.id),
      );
      setBatchConfirmationVisible(false);
      setBatchError("");
    }, batchEditorOpen && isDirty);
  }

  function clearTransactionSelection() {
    requestDiscard(() => {
      if (batchEditorOpen) {
        closeEditor();
      }
      setSelectedTransactionIds([]);
      setBatchDraft(defaultTransactionBatchEditDraft);
      setBatchConfirmationVisible(false);
      setBatchDeleteConfirmationVisible(false);
      setBatchError("");
    }, batchEditorOpen && isDirty);
  }

  function requestBatchDeleteConfirmation() {
    requestDiscard(() => {
      if (selectedTransactions.length === 0) {
        return;
      }

      setBatchConfirmationVisible(false);
      setBatchDeleteConfirmationVisible(true);
      setBatchError("");
    }, isDirty);
  }

  function confirmBatchDelete() {
    const transactionIds = selectedTransactions.map(
      (transaction) => transaction.id,
    );
    if (transactionIds.length === 0) {
      return;
    }

    onDeleteTransactions(transactionIds);
    closeEditor();
    setSelectedTransactionIds([]);
    setBatchDeleteConfirmationVisible(false);
  }

  function validateBatchDraft(): string | undefined {
    const enabledFieldSet = new Set(batchDraft.enabledFields);

    if (selectedTransactions.length === 0) {
      return "Sélectionne au moins une transaction.";
    }
    if (batchDraft.enabledFields.length === 0) {
      return "Coche au moins un champ à modifier.";
    }
    if (enabledFieldSet.has("date") && !batchDraft.date.trim()) {
      return "La date est obligatoire.";
    }
    if (enabledFieldSet.has("description") && !batchDraft.description.trim()) {
      return "La description est obligatoire.";
    }
    if (enabledFieldSet.has("accountId") && !batchDraft.accountId.trim()) {
      return "Le compte est obligatoire.";
    }
    if (
      enabledFieldSet.has("amountCents") &&
      parseAmountInputToCents(batchDraft.amountValue) === undefined
    ) {
      return "Le montant doit être un nombre valide.";
    }
    if (
      enabledFieldSet.has("categoryId") ||
      enabledFieldSet.has("subcategoryId")
    ) {
      if (!selectedBatchCategory) {
        return "La catégorie sélectionnée est introuvable.";
      }
      if (
        enabledFieldSet.has("subcategoryId") &&
        batchDraft.subcategoryId &&
        !selectedBatchCategory.subcategories.some(
          (subcategory) => subcategory.id === batchDraft.subcategoryId,
        )
      ) {
        return "La sous-catégorie ne correspond pas à la catégorie sélectionnée.";
      }
    }
    if (
      enabledFieldSet.has("tagsAdd") &&
      parseTagsInput(batchDraft.tagsAddValue).length === 0
    ) {
      return "Ajoute au moins un tag à appliquer.";
    }

    return undefined;
  }

  function requestBatchConfirmation() {
    const validationError = validateBatchDraft();
    if (validationError) {
      setBatchError(validationError);
      setBatchConfirmationVisible(false);
      return;
    }

    setBatchError("");
    setBatchConfirmationVisible(true);
  }

  function applyBatchEdit() {
    const validationError = validateBatchDraft();
    if (validationError) {
      setBatchError(validationError);
      setBatchConfirmationVisible(false);
      return;
    }

    const enabledFieldSet = new Set(batchDraft.enabledFields);
    const amountCents = enabledFieldSet.has("amountCents")
      ? parseAmountInputToCents(batchDraft.amountValue)
      : undefined;
    const tagsToAdd = enabledFieldSet.has("tagsAdd")
      ? parseTagsInput(batchDraft.tagsAddValue)
      : [];
    const replacementTags = enabledFieldSet.has("tagsReplace")
      ? parseTagsInput(batchDraft.tagsReplaceValue)
      : undefined;

    const nextTransactions = selectedTransactions.map((transaction) => {
      const nextTransaction: BudgetTransaction = { ...transaction };

      if (enabledFieldSet.has("date")) {
        nextTransaction.date = batchDraft.date.trim();
      }
      if (enabledFieldSet.has("description")) {
        nextTransaction.description = batchDraft.description.trim();
      }
      if (enabledFieldSet.has("accountId")) {
        nextTransaction.accountId = batchDraft.accountId.trim();
      }
      if (enabledFieldSet.has("beneficiary")) {
        nextTransaction.beneficiary =
          batchDraft.beneficiary.trim() || undefined;
      }
      if (enabledFieldSet.has("amountCents") && amountCents !== undefined) {
        nextTransaction.amountCents = amountCents;
      }
      if (enabledFieldSet.has("categoryId")) {
        nextTransaction.categoryId = batchDraft.categoryId;
        if (
          selectedBatchCategory &&
          nextTransaction.subcategoryId &&
          !selectedBatchCategory.subcategories.some(
            (subcategory) => subcategory.id === nextTransaction.subcategoryId,
          )
        ) {
          nextTransaction.subcategoryId = undefined;
        }
        nextTransaction.customFields = pruneCustomFieldValues(
          nextTransaction.customFields ?? {},
          selectedBatchCategory?.customFields ?? [],
        );
      }
      if (enabledFieldSet.has("subcategoryId")) {
        nextTransaction.categoryId = batchDraft.categoryId;
        nextTransaction.subcategoryId = batchDraft.subcategoryId || undefined;
        nextTransaction.customFields = pruneCustomFieldValues(
          nextTransaction.customFields ?? {},
          selectedBatchCategory?.customFields ?? [],
        );
      }
      if (enabledFieldSet.has("tagsAdd")) {
        nextTransaction.tags = mergeTagCatalog(nextTransaction.tags, tagsToAdd);
      }
      if (replacementTags !== undefined) {
        nextTransaction.tags = replacementTags;
      }

      return nextTransaction;
    });

    onUpdateTransactions(nextTransactions);
    closeEditor();
    setBatchDraft(defaultTransactionBatchEditDraft);
    setBatchConfirmationVisible(false);
    setBatchDeleteConfirmationVisible(false);
    setBatchError("");
    setSelectedTransactionIds([]);
    setDeleteConfirmationId(null);
    setEditDraft(null);
    setEditError("");
    setExpandedTransactionId(null);
  }

  function toggleTransactionEditor(transaction: EnrichedBudgetTransaction) {
    requestDiscard(() => {
      if (expandedTransactionId === transaction.id) {
        closeEditor();
        return;
      }
      closeEditor();
      setEditingTransaction(transaction);
      setEditDraft(createTransactionEditDraft(transaction));
      setEditBaseline(createTransactionEditDraft(transaction));
      setEditError("");
      setExpandedTransactionId(transaction.id);
      setBatchConfirmationVisible(false);
      setBatchError("");
    }, isDirty);
  }

  function addManualTransaction() {
    requestDiscard(() => {
      closeEditor();
      const nextTransaction = createManualBudgetTransaction({
        categories,
        filters: overviewFilters,
        trackedAccounts,
      });

      const category = categories.find(
        (candidate) => candidate.id === nextTransaction.categoryId,
      );
      const enriched = {
        ...nextTransaction,
        categoryName: category?.name ?? "Sans catégorie",
        monthKey: nextTransaction.date.slice(0, 7),
        monthLabel: formatMonthLabel(nextTransaction.date.slice(0, 7)),
      };
      setNewTransaction(enriched);
      setEditingTransaction(enriched);
      setBatchConfirmationVisible(false);
      setBatchError("");
      setDeleteConfirmationId(null);
      setEditDraft(createTransactionEditDraft(nextTransaction));
      setEditBaseline(createTransactionEditDraft(nextTransaction));
      setEditError("");
      setExpandedTransactionId(nextTransaction.id);
    }, isDirty);
  }

  function openBatchEditor() {
    requestDiscard(() => {
      if (!selectedTransactions.length) return;
      closeEditor();
      setBatchTransactions(selectedTransactions);
      setBatchDraft(createTransactionBatchEditDraft(selectedTransactions));
      setBatchEditorOpen(true);
      setBatchError("");
    }, isDirty);
  }

  function filterByCategory(categoryId: string) {
    onChangeFilters((currentFilters) => ({
      ...currentFilters,
      categoryIds: [categoryId],
      subcategoryKeys: [],
    }));
  }

  function patchEditDraft(patch: Partial<TransactionEditDraft>) {
    setEditDraft((currentDraft) => {
      if (!currentDraft) {
        return currentDraft;
      }

      const nextDraft = { ...currentDraft, ...patch };
      if (
        patch.categoryId !== undefined &&
        patch.categoryId !== currentDraft.categoryId
      ) {
        nextDraft.subcategoryId = "";
      }
      return nextDraft;
    });
    setEditError("");
  }

  function patchCustomField(fieldId: string, value: string) {
    setEditDraft((currentDraft) =>
      currentDraft
        ? {
            ...currentDraft,
            customFields: {
              ...currentDraft.customFields,
              [fieldId]: value,
            },
          }
        : currentDraft,
    );
    setEditError("");
  }

  function saveTransaction(transaction: EnrichedBudgetTransaction) {
    if (!editDraft) {
      return;
    }

    const selectedCategory = categories.find(
      (category) => category.id === editDraft.categoryId,
    );
    const amountCents = parseAmountInputToCents(editDraft.amountValue);

    if (!editDraft.date.trim()) {
      setEditError("La date est obligatoire.");
      return;
    }
    if (!editDraft.description.trim()) {
      setEditError("La description est obligatoire.");
      return;
    }
    if (!editDraft.accountId.trim()) {
      setEditError("Le compte est obligatoire.");
      return;
    }
    if (amountCents === undefined) {
      setEditError("Le montant doit être un nombre valide.");
      return;
    }
    if (!selectedCategory) {
      setEditError("La catégorie sélectionnée est introuvable.");
      return;
    }
    if (
      editDraft.subcategoryId &&
      !selectedCategory.subcategories.some(
        (subcategory) => subcategory.id === editDraft.subcategoryId,
      )
    ) {
      setEditError(
        "La sous-catégorie ne correspond pas à la catégorie sélectionnée.",
      );
      return;
    }

    const nextTransaction: BudgetTransaction = {
      ...transaction,
      accountId: editDraft.accountId.trim(),
      amountCents,
      beneficiary: editDraft.beneficiary.trim() || undefined,
      categoryId: editDraft.categoryId,
      customFields: pruneCustomFieldValues(
        editDraft.customFields,
        selectedCategory.customFields ?? [],
      ),
      date: editDraft.date.trim(),
      description: editDraft.description.trim(),
      originalBankLabel: editDraft.originalBankLabel.trim() || undefined,
      subcategoryId: editDraft.subcategoryId || undefined,
      tags: parseTagsInput(editDraft.tagsValue),
    };

    if (newTransaction?.id === transaction.id) {
      onAddTransaction(nextTransaction);
      onChangeSearch("");
      onToggleOnlyExpenses(false);
      onChangeFilters((currentFilters) =>
        ensureManualTransactionVisibleInOverviewFilters(
          currentFilters,
          nextTransaction,
        ),
      );
    } else {
      onUpdateTransaction(nextTransaction);
    }
    closeEditor();
    setDeleteConfirmationId(null);
    setEditDraft(null);
    setEditError("");
    setExpandedTransactionId(null);
    setSelectedTransactionIds((currentIds) =>
      currentIds.filter((transactionId) => transactionId !== transaction.id),
    );
  }

  function confirmDelete(transactionId: string) {
    onDeleteTransaction(transactionId);
    closeEditor();
    setDeleteConfirmationId(null);
    setEditDraft(null);
    setEditError("");
    setExpandedTransactionId(null);
  }

  const displayedTransactions =
    editingTransaction &&
    !transactions.some(
      (transaction) => transaction.id === editingTransaction.id,
    )
      ? [editingTransaction, ...transactions]
      : transactions;

  return (
    <section className="overview-ledger-section report-section">
      <ConfirmDiscardDraft
        open={pendingAction !== null}
        onCancel={() => setPendingAction(null)}
        onConfirm={confirmDiscard}
      />
      <div className="section-heading ledger-heading">
        <div>
          <p className="eyebrow">Registre filtré</p>
          <h2>Liste des transactions</h2>
        </div>
        <span className="section-note">
          Même périmètre que les filtres de la vue générale.
        </span>
      </div>

      <div className="overview-ledger-controls">
        <label className="search-field ledger-search has-clear">
          Recherche dans les lignes
          <span>
            <Search aria-hidden="true" size={17} />
            <input
              value={search}
              onChange={(event) => onChangeSearch(event.target.value)}
              placeholder="Description, montant, compte, catégorie, tag..."
            />
            {search ? (
              <button
                aria-label="Vider la recherche dans les lignes"
                className="search-clear-button"
                onClick={() => onChangeSearch("")}
                type="button"
              >
                <X aria-hidden="true" size={14} />
              </button>
            ) : null}
          </span>
        </label>
        <label className="toggle-line inline-toggle">
          <input
            checked={onlyExpenses}
            onChange={(event) => onToggleOnlyExpenses(event.target.checked)}
            type="checkbox"
          />
          Sorties uniquement
        </label>
        <button
          aria-label="Ajouter une transaction manuellement"
          className="ledger-add-button"
          onClick={addManualTransaction}
          title="Ajouter une transaction"
          type="button"
        >
          <Plus aria-hidden="true" size={18} />
        </button>
      </div>

      <div className="transaction-result-summary overview-ledger-summary">
        <MetricCard label="Balance" value={formatAmount(totals.balanceCents)} />
        <MetricCard
          label={pluralize(transactions.length, "Mouvement", "Mouvements")}
          value={formatNumber(transactions.length)}
        />
      </div>

      {highlightedDate ? (
        <div className="graph-date-highlight-note" role="status">
          <CalendarDays aria-hidden="true" size={15} />
          <span>
            Jour verrouillé : {formatDate(highlightedDate)} ·{" "}
            {formatCount(
              highlightedTransactionCount,
              "transaction mise en avant",
              "transactions mises en avant",
            )}
          </span>
        </div>
      ) : null}

      <div className="batch-selection-toolbar">
        <div>
          <strong>Sélection multiple</strong>
          <span>Coche les lignes, puis choisis « Modifier la sélection ».</span>
        </div>
        <div className="batch-selection-actions">
          <span>
            {formatCount(
              selectedTransactions.length,
              "transaction sélectionnée",
              "transactions sélectionnées",
            )}
          </span>
          <button
            className="secondary-button"
            disabled={transactions.length === 0}
            onClick={selectVisibleTransactions}
            type="button"
          >
            Sélectionner la vue
          </button>
          {selectedTransactions.length > 0 ? (
            <>
              <button
                className="secondary-button"
                onClick={openBatchEditor}
                type="button"
              >
                Modifier la sélection
              </button>
              <button
                className="delete-transaction-button batch-delete-button"
                onClick={requestBatchDeleteConfirmation}
                type="button"
              >
                <Trash2 aria-hidden="true" size={16} />
                Supprimer la sélection
              </button>
              <button
                className="secondary-button"
                onClick={clearTransactionSelection}
                type="button"
              >
                Vider
              </button>
            </>
          ) : null}
        </div>
      </div>

      {batchEditorOpen ? (
        <TransactionBatchEditAccordion
          accountOptions={batchAccountOptions}
          categories={categories}
          confirmationVisible={batchConfirmationVisible}
          draft={batchDraft}
          error={batchError}
          onApply={applyBatchEdit}
          onCancel={cancelEditor}
          onCancelConfirmation={() => setBatchConfirmationVisible(false)}
          onPatchDraft={patchBatchDraft}
          onRequestConfirmation={requestBatchConfirmation}
          onToggleField={toggleBatchField}
          selectedFieldLabels={selectedBatchFieldLabels}
          selectedTransactionCount={selectedTransactions.length}
          tagCatalog={tagCatalog}
        />
      ) : null}

      {batchDeleteConfirmationVisible ? (
        <div
          className="transaction-delete-confirmation batch-delete-confirmation"
          role="alert"
        >
          <div>
            <strong>
              Supprimer définitivement{" "}
              {formatCount(
                selectedTransactions.length,
                "cette transaction",
                "ces transactions",
              )}{" "}
              ?
            </strong>
            <p>
              Cette action retirera immédiatement toutes les lignes
              sélectionnées.
            </p>
          </div>
          <div className="batch-delete-confirmation-actions">
            <button
              className="secondary-button"
              onClick={() => setBatchDeleteConfirmationVisible(false)}
              type="button"
            >
              Annuler
            </button>
            <button
              className="delete-transaction-button"
              onClick={confirmBatchDelete}
              type="button"
            >
              Supprimer définitivement
            </button>
          </div>
        </div>
      ) : null}

      <div className="dense-table-shell">
        <table className="dense-table overview-ledger-table">
          <thead>
            <tr>
              <th className="selection-header">
                <input
                  aria-label="Sélectionner toutes les transactions visibles"
                  checked={
                    transactions.length > 0 &&
                    selectedTransactions.length === transactions.length
                  }
                  disabled={transactions.length === 0}
                  onChange={(event) =>
                    event.target.checked
                      ? selectVisibleTransactions()
                      : clearTransactionSelection()
                  }
                  type="checkbox"
                />
              </th>
              <SortableHeader
                label="Date"
                onClick={() => sortBy("date")}
                sort={sort}
                sortKey="date"
              />
              <SortableHeader
                label="Description"
                onClick={() => sortBy("description")}
                sort={sort}
                sortKey="description"
              />
              <SortableHeader
                label="Compte"
                onClick={() => sortBy("account")}
                sort={sort}
                sortKey="account"
              />
              <SortableHeader
                label="Catégorie"
                onClick={() => sortBy("category")}
                sort={sort}
                sortKey="category"
              />
              <th>Sous-cat.</th>
              <th>Tags</th>
              <SortableHeader
                label="Montant"
                onClick={() => sortBy("amount")}
                sort={sort}
                sortKey="amount"
                align="right"
              />
            </tr>
          </thead>
          <tbody>
            {displayedTransactions.length > 0 ? (
              displayedTransactions.map((transaction) => {
                const isExpanded = expandedTransactionId === transaction.id;
                const isSelected = selectedTransactionIdSet.has(transaction.id);
                const isGraphDayMatch = transaction.date === highlightedDate;
                return (
                  <Fragment key={transaction.id}>
                    <tr
                      aria-expanded={isExpanded}
                      aria-selected={isSelected}
                      className={`ledger-transaction-row ${isExpanded ? "is-expanded" : ""} ${
                        isSelected ? "is-selected-for-batch" : ""
                      } ${isGraphDayMatch ? "is-graph-day-match" : ""}`}
                      onClick={(event) => {
                        if (event.ctrlKey || event.metaKey) {
                          event.preventDefault();
                          toggleTransactionSelection(transaction.id);
                          return;
                        }
                        toggleTransactionEditor(transaction);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          if (event.ctrlKey || event.metaKey) {
                            toggleTransactionSelection(transaction.id);
                            return;
                          }
                          toggleTransactionEditor(transaction);
                        }
                      }}
                      tabIndex={0}
                    >
                      <td className="selection-cell">
                        <input
                          aria-label={`Sélectionner ${transaction.description}`}
                          disabled={newTransaction?.id === transaction.id}
                          checked={isSelected}
                          onChange={() =>
                            toggleTransactionSelection(transaction.id)
                          }
                          onClick={(event) => event.stopPropagation()}
                          type="checkbox"
                        />
                      </td>
                      <td className="date-cell">
                        {formatDate(transaction.date)}
                      </td>
                      <td className="description-cell">
                        {transaction.description}
                      </td>
                      <td>{transaction.accountId}</td>
                      <td>
                        <button
                          aria-label={`Filtrer les transactions sur la catégorie ${transaction.categoryName}`}
                          aria-pressed={
                            overviewFilters.categoryIds.length === 1 &&
                            overviewFilters.categoryIds[0] ===
                              transaction.categoryId
                          }
                          className="category-pill category-filter-button"
                          onClick={(event) => {
                            event.stopPropagation();
                            filterByCategory(transaction.categoryId);
                          }}
                          onKeyDown={(event) => event.stopPropagation()}
                          title={`Afficher uniquement la catégorie ${transaction.categoryName}`}
                          type="button"
                        >
                          {transaction.categoryName}
                        </button>
                      </td>
                      <td>{transaction.subcategoryName ?? ""}</td>
                      <td className="tag-cell">
                        {transaction.tags.join(", ")}
                      </td>
                      <td
                        className={
                          transaction.amountCents < 0
                            ? "amount-cell outflow"
                            : "amount-cell inflow"
                        }
                      >
                        {formatAmount(transaction.amountCents)}
                      </td>
                    </tr>
                    {isExpanded && editDraft ? (
                      <tr className="transaction-edit-row">
                        <td colSpan={8}>
                          {editDraft ? (
                            <TransactionEditAccordion
                              isNew={newTransaction?.id === transaction.id}
                              onCancel={cancelEditor}
                              categories={categories}
                              deleteConfirmationVisible={
                                deleteConfirmationId === transaction.id
                              }
                              draft={editDraft}
                              error={editError}
                              onCancelDelete={() =>
                                setDeleteConfirmationId(null)
                              }
                              onConfirmDelete={() =>
                                confirmDelete(transaction.id)
                              }
                              onPatchCustomField={patchCustomField}
                              onPatchDraft={patchEditDraft}
                              onQuickCreateCategory={onQuickCreateCategory}
                              onQuickCreateSubcategory={
                                onQuickCreateSubcategory
                              }
                              onQuickCreateTag={onQuickCreateTag}
                              onRequestDelete={() =>
                                setDeleteConfirmationId(transaction.id)
                              }
                              onSave={() => saveTransaction(transaction)}
                              tagCatalog={tagCatalog}
                              transaction={transaction}
                              trackedAccounts={trackedAccounts}
                            />
                          ) : null}
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })
            ) : (
              <tr>
                <td className="empty-table-state" colSpan={8}>
                  Aucune transaction pour ces filtres.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function SortableHeader({
  align,
  label,
  onClick,
  sort,
  sortKey,
}: {
  align?: "right";
  label: string;
  onClick: () => void;
  sort: TransactionSort;
  sortKey: TransactionSortKey;
}) {
  const active = sort.key === sortKey;
  const direction = active ? (sort.direction === "asc" ? "↑" : "↓") : "";

  return (
    <th className={align === "right" ? "right-header" : undefined}>
      <button
        className={`sort-button ${active ? "is-active" : ""}`}
        onClick={onClick}
        type="button"
      >
        {label}
        <span>{direction}</span>
      </button>
    </th>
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
