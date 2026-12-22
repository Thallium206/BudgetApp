import { FolderPlus, Plus, RotateCcw, Search, Tags, X } from "lucide-react";
import type { Dispatch, ReactNode, SetStateAction } from "react";
import { useEffect, useMemo, useState } from "react";
import {
  createCategoryId,
  type BudgetTransaction,
  type CategoryCustomFieldDefinition,
  type CategoryCustomFieldType,
  type CategoryDefinition,
  type MonitoringOptions,
  type ReminderFrequency,
  type SubcategoryDefinition,
} from "../../domain/budgetModel";
import type { CategoryBalanceAlert } from "../../domain/financeReports";
import { normalizeAccountIdentifier } from "../../domain/transactionImport";
import type { MonthlyMonitoringSummary } from "../overview/monthlyMonitoring";
import { removeDiacritics } from "../../domain/textNormalization";
import {
  formatAmount,
  formatCount,
  formatDate,
  getSignedAmountToneClass,
  pluralize,
} from "../../shared/formatters";
import {
  formatAmountInputValue,
  parseAmountInputToCents,
} from "../../shared/formValues";

type SettingsTab = "categories" | "accounts" | "alerts" | "tags";
type AccountDeleteMode = "transfer" | "delete";
type CategoryDeleteMode = "transfer" | "clear";

interface AccountSettingsRow {
  accountId: string;
  balanceCents: number;
  expenseCents: number;
  incomeCents: number;
  initialBalanceCents: number;
  lastTransactionDate?: string;
  transactionCount: number;
}

interface CustomFieldDraft {
  label: string;
  type: CategoryCustomFieldType;
  unit: string;
  required: boolean;
}

interface TagSettingsRow {
  categoryCount: number;
  categoryNames: string[];
  lastTransactionDate?: string;
  netCents: number;
  tag: string;
  transactionCount: number;
}

const customFieldTypeOptions: Array<{
  label: string;
  value: CategoryCustomFieldType;
}> = [
  { label: "Nombre", value: "number" },
  { label: "Texte", value: "text" },
  { label: "Date", value: "date" },
];

const defaultCustomFieldDraft: CustomFieldDraft = {
  label: "",
  type: "number",
  unit: "",
  required: false,
};

const reminderFrequencyOptions: Array<{
  label: string;
  value: ReminderFrequency;
}> = [
  { label: "Pas de fréquence", value: "none" },
  { label: "Hebdomadaire", value: "weekly" },
  { label: "Mensuelle", value: "monthly" },
  { label: "Annuelle", value: "annual" },
];

function AccountSettingsPanel({
  accountNumbers,
  accountRows,
  newAccountName,
  onAddAccount,
  onChangeNewAccountName,
  onDeleteAccount,
  onRenameAccount,
  onUpdateAccountNumber,
  onUpdateInitialBalance,
}: {
  accountNumbers: Record<string, string>;
  accountRows: AccountSettingsRow[];
  newAccountName: string;
  onAddAccount: () => void;
  onChangeNewAccountName: (name: string) => void;
  onDeleteAccount: (
    accountId: string,
    mode: AccountDeleteMode,
    targetAccountId?: string,
  ) => void;
  onRenameAccount: (accountId: string, nextAccountId: string) => void;
  onUpdateAccountNumber: (accountId: string, accountNumber: string) => void;
  onUpdateInitialBalance: (accountId: string, balanceCents: number) => void;
}) {
  const [accountDrafts, setAccountDrafts] = useState<Record<string, string>>(
    {},
  );
  const [accountNumberDrafts, setAccountNumberDrafts] = useState<
    Record<string, string>
  >({});
  const [initialBalanceDrafts, setInitialBalanceDrafts] = useState<
    Record<string, string>
  >({});
  const [deleteDraft, setDeleteDraft] = useState<{
    accountId: string;
    mode: AccountDeleteMode;
    targetAccountId: string;
  } | null>(null);
  const [accountError, setAccountError] = useState("");
  const accountIds = accountRows.map((row) => row.accountId);

  useEffect(() => {
    setAccountDrafts((currentDrafts) =>
      accountRows.reduce<Record<string, string>>((nextDrafts, row) => {
        nextDrafts[row.accountId] =
          currentDrafts[row.accountId] ?? row.accountId;
        return nextDrafts;
      }, {}),
    );
  }, [accountRows]);

  useEffect(() => {
    setAccountNumberDrafts((currentDrafts) =>
      accountRows.reduce<Record<string, string>>((nextDrafts, row) => {
        nextDrafts[row.accountId] =
          currentDrafts[row.accountId] ?? accountNumbers[row.accountId] ?? "";
        return nextDrafts;
      }, {}),
    );
  }, [accountNumbers, accountRows]);

  useEffect(() => {
    setInitialBalanceDrafts((currentDrafts) =>
      accountRows.reduce<Record<string, string>>((nextDrafts, row) => {
        nextDrafts[row.accountId] =
          currentDrafts[row.accountId] ??
          formatAmountInputValue(row.initialBalanceCents);
        return nextDrafts;
      }, {}),
    );
  }, [accountRows]);

  function saveAccountName(accountId: string) {
    const nextName = (accountDrafts[accountId] ?? "").trim();
    const nextAccountNumber = (accountNumberDrafts[accountId] ?? "").trim();
    const initialBalanceCents = parseAmountInputToCents(
      initialBalanceDrafts[accountId] ?? "",
    );
    if (!nextName) {
      setAccountError("Le nom de la banque ne peut pas être vide.");
      return;
    }
    if (nextName !== accountId && accountIds.includes(nextName)) {
      setAccountError("Une banque avec ce nom existe déjà.");
      return;
    }
    if (initialBalanceCents === undefined) {
      setAccountError("La valeur initiale doit être un montant valide.");
      return;
    }
    const normalizedNextAccountNumber =
      normalizeAccountIdentifier(nextAccountNumber);
    if (
      normalizedNextAccountNumber &&
      Object.entries(accountNumbers).some(
        ([otherAccountId, accountNumber]) =>
          otherAccountId !== accountId &&
          normalizeAccountIdentifier(accountNumber) ===
            normalizedNextAccountNumber,
      )
    ) {
      setAccountError(
        "Ce numéro de compte est déjà associé à une autre banque.",
      );
      return;
    }

    onUpdateInitialBalance(accountId, initialBalanceCents);
    onUpdateAccountNumber(accountId, nextAccountNumber);
    onRenameAccount(accountId, nextName);
    setAccountError("");
  }

  function openDelete(accountId: string) {
    const fallbackTarget =
      accountIds.find((candidate) => candidate !== accountId) ?? "";
    setDeleteDraft({
      accountId,
      mode: fallbackTarget ? "transfer" : "delete",
      targetAccountId: fallbackTarget,
    });
    setAccountError("");
  }

  function confirmDelete() {
    if (!deleteDraft) {
      return;
    }
    if (deleteDraft.mode === "transfer" && !deleteDraft.targetAccountId) {
      setAccountError(
        "Choisis une banque de destination pour transférer les transactions.",
      );
      return;
    }

    onDeleteAccount(
      deleteDraft.accountId,
      deleteDraft.mode,
      deleteDraft.targetAccountId,
    );
    setDeleteDraft(null);
    setAccountError("");
  }

  return (
    <section className="settings-panel account-settings-panel">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Banques</p>
          <h2>Banques et valeurs initiales</h2>
        </div>
        <span className="section-note">
          Solde courant = valeur initiale + toutes les transactions du compte.
        </span>
      </div>

      <div className="account-add-row">
        <label>
          Nouvelle banque
          <input
            onChange={(event) => onChangeNewAccountName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                onAddAccount();
              }
            }}
            placeholder="Ex. Belfius, Revolut..."
            value={newAccountName}
          />
        </label>
        <button className="primary-button" onClick={onAddAccount} type="button">
          <FolderPlus aria-hidden="true" size={18} />
          Ajouter
        </button>
      </div>

      <p className="settings-field-help">
        Le numéro de compte ou l’IBAN sert à reconnaître automatiquement le nom
        de la banque lorsque les fichiers CSV, XLSX ou PDF contiennent
        uniquement ce numéro.
      </p>

      {accountError ? (
        <p className="transaction-edit-error">{accountError}</p>
      ) : null}

      <div className="account-settings-list">
        {accountRows.map((row) => {
          const deleteOpen = deleteDraft?.accountId === row.accountId;
          const transferTargets = accountIds.filter(
            (accountId) => accountId !== row.accountId,
          );
          return (
            <article className="account-settings-row" key={row.accountId}>
              <div className="account-settings-main">
                <label>
                  Banque
                  <input
                    onChange={(event) =>
                      setAccountDrafts((currentDrafts) => ({
                        ...currentDrafts,
                        [row.accountId]: event.target.value,
                      }))
                    }
                    value={accountDrafts[row.accountId] ?? row.accountId}
                  />
                </label>
                <label>
                  Valeur initiale
                  <input
                    inputMode="decimal"
                    onChange={(event) =>
                      setInitialBalanceDrafts((currentDrafts) => ({
                        ...currentDrafts,
                        [row.accountId]: event.target.value,
                      }))
                    }
                    value={
                      initialBalanceDrafts[row.accountId] ??
                      formatAmountInputValue(row.initialBalanceCents)
                    }
                  />
                </label>
                <label>
                  Numéro de compte / IBAN
                  <input
                    autoComplete="off"
                    onChange={(event) =>
                      setAccountNumberDrafts((currentDrafts) => ({
                        ...currentDrafts,
                        [row.accountId]: event.target.value,
                      }))
                    }
                    placeholder="Ex. BE12 3456 7890 1234"
                    value={
                      accountNumberDrafts[row.accountId] ??
                      accountNumbers[row.accountId] ??
                      ""
                    }
                  />
                </label>
                <div className="account-settings-stats">
                  <span>
                    {formatCount(row.transactionCount, "transaction")}
                  </span>
                  <span>Solde courant : {formatAmount(row.balanceCents)}</span>
                  <span>
                    Dernière:{" "}
                    {row.lastTransactionDate
                      ? formatDate(row.lastTransactionDate)
                      : "n/a"}
                  </span>
                </div>
                <div className="account-settings-actions">
                  <button
                    className="secondary-button"
                    disabled={
                      (accountDrafts[row.accountId] ?? row.accountId).trim() ===
                        row.accountId &&
                      (accountNumberDrafts[row.accountId] ?? "").trim() ===
                        (accountNumbers[row.accountId] ?? "") &&
                      parseAmountInputToCents(
                        initialBalanceDrafts[row.accountId] ?? "",
                      ) === row.initialBalanceCents
                    }
                    onClick={() => saveAccountName(row.accountId)}
                    type="button"
                  >
                    Enregistrer
                  </button>
                  <button
                    className="delete-transaction-button"
                    onClick={() => openDelete(row.accountId)}
                    type="button"
                  >
                    Supprimer
                  </button>
                </div>
              </div>

              {deleteOpen ? (
                <div className="account-delete-panel">
                  <strong>
                    Que faire{" "}
                    {row.transactionCount === 1
                      ? "de la transaction"
                      : "des transactions"}{" "}
                    de {row.accountId} ?
                  </strong>
                  <label className="radio-line">
                    <input
                      checked={deleteDraft.mode === "transfer"}
                      disabled={transferTargets.length === 0}
                      onChange={() =>
                        setDeleteDraft({
                          ...deleteDraft,
                          mode: "transfer",
                          targetAccountId: transferTargets[0] ?? "",
                        })
                      }
                      type="radio"
                    />
                    Transférer vers une autre banque
                  </label>
                  {deleteDraft.mode === "transfer" ? (
                    <label>
                      Banque de destination
                      <select
                        onChange={(event) =>
                          setDeleteDraft({
                            ...deleteDraft,
                            targetAccountId: event.target.value,
                          })
                        }
                        value={deleteDraft.targetAccountId}
                      >
                        {transferTargets.map((accountId) => (
                          <option key={accountId} value={accountId}>
                            {accountId}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : null}
                  <label className="radio-line danger">
                    <input
                      checked={deleteDraft.mode === "delete"}
                      onChange={() =>
                        setDeleteDraft({
                          ...deleteDraft,
                          mode: "delete",
                          targetAccountId: "",
                        })
                      }
                      type="radio"
                    />
                    Supprimer définitivement{" "}
                    {row.transactionCount === 1
                      ? "la transaction de cette banque"
                      : "les transactions de cette banque"}
                  </label>
                  <div className="transaction-edit-actions">
                    <button
                      className="secondary-button"
                      onClick={() => setDeleteDraft(null)}
                      type="button"
                    >
                      Annuler
                    </button>
                    <button
                      className="delete-transaction-button"
                      onClick={confirmDelete}
                      type="button"
                    >
                      Valider la suppression
                    </button>
                  </div>
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
    </section>
  );
}

export function CategoriesView({
  accountNumbers,
  accountRows,
  categoryBalanceAlerts,
  categorySearch,
  categories,
  customFieldDrafts,
  managementSummary,
  monitoringOptions,
  newAccountName,
  newCategoryName,
  onAddAccount,
  onAddCategory,
  onAddCustomField,
  onAddSubcategory,
  onAddTag,
  onChangeNewAccountName,
  onChangeSearch,
  onChangeNewCategoryName,
  onDeleteAccount,
  onDeleteCategory,
  onDeleteSubcategory,
  onDeleteTag,
  onRemoveCustomField,
  onRenameTag,
  onRenameAccount,
  onResetCategories,
  onSaveCategory,
  onSelectCategory,
  onUpdateCategory,
  onUpdateAccountNumber,
  onUpdateCustomField,
  onUpdateInitialBalance,
  onUpdateMonitoringOptions,
  onUpdateSubcategory,
  onUpdateTagReminderFrequency,
  selectedCategoryId,
  setCustomFieldDrafts,
  setSubcategoryDrafts,
  subcategoryDrafts,
  tagCatalog,
  tagReminderFrequencies,
  transactions,
}: {
  accountNumbers: Record<string, string>;
  accountRows: AccountSettingsRow[];
  categoryBalanceAlerts: CategoryBalanceAlert[];
  categorySearch: string;
  categories: CategoryDefinition[];
  customFieldDrafts: Record<string, CustomFieldDraft>;
  managementSummary: MonthlyMonitoringSummary;
  monitoringOptions: MonitoringOptions;
  newAccountName: string;
  newCategoryName: string;
  onAddAccount: () => void;
  onAddCategory: () => void;
  onAddCustomField: (categoryId: string) => void;
  onAddSubcategory: (categoryId: string) => void;
  onAddTag: (tagName: string) => void;
  onChangeNewAccountName: (name: string) => void;
  onChangeSearch: (search: string) => void;
  onChangeNewCategoryName: (name: string) => void;
  onDeleteAccount: (
    accountId: string,
    mode: AccountDeleteMode,
    targetAccountId?: string,
  ) => void;
  onDeleteCategory: (
    categoryId: string,
    mode: CategoryDeleteMode,
    targetCategoryId?: string,
  ) => void;
  onDeleteSubcategory: (categoryId: string, subcategoryId: string) => void;
  onDeleteTag: (tagName: string) => void;
  onRemoveCustomField: (categoryId: string, fieldId: string) => void;
  onRenameTag: (tagName: string, nextTagName: string) => void;
  onRenameAccount: (accountId: string, nextAccountId: string) => void;
  onResetCategories: () => void;
  onSaveCategory: (category: CategoryDefinition) => void;
  onSelectCategory: (categoryId: string) => void;
  onUpdateCategory: (
    categoryId: string,
    patch: Partial<
      Pick<
        CategoryDefinition,
        | "name"
        | "color"
        | "archived"
        | "balanceAlertEnabled"
        | "customFields"
        | "reminderFrequency"
      >
    >,
  ) => void;
  onUpdateCustomField: (
    categoryId: string,
    fieldId: string,
    patch: Partial<
      Pick<
        CategoryCustomFieldDefinition,
        "label" | "type" | "unit" | "required"
      >
    >,
  ) => void;
  onUpdateAccountNumber: (accountId: string, accountNumber: string) => void;
  onUpdateInitialBalance: (accountId: string, balanceCents: number) => void;
  onUpdateMonitoringOptions: (options: MonitoringOptions) => void;
  onUpdateSubcategory: (
    categoryId: string,
    subcategoryId: string,
    patch: Partial<
      Pick<SubcategoryDefinition, "name" | "archived" | "reminderFrequency">
    >,
  ) => void;
  onUpdateTagReminderFrequency: (
    tagName: string,
    frequency: ReminderFrequency,
  ) => void;
  selectedCategoryId: string;
  setCustomFieldDrafts: Dispatch<
    SetStateAction<Record<string, CustomFieldDraft>>
  >;
  setSubcategoryDrafts: Dispatch<SetStateAction<Record<string, string>>>;
  subcategoryDrafts: Record<string, string>;
  tagCatalog: string[];
  tagReminderFrequencies: Record<string, ReminderFrequency>;
  transactions: BudgetTransaction[];
}) {
  const [activeSettingsTab, setActiveSettingsTab] =
    useState<SettingsTab>("categories");
  const [isResetCategoriesOpen, setIsResetCategoriesOpen] = useState(false);
  const normalizedSearch = normalizeSearch(categorySearch);
  const filteredCategories = categories.filter((category) =>
    normalizeSearch(
      [
        category.name,
        category.subcategories.map((subcategory) => subcategory.name).join(" "),
        (category.customFields ?? []).map((field) => field.label).join(" "),
      ].join(" "),
    ).includes(normalizedSearch),
  );
  const selectedCategory =
    categories.find((category) => category.id === selectedCategoryId) ??
    categories[0];
  const [categoryDraft, setCategoryDraft] = useState<CategoryDefinition | null>(
    () => (selectedCategory ? cloneCategoryDefinition(selectedCategory) : null),
  );
  const [categoryError, setCategoryError] = useState("");
  const [subcategoryDeleteId, setSubcategoryDeleteId] = useState<string | null>(
    null,
  );
  const [deleteDraft, setDeleteDraft] = useState<{
    categoryId: string;
    mode: CategoryDeleteMode;
    targetCategoryId: string;
  } | null>(null);
  const selectedCategoryAlert = selectedCategory
    ? categoryBalanceAlerts.find(
        (alert) => alert.categoryId === selectedCategory.id,
      )
    : undefined;
  const editedCategory =
    categoryDraft?.id === selectedCategory?.id
      ? categoryDraft
      : selectedCategory;
  const selectedCustomFields = editedCategory?.customFields ?? [];
  const selectedCustomFieldDraft = editedCategory
    ? (customFieldDrafts[editedCategory.id] ?? defaultCustomFieldDraft)
    : defaultCustomFieldDraft;
  const categoryTransactionCount = editedCategory
    ? transactions.filter(
        (transaction) => transaction.categoryId === editedCategory.id,
      ).length
    : 0;
  const categoryTransferTargets = editedCategory
    ? categories.filter((category) => category.id !== editedCategory.id)
    : [];
  const categoryDeleteOpen = Boolean(
    editedCategory && deleteDraft?.categoryId === editedCategory.id,
  );
  const hasCategoryDraftChanges = Boolean(
    selectedCategory &&
    editedCategory &&
    !areCategoryDefinitionsEqual(selectedCategory, editedCategory),
  );

  useEffect(() => {
    setCategoryDraft(
      selectedCategory ? cloneCategoryDefinition(selectedCategory) : null,
    );
    setCategoryError("");
    setSubcategoryDeleteId(null);
    setDeleteDraft(null);
  }, [selectedCategory]);

  function patchCustomFieldDraft(
    categoryId: string,
    patch: Partial<CustomFieldDraft>,
  ) {
    setCustomFieldDrafts((currentDrafts) => ({
      ...currentDrafts,
      [categoryId]: {
        ...(currentDrafts[categoryId] ?? defaultCustomFieldDraft),
        ...patch,
      },
    }));
  }

  function patchCategoryDraft(patch: Partial<CategoryDefinition>) {
    setCategoryDraft((currentDraft) =>
      currentDraft ? { ...currentDraft, ...patch } : currentDraft,
    );
    setCategoryError("");
  }

  function patchDraftCustomField(
    fieldId: string,
    patch: Partial<
      Pick<
        CategoryCustomFieldDefinition,
        "label" | "type" | "unit" | "required"
      >
    >,
  ) {
    setCategoryDraft((currentDraft) =>
      currentDraft
        ? {
            ...currentDraft,
            customFields: (currentDraft.customFields ?? []).map((field) =>
              field.id === fieldId
                ? {
                    ...field,
                    ...patch,
                    unit:
                      patch.unit === ""
                        ? undefined
                        : (patch.unit ?? field.unit),
                  }
                : field,
            ),
          }
        : currentDraft,
    );
    setCategoryError("");
  }

  function removeDraftCustomField(fieldId: string) {
    setCategoryDraft((currentDraft) =>
      currentDraft
        ? {
            ...currentDraft,
            customFields: (currentDraft.customFields ?? []).filter(
              (field) => field.id !== fieldId,
            ),
          }
        : currentDraft,
    );
    setCategoryError("");
  }

  function addDraftCustomField(categoryId: string) {
    const draft = customFieldDrafts[categoryId] ?? defaultCustomFieldDraft;
    const trimmedLabel = draft.label.trim();
    if (!trimmedLabel) {
      return;
    }

    setCategoryDraft((currentDraft) => {
      if (!currentDraft) {
        return currentDraft;
      }

      const customFields = currentDraft.customFields ?? [];
      const fieldId = uniqueId(
        createCategoryId(trimmedLabel),
        customFields.map((field) => field.id),
      );
      return {
        ...currentDraft,
        customFields: [
          ...customFields,
          {
            id: fieldId,
            label: trimmedLabel,
            type: draft.type,
            unit: draft.unit.trim() || undefined,
            required: draft.required,
          },
        ],
      };
    });
    setCustomFieldDrafts((currentDrafts) => ({
      ...currentDrafts,
      [categoryId]: { ...defaultCustomFieldDraft },
    }));
    setCategoryError("");
  }

  function patchDraftSubcategory(
    subcategoryId: string,
    patch: Partial<
      Pick<SubcategoryDefinition, "name" | "archived" | "reminderFrequency">
    >,
  ) {
    setCategoryDraft((currentDraft) =>
      currentDraft
        ? {
            ...currentDraft,
            subcategories: currentDraft.subcategories.map((subcategory) =>
              subcategory.id === subcategoryId
                ? { ...subcategory, ...patch }
                : subcategory,
            ),
          }
        : currentDraft,
    );
    setCategoryError("");
  }

  function deleteDraftSubcategory(categoryId: string, subcategoryId: string) {
    onDeleteSubcategory(categoryId, subcategoryId);
    setCategoryDraft((currentDraft) =>
      currentDraft
        ? {
            ...currentDraft,
            subcategories: currentDraft.subcategories.filter(
              (subcategory) => subcategory.id !== subcategoryId,
            ),
          }
        : currentDraft,
    );
    setSubcategoryDeleteId(null);
    setCategoryError("");
  }

  function addDraftSubcategory(categoryId: string) {
    const trimmedName = (subcategoryDrafts[categoryId] ?? "").trim();
    if (!trimmedName) {
      return;
    }

    setCategoryDraft((currentDraft) => {
      if (!currentDraft) {
        return currentDraft;
      }

      const subcategoryId = uniqueId(
        createCategoryId(trimmedName),
        currentDraft.subcategories.map((subcategory) => subcategory.id),
      );
      return {
        ...currentDraft,
        subcategories: [
          ...currentDraft.subcategories,
          { id: subcategoryId, name: trimmedName, archived: false },
        ],
      };
    });
    setSubcategoryDrafts((currentDrafts) => ({
      ...currentDrafts,
      [categoryId]: "",
    }));
    setCategoryError("");
  }

  function saveCategoryDraft() {
    if (!editedCategory) {
      return;
    }

    const normalizedCategory = normalizeCategoryForSave(editedCategory);
    if (!normalizedCategory.name) {
      setCategoryError("Le nom de la catégorie ne peut pas être vide.");
      return;
    }
    if (
      categories.some(
        (category) =>
          category.id !== normalizedCategory.id &&
          normalizeSearch(category.name) ===
            normalizeSearch(normalizedCategory.name),
      )
    ) {
      setCategoryError("Une catégorie avec ce nom existe déjà.");
      return;
    }
    if (
      normalizedCategory.subcategories.some((subcategory) => !subcategory.name)
    ) {
      setCategoryError("Toutes les sous-catégories doivent avoir un nom.");
      return;
    }
    if ((normalizedCategory.customFields ?? []).some((field) => !field.label)) {
      setCategoryError(
        "Tous les champs personnalisés doivent avoir un libellé.",
      );
      return;
    }

    onSaveCategory(normalizedCategory);
    setCategoryDraft(cloneCategoryDefinition(normalizedCategory));
    setCategoryError("");
  }

  function resetCategoryDraft() {
    setCategoryDraft(
      selectedCategory ? cloneCategoryDefinition(selectedCategory) : null,
    );
    setCategoryError("");
    setDeleteDraft(null);
  }

  function openDeleteCategory() {
    if (!editedCategory) {
      return;
    }
    const fallbackTarget =
      categories.find((category) => category.id !== editedCategory.id)?.id ??
      "";
    setDeleteDraft({
      categoryId: editedCategory.id,
      mode: fallbackTarget ? "transfer" : "clear",
      targetCategoryId: fallbackTarget,
    });
    setCategoryError("");
  }

  function confirmDeleteCategory() {
    if (!deleteDraft) {
      return;
    }
    if (deleteDraft.mode === "transfer" && !deleteDraft.targetCategoryId) {
      setCategoryError(
        'Choisis une catégorie de destination ou sélectionne "Aucune catégorie".',
      );
      return;
    }

    onDeleteCategory(
      deleteDraft.categoryId,
      deleteDraft.mode,
      deleteDraft.mode === "transfer"
        ? deleteDraft.targetCategoryId
        : undefined,
    );
    setDeleteDraft(null);
    setCategoryError("");
  }

  return (
    <section className="view-stack">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Paramètres du budget</p>
          <h2>Paramètres</h2>
        </div>
        <button
          className="compact-button danger"
          onClick={() => setIsResetCategoriesOpen(true)}
          type="button"
        >
          <RotateCcw aria-hidden="true" size={16} />
          Réinitialiser les catégories
        </button>
      </div>

      {isResetCategoriesOpen ? (
        <div className="inline-confirmation-panel" role="alert">
          <div>
            <strong>Restaurer les catégories par défaut ?</strong>
            <p>
              Les catégories personnalisées seront remplacées. Les transactions
              restent intactes.
            </p>
          </div>
          <div className="inline-confirmation-actions">
            <button
              className="secondary-button"
              onClick={() => setIsResetCategoriesOpen(false)}
              type="button"
            >
              Annuler
            </button>
            <button
              className="delete-transaction-button"
              onClick={() => {
                onResetCategories();
                setIsResetCategoriesOpen(false);
              }}
              type="button"
            >
              Restaurer
            </button>
          </div>
        </div>
      ) : null}

      <div
        className="settings-tabs"
        role="tablist"
        aria-label="Sections des paramètres"
      >
        <SettingsTabButton
          active={activeSettingsTab === "categories"}
          onClick={() => setActiveSettingsTab("categories")}
        >
          Catégories
        </SettingsTabButton>
        <SettingsTabButton
          active={activeSettingsTab === "accounts"}
          onClick={() => setActiveSettingsTab("accounts")}
        >
          Banques
        </SettingsTabButton>
        <SettingsTabButton
          active={activeSettingsTab === "alerts"}
          onClick={() => setActiveSettingsTab("alerts")}
        >
          Alertes
        </SettingsTabButton>
        <SettingsTabButton
          active={activeSettingsTab === "tags"}
          onClick={() => setActiveSettingsTab("tags")}
        >
          Tags
        </SettingsTabButton>
      </div>

      {activeSettingsTab === "accounts" ? (
        <AccountSettingsPanel
          accountNumbers={accountNumbers}
          accountRows={accountRows}
          newAccountName={newAccountName}
          onAddAccount={onAddAccount}
          onChangeNewAccountName={onChangeNewAccountName}
          onDeleteAccount={onDeleteAccount}
          onRenameAccount={onRenameAccount}
          onUpdateAccountNumber={onUpdateAccountNumber}
          onUpdateInitialBalance={onUpdateInitialBalance}
        />
      ) : null}

      {activeSettingsTab === "categories" ? (
        <>
          <div className="section-heading">
            <div>
              <p className="eyebrow">Classement</p>
              <h2>Catégories et sous-catégories</h2>
            </div>
          </div>

          <div className="category-toolbar">
            <label className="search-field">
              Recherche
              <span>
                <Search aria-hidden="true" size={17} />
                <input
                  value={categorySearch}
                  onChange={(event) => onChangeSearch(event.target.value)}
                  placeholder="Catégorie ou sous-catégorie"
                />
              </span>
            </label>
            <label>
              Nouvelle catégorie
              <input
                value={newCategoryName}
                onChange={(event) =>
                  onChangeNewCategoryName(event.target.value)
                }
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    onAddCategory();
                  }
                }}
                placeholder="Ex. Santé, Vacances, Animaux..."
              />
            </label>
            <button
              className="primary-button"
              onClick={onAddCategory}
              type="button"
            >
              <FolderPlus aria-hidden="true" size={18} />
              Ajouter
            </button>
          </div>

          <div className="category-management">
            <aside
              className="category-list-panel"
              aria-label="Liste des catégories"
            >
              {filteredCategories.length > 0 ? (
                filteredCategories.map((category) => (
                  <button
                    className={`category-list-row ${selectedCategory?.id === category.id ? "is-selected" : ""}`}
                    key={category.id}
                    onClick={() => onSelectCategory(category.id)}
                    type="button"
                  >
                    <span
                      className="color-dot"
                      style={{ backgroundColor: category.color }}
                    />
                    <span>
                      <strong>{category.name}</strong>
                      <small>
                        {formatCount(
                          category.subcategories.length,
                          "sous-cat.",
                          "sous-cat.",
                        )}{" "}
                        ·{" "}
                        {(category.customFields ?? []).length > 0
                          ? `${formatCount((category.customFields ?? []).length, "champ")} · `
                          : ""}
                        {category.archived ? "archivée" : "active"}
                        {` · ${formatReminderFrequency(category.reminderFrequency ?? "none")}`}
                        {category.balanceAlertEnabled ? " · solde 0" : ""}
                      </small>
                    </span>
                  </button>
                ))
              ) : (
                <p className="empty-panel-state">Aucune catégorie trouvée.</p>
              )}
            </aside>

            {editedCategory ? (
              <article
                className={`category-detail-panel ${editedCategory.archived ? "is-archived" : ""}`}
              >
                <div className="category-detail-header">
                  <span
                    className="color-dot large"
                    style={{ backgroundColor: editedCategory.color }}
                  />
                  <div>
                    <p className="eyebrow">Catégorie sélectionnée</p>
                    <h3>{editedCategory.name || "Catégorie sans nom"}</h3>
                  </div>
                  <div className="category-detail-actions">
                    <button
                      className="secondary-button"
                      disabled={!hasCategoryDraftChanges}
                      onClick={resetCategoryDraft}
                      type="button"
                    >
                      Annuler
                    </button>
                    <button
                      className="primary-button"
                      disabled={!hasCategoryDraftChanges}
                      onClick={saveCategoryDraft}
                      type="button"
                    >
                      Enregistrer
                    </button>
                    <button
                      className="delete-transaction-button"
                      onClick={openDeleteCategory}
                      type="button"
                    >
                      Supprimer
                    </button>
                  </div>
                </div>

                {categoryError ? (
                  <p className="transaction-edit-error">{categoryError}</p>
                ) : null}

                <div className="category-preview-strip">
                  <span style={{ backgroundColor: editedCategory.color }} />
                  <strong>{editedCategory.name || "Catégorie sans nom"}</strong>
                  <small>
                    {formatCount(
                      editedCategory.subcategories.length,
                      "sous-catégorie",
                    )}{" "}
                    · {formatCount(selectedCustomFields.length, "champ")} ·{" "}
                    {editedCategory.archived ? "archivée" : "active"} ·{" "}
                    {formatReminderFrequency(
                      editedCategory.reminderFrequency ?? "none",
                    )}{" "}
                    · {formatCount(categoryTransactionCount, "transaction")}
                  </small>
                </div>

                {categoryDeleteOpen && deleteDraft ? (
                  <div className="category-delete-panel">
                    <div>
                      <strong>
                        Supprimer {editedCategory.name || "cette catégorie"} ?
                      </strong>
                      <p>
                        {formatCount(categoryTransactionCount, "transaction")}{" "}
                        {pluralize(
                          categoryTransactionCount,
                          "utilise",
                          "utilisent",
                        )}{" "}
                        cette catégorie. Choisis ce{" "}
                        {pluralize(
                          categoryTransactionCount,
                          "qu'elle devient",
                          "qu'elles deviennent",
                        )}{" "}
                        avant de confirmer.
                      </p>
                    </div>
                    <label className="radio-line">
                      <input
                        checked={deleteDraft.mode === "transfer"}
                        disabled={categoryTransferTargets.length === 0}
                        onChange={() =>
                          setDeleteDraft({
                            ...deleteDraft,
                            mode: "transfer",
                            targetCategoryId:
                              categoryTransferTargets[0]?.id ?? "",
                          })
                        }
                        type="radio"
                      />
                      Transférer vers une autre catégorie
                    </label>
                    {deleteDraft.mode === "transfer" ? (
                      <label>
                        Catégorie de destination
                        <select
                          onChange={(event) =>
                            setDeleteDraft({
                              ...deleteDraft,
                              targetCategoryId: event.target.value,
                            })
                          }
                          value={deleteDraft.targetCategoryId}
                        >
                          {categoryTransferTargets.map((category) => (
                            <option key={category.id} value={category.id}>
                              {category.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    ) : null}
                    <label className="radio-line danger">
                      <input
                        checked={deleteDraft.mode === "clear"}
                        onChange={() =>
                          setDeleteDraft({
                            ...deleteDraft,
                            mode: "clear",
                            targetCategoryId: "",
                          })
                        }
                        type="radio"
                      />
                      Ne transférer nulle part, remettre{" "}
                      {pluralize(
                        categoryTransactionCount,
                        "cette transaction",
                        "ces transactions",
                      )}{" "}
                      en “Sans catégorie”
                    </label>
                    <div className="transaction-edit-actions">
                      <button
                        className="secondary-button"
                        onClick={() => setDeleteDraft(null)}
                        type="button"
                      >
                        Annuler
                      </button>
                      <button
                        className="delete-transaction-button"
                        onClick={confirmDeleteCategory}
                        type="button"
                      >
                        Valider la suppression
                      </button>
                    </div>
                  </div>
                ) : null}

                <div className="category-detail-grid">
                  <label>
                    Nom
                    <input
                      value={editedCategory.name}
                      onChange={(event) =>
                        patchCategoryDraft({ name: event.target.value })
                      }
                    />
                  </label>
                  <label className="color-input">
                    Couleur
                    <input
                      type="color"
                      value={editedCategory.color}
                      onChange={(event) =>
                        patchCategoryDraft({ color: event.target.value })
                      }
                    />
                  </label>
                  <label>
                    Fréquence de référence
                    <select
                      onChange={(event) =>
                        patchCategoryDraft({
                          reminderFrequency: event.target
                            .value as ReminderFrequency,
                        })
                      }
                      value={editedCategory.reminderFrequency ?? "none"}
                    >
                      {reminderFrequencyOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <p className="settings-field-help">
                  Mensuelle alimente les repères réguliers. Les fréquences
                  hebdomadaire, mensuelle et annuelle peuvent créer un rappel
                  selon les délais définis dans l'onglet Alertes.
                </p>

                <div
                  className={`balance-alert-setting ${selectedCategoryAlert ? "has-warning" : ""}`}
                >
                  <label className="checkbox-field">
                    <input
                      checked={Boolean(editedCategory.balanceAlertEnabled)}
                      onChange={(event) =>
                        patchCategoryDraft({
                          balanceAlertEnabled: event.target.checked,
                        })
                      }
                      type="checkbox"
                    />
                    Alerte si le total des mouvements n'est pas à 0
                  </label>
                  <small>
                    {editedCategory.balanceAlertEnabled
                      ? selectedCategoryAlert
                        ? `Écart actuel: ${formatAmount(selectedCategoryAlert.balanceCents)}`
                        : "Équilibrée actuellement."
                      : "Aucune alerte de solde pour cette catégorie."}
                  </small>
                </div>

                <section className="custom-field-panel">
                  <div className="section-heading compact-heading">
                    <div>
                      <p className="eyebrow">Données suivies</p>
                      <h3>Champs de transaction</h3>
                    </div>
                  </div>

                  <div className="custom-field-list">
                    {selectedCustomFields.length > 0 ? (
                      selectedCustomFields.map((field) => (
                        <div className="custom-field-editor" key={field.id}>
                          <label>
                            Libellé
                            <input
                              value={field.label}
                              onChange={(event) =>
                                patchDraftCustomField(field.id, {
                                  label: event.target.value,
                                })
                              }
                            />
                          </label>
                          <label>
                            Type
                            <select
                              value={field.type}
                              onChange={(event) =>
                                patchDraftCustomField(field.id, {
                                  type: event.target
                                    .value as CategoryCustomFieldType,
                                })
                              }
                            >
                              {customFieldTypeOptions.map((option) => (
                                <option key={option.value} value={option.value}>
                                  {option.label}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label>
                            Unité
                            <input
                              value={field.unit ?? ""}
                              onChange={(event) =>
                                patchDraftCustomField(field.id, {
                                  unit: event.target.value,
                                })
                              }
                              placeholder="Ex. L, km, €/L"
                            />
                          </label>
                          <label className="checkbox-field compact">
                            <input
                              checked={Boolean(field.required)}
                              onChange={(event) =>
                                patchDraftCustomField(field.id, {
                                  required: event.target.checked,
                                })
                              }
                              type="checkbox"
                            />
                            Requis
                          </label>
                          <button
                            aria-label={`Supprimer ${field.label}`}
                            className="secondary-button icon-only"
                            onClick={() => removeDraftCustomField(field.id)}
                            title="Supprimer"
                            type="button"
                          >
                            <X aria-hidden="true" size={16} />
                          </button>
                        </div>
                      ))
                    ) : (
                      <p className="empty-panel-state">Aucun champ de suivi.</p>
                    )}
                  </div>

                  <div className="add-custom-field-row">
                    <input
                      value={selectedCustomFieldDraft.label}
                      onChange={(event) =>
                        patchCustomFieldDraft(editedCategory.id, {
                          label: event.target.value,
                        })
                      }
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          addDraftCustomField(editedCategory.id);
                        }
                      }}
                      placeholder="Ex. Kilométrage compteur"
                    />
                    <select
                      value={selectedCustomFieldDraft.type}
                      onChange={(event) =>
                        patchCustomFieldDraft(editedCategory.id, {
                          type: event.target.value as CategoryCustomFieldType,
                        })
                      }
                    >
                      {customFieldTypeOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                    <input
                      value={selectedCustomFieldDraft.unit}
                      onChange={(event) =>
                        patchCustomFieldDraft(editedCategory.id, {
                          unit: event.target.value,
                        })
                      }
                      placeholder="Unité"
                    />
                    <label className="checkbox-field compact">
                      <input
                        checked={selectedCustomFieldDraft.required}
                        onChange={(event) =>
                          patchCustomFieldDraft(editedCategory.id, {
                            required: event.target.checked,
                          })
                        }
                        type="checkbox"
                      />
                      Requis
                    </label>
                    <button
                      className="secondary-button"
                      disabled={!selectedCustomFieldDraft.label.trim()}
                      onClick={() => addDraftCustomField(editedCategory.id)}
                      type="button"
                    >
                      <FolderPlus aria-hidden="true" size={16} />
                      Ajouter
                    </button>
                  </div>
                </section>

                <section className="subcategory-panel">
                  <div className="section-heading compact-heading">
                    <div>
                      <p className="eyebrow">Classement fin</p>
                      <h3>Sous-catégories</h3>
                    </div>
                  </div>

                  <div className="subcategory-list refined">
                    {editedCategory.subcategories.map((subcategory) => (
                      <div className="subcategory-editor" key={subcategory.id}>
                        <input
                          value={subcategory.name}
                          onChange={(event) =>
                            patchDraftSubcategory(subcategory.id, {
                              name: event.target.value,
                            })
                          }
                        />
                        <select
                          aria-label={`Fréquence de ${subcategory.name}`}
                          onChange={(event) =>
                            patchDraftSubcategory(subcategory.id, {
                              reminderFrequency:
                                event.target.value === "inherit"
                                  ? undefined
                                  : (event.target.value as ReminderFrequency),
                            })
                          }
                          value={subcategory.reminderFrequency ?? "inherit"}
                        >
                          <option value="inherit">Comme la catégorie</option>
                          {reminderFrequencyOptions.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                        <button
                          className="delete-transaction-button"
                          onClick={() => setSubcategoryDeleteId(subcategory.id)}
                          title="Supprimer la sous-catégorie sans supprimer ses transactions"
                          type="button"
                        >
                          Supprimer
                        </button>
                        {subcategoryDeleteId === subcategory.id ? (
                          <div
                            className="subcategory-delete-confirmation"
                            role="alert"
                          >
                            <div>
                              <strong>
                                Supprimer « {subcategory.name} » ?
                              </strong>
                              <p>
                                {formatCount(
                                  transactions.filter(
                                    (transaction) =>
                                      transaction.categoryId ===
                                        editedCategory.id &&
                                      transaction.subcategoryId ===
                                        subcategory.id,
                                  ).length,
                                  "transaction conservera sa catégorie mais perdra cette sous-catégorie",
                                  "transactions conserveront leur catégorie mais perdront cette sous-catégorie",
                                )}
                                .
                              </p>
                            </div>
                            <div className="subcategory-delete-actions">
                              <button
                                className="secondary-button"
                                onClick={() => setSubcategoryDeleteId(null)}
                                type="button"
                              >
                                Annuler
                              </button>
                              <button
                                className="delete-transaction-button"
                                onClick={() =>
                                  deleteDraftSubcategory(
                                    editedCategory.id,
                                    subcategory.id,
                                  )
                                }
                                type="button"
                              >
                                Confirmer la suppression
                              </button>
                            </div>
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </div>

                  <div className="add-subcategory-row">
                    <input
                      value={subcategoryDrafts[editedCategory.id] ?? ""}
                      onChange={(event) =>
                        setSubcategoryDrafts((currentDrafts) => ({
                          ...currentDrafts,
                          [editedCategory.id]: event.target.value,
                        }))
                      }
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          addDraftSubcategory(editedCategory.id);
                        }
                      }}
                      placeholder="Ajouter une sous-catégorie"
                    />
                    <button
                      className="secondary-button"
                      onClick={() => addDraftSubcategory(editedCategory.id)}
                      type="button"
                    >
                      Ajouter
                    </button>
                  </div>
                </section>
              </article>
            ) : null}
          </div>
        </>
      ) : null}

      {activeSettingsTab === "alerts" ? (
        <AlertSettingsPanel
          accountRows={accountRows}
          categoryBalanceAlerts={categoryBalanceAlerts}
          categories={categories}
          managementSummary={managementSummary}
          monitoringOptions={monitoringOptions}
          onUpdateCategory={onUpdateCategory}
          onUpdateMonitoringOptions={onUpdateMonitoringOptions}
          tagCatalog={tagCatalog}
        />
      ) : null}

      {activeSettingsTab === "tags" ? (
        <TagSettingsPanel
          categories={categories}
          onAddTag={onAddTag}
          onDeleteTag={onDeleteTag}
          onRenameTag={onRenameTag}
          onUpdateTagReminderFrequency={onUpdateTagReminderFrequency}
          tagCatalog={tagCatalog}
          tagReminderFrequencies={tagReminderFrequencies}
          transactions={transactions}
        />
      ) : null}
    </section>
  );
}

function SettingsTabButton({
  active,
  children,
  onClick,
}: {
  active: boolean;
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      aria-selected={active}
      className={`settings-tab-button ${active ? "is-active" : ""}`}
      onClick={onClick}
      role="tab"
      type="button"
    >
      {children}
    </button>
  );
}

function AlertSettingsPanel({
  accountRows,
  categoryBalanceAlerts,
  categories,
  managementSummary,
  monitoringOptions,
  onUpdateCategory,
  onUpdateMonitoringOptions,
  tagCatalog,
}: {
  accountRows: AccountSettingsRow[];
  categoryBalanceAlerts: CategoryBalanceAlert[];
  categories: CategoryDefinition[];
  managementSummary: MonthlyMonitoringSummary;
  monitoringOptions: MonitoringOptions;
  onUpdateCategory: (
    categoryId: string,
    patch: Partial<
      Pick<
        CategoryDefinition,
        | "name"
        | "color"
        | "archived"
        | "balanceAlertEnabled"
        | "customFields"
        | "reminderFrequency"
      >
    >,
  ) => void;
  onUpdateMonitoringOptions: (options: MonitoringOptions) => void;
  tagCatalog: string[];
}) {
  const alertByCategoryId = new Map(
    categoryBalanceAlerts.map((alert) => [alert.categoryId, alert]),
  );
  const monitoredCategories = categories.filter(
    (category) => category.balanceAlertEnabled,
  );
  const negativeAccounts = accountRows.filter(
    (account) => account.balanceCents < 0,
  );

  function patchMonitoringOptions(patch: Partial<MonitoringOptions>) {
    onUpdateMonitoringOptions({ ...monitoringOptions, ...patch });
  }

  return (
    <section className="settings-panel alert-settings-panel">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Surveillance</p>
          <h2>Alertes</h2>
        </div>
        <span className="section-note">
          {formatCount(
            managementSummary.alerts.length,
            "signal actif",
            "signaux actifs",
          )}
        </span>
      </div>

      <div className="alert-overview-grid">
        <AlertStatusCard
          detail={managementSummary.referenceMonthLabel}
          label="Signaux du mois"
          status={formatCount(managementSummary.alerts.length, "alerte")}
          tone={managementSummary.alerts.length > 0 ? "warning" : "ok"}
        />
        <AlertStatusCard
          detail="fenêtre de comparaison"
          label="Moyenne mobile"
          status={formatCount(
            monitoringOptions.averageMonthCount,
            "mois",
            "mois",
          )}
          tone="info"
        />
        <AlertStatusCard
          detail="mouvement irrégulier"
          label="Seuil important"
          status={formatAmount(monitoringOptions.largeMovementThresholdCents)}
          tone="info"
        />
        <AlertStatusCard
          detail={formatCount(
            accountRows.length,
            "compte suivi",
            "comptes suivis",
          )}
          label="Soldes négatifs"
          status={
            negativeAccounts.length > 0
              ? formatCount(negativeAccounts.length, "compte")
              : "OK"
          }
          tone={negativeAccounts.length > 0 ? "warning" : "ok"}
        />
      </div>

      <section className="watch-section">
        <div className="section-heading compact-heading">
          <div>
            <p className="eyebrow">Échéances récurrentes</p>
            <h3>Rappels avant une dépense attendue</h3>
          </div>
          <label className="alert-toggle-setting">
            <input
              checked={monitoringOptions.reminderAlertsEnabled}
              onChange={(event) =>
                patchMonitoringOptions({
                  reminderAlertsEnabled: event.target.checked,
                })
              }
              type="checkbox"
            />
            Activer les rappels
          </label>
        </div>
        <div className="monitoring-options-grid reminder-options-grid">
          <label>
            Rappel hebdomadaire
            <input
              disabled={!monitoringOptions.reminderAlertsEnabled}
              max="7"
              min="0"
              onChange={(event) =>
                patchMonitoringOptions({
                  weeklyReminderLeadDays: Math.min(
                    7,
                    Math.max(0, Number(event.target.value) || 0),
                  ),
                })
              }
              step="1"
              type="number"
              value={monitoringOptions.weeklyReminderLeadDays}
            />
            <small>Nombre de jours avant l'échéance estimée.</small>
          </label>
          <label>
            Rappel mensuel
            <input
              disabled={!monitoringOptions.reminderAlertsEnabled}
              max="31"
              min="0"
              onChange={(event) =>
                patchMonitoringOptions({
                  monthlyReminderLeadDays: Math.min(
                    31,
                    Math.max(0, Number(event.target.value) || 0),
                  ),
                })
              }
              step="1"
              type="number"
              value={monitoringOptions.monthlyReminderLeadDays}
            />
            <small>Nombre de jours avant l'échéance estimée.</small>
          </label>
          <label>
            Rappel annuel
            <input
              disabled={!monitoringOptions.reminderAlertsEnabled}
              max="365"
              min="0"
              onChange={(event) =>
                patchMonitoringOptions({
                  annualReminderLeadDays: Math.min(
                    365,
                    Math.max(0, Number(event.target.value) || 0),
                  ),
                })
              }
              step="1"
              type="number"
              value={monitoringOptions.annualReminderLeadDays}
            />
            <small>Nombre de jours avant l'échéance estimée.</small>
          </label>
          <label>
            Alertes affichées au maximum
            <input
              max="20"
              min="1"
              onChange={(event) =>
                patchMonitoringOptions({
                  maxDisplayedAlerts: Math.min(
                    20,
                    Math.max(1, Number(event.target.value) || 1),
                  ),
                })
              }
              step="1"
              type="number"
              value={monitoringOptions.maxDisplayedAlerts}
            />
            <small>Limite de la liste sur la page principale.</small>
          </label>
        </div>
      </section>

      <section className="watch-section">
        <div className="section-heading compact-heading">
          <div>
            <p className="eyebrow">Pilotage mensuel</p>
            <h3>Moyennes et seuils</h3>
          </div>
        </div>
        <div className="monitoring-options-grid">
          <label>
            Mois utilisés pour la moyenne
            <select
              onChange={(event) =>
                patchMonitoringOptions({
                  averageMonthCount: Number(event.target.value),
                })
              }
              value={monitoringOptions.averageMonthCount}
            >
              {[3, 6, 9, 12, 18, 24].map((monthCount) => (
                <option key={monthCount} value={monthCount}>
                  {monthCount} mois
                </option>
              ))}
            </select>
          </label>
          <label>
            Mouvement irrégulier important
            <input
              disabled={!monitoringOptions.largeMovementAlertsEnabled}
              min="0"
              onChange={(event) =>
                patchMonitoringOptions({
                  largeMovementThresholdCents: Math.round(
                    Math.max(0, Number(event.target.value) || 0) * 100,
                  ),
                })
              }
              step="10"
              type="number"
              value={monitoringOptions.largeMovementThresholdCents / 100}
            />
            <small>Montant en euros, positif ou négatif.</small>
          </label>
          <label>
            Dépassement minimum
            <input
              disabled={!monitoringOptions.overrunAlertsEnabled}
              min="0"
              onChange={(event) =>
                patchMonitoringOptions({
                  overrunMinimumCents: Math.round(
                    Math.max(0, Number(event.target.value) || 0) * 100,
                  ),
                })
              }
              step="5"
              type="number"
              value={monitoringOptions.overrunMinimumCents / 100}
            />
            <small>Écart minimal en euros avant d'afficher une alerte.</small>
          </label>
          <label>
            Dépassement relatif
            <input
              disabled={!monitoringOptions.overrunAlertsEnabled}
              min="0"
              onChange={(event) =>
                patchMonitoringOptions({
                  overrunPercent: Math.max(0, Number(event.target.value) || 0),
                })
              }
              step="1"
              type="number"
              value={monitoringOptions.overrunPercent}
            />
            <small>Pourcentage minimal, affiché avec le montant réel.</small>
          </label>
        </div>
        <div className="alert-toggle-row">
          <label className="alert-toggle-setting">
            <input
              checked={monitoringOptions.overrunAlertsEnabled}
              onChange={(event) =>
                patchMonitoringOptions({
                  overrunAlertsEnabled: event.target.checked,
                })
              }
              type="checkbox"
            />
            Alertes de dépassement de moyenne
          </label>
          <label className="alert-toggle-setting">
            <input
              checked={monitoringOptions.largeMovementAlertsEnabled}
              onChange={(event) =>
                patchMonitoringOptions({
                  largeMovementAlertsEnabled: event.target.checked,
                })
              }
              type="checkbox"
            />
            Alertes de gros mouvements irréguliers
          </label>
        </div>
      </section>

      <section className="watch-section">
        <div className="section-heading compact-heading">
          <div>
            <p className="eyebrow">Exceptions</p>
            <h3>Ignorer les gros mouvements de certaines catégories</h3>
          </div>
        </div>
        <div className="category-watch-list">
          {categories
            .slice()
            .sort((left, right) => left.name.localeCompare(right.name, "fr-BE"))
            .map((category) => {
              const ignored =
                monitoringOptions.ignoredIrregularCategoryIds.includes(
                  category.id,
                );
              return (
                <label
                  className={`category-watch-row ${ignored ? "is-enabled" : ""}`}
                  key={category.id}
                >
                  <input
                    checked={ignored}
                    onChange={(event) =>
                      patchMonitoringOptions({
                        ignoredIrregularCategoryIds: event.target.checked
                          ? [
                              ...monitoringOptions.ignoredIrregularCategoryIds,
                              category.id,
                            ]
                          : monitoringOptions.ignoredIrregularCategoryIds.filter(
                              (categoryId) => categoryId !== category.id,
                            ),
                      })
                    }
                    type="checkbox"
                  />
                  <span
                    className="color-dot"
                    style={{ backgroundColor: category.color }}
                  />
                  <span>
                    <strong>{category.name}</strong>
                    <small>
                      {ignored
                        ? "Les gros mouvements sont ignorés"
                        : "Alertes actives"}
                    </small>
                  </span>
                </label>
              );
            })}
        </div>
      </section>

      <section className="watch-section">
        <div className="section-heading compact-heading">
          <div>
            <p className="eyebrow">Exceptions par tag</p>
            <h3>Ignorer les gros mouvements portant certains tags</h3>
          </div>
        </div>
        {tagCatalog.length > 0 ? (
          <div className="category-watch-list">
            {tagCatalog
              .slice()
              .sort((left, right) => left.localeCompare(right, "fr-BE"))
              .map((tag) => {
                const ignored = monitoringOptions.ignoredIrregularTags.some(
                  (ignoredTag) =>
                    normalizeSearch(ignoredTag) === normalizeSearch(tag),
                );
                return (
                  <label
                    className={`category-watch-row tag-watch-row ${ignored ? "is-enabled" : ""}`}
                    key={tag}
                  >
                    <input
                      checked={ignored}
                      onChange={(event) =>
                        patchMonitoringOptions({
                          ignoredIrregularTags: event.target.checked
                            ? [...monitoringOptions.ignoredIrregularTags, tag]
                            : monitoringOptions.ignoredIrregularTags.filter(
                                (ignoredTag) =>
                                  normalizeSearch(ignoredTag) !==
                                  normalizeSearch(tag),
                              ),
                        })
                      }
                      type="checkbox"
                    />
                    <span className="tag-watch-mark">#</span>
                    <span>
                      <strong>{tag}</strong>
                      <small>
                        {ignored
                          ? "Les gros mouvements sont ignorés"
                          : "Alertes actives"}
                      </small>
                    </span>
                  </label>
                );
              })}
          </div>
        ) : (
          <p className="empty-panel-state">Aucun tag disponible.</p>
        )}
      </section>

      <section className="watch-section">
        <div className="section-heading compact-heading">
          <div>
            <p className="eyebrow">Configurable</p>
            <h3>Catégories dont le total doit revenir à zéro</h3>
          </div>
        </div>
        <div className="monitoring-options-grid balance-tolerance-grid">
          <label>
            Tolérance avant alerte
            <input
              min="0"
              onChange={(event) =>
                patchMonitoringOptions({
                  balanceAlertToleranceCents: Math.round(
                    Math.max(0, Number(event.target.value) || 0) * 100,
                  ),
                })
              }
              step="1"
              type="number"
              value={monitoringOptions.balanceAlertToleranceCents / 100}
            />
            <small>
              Écart accepté en euros pour les catégories surveillées.
            </small>
          </label>
        </div>
        <div className="category-watch-list">
          {categories
            .slice()
            .sort((left, right) => left.name.localeCompare(right.name, "fr-BE"))
            .map((category) => {
              const alert = alertByCategoryId.get(category.id);
              const enabled = Boolean(category.balanceAlertEnabled);
              return (
                <label
                  className={`category-watch-row ${enabled ? "is-enabled" : ""} ${alert ? "has-alert" : ""}`}
                  key={category.id}
                >
                  <input
                    checked={enabled}
                    onChange={(event) =>
                      onUpdateCategory(category.id, {
                        balanceAlertEnabled: event.target.checked,
                      })
                    }
                    type="checkbox"
                  />
                  <span
                    className="color-dot"
                    style={{ backgroundColor: category.color }}
                  />
                  <span>
                    <strong>{category.name}</strong>
                    <small>
                      {enabled
                        ? alert
                          ? `Écart: ${formatAmount(alert.balanceCents)}`
                          : "Surveillée, équilibrée"
                        : "Non surveillée"}
                    </small>
                  </span>
                </label>
              );
            })}
        </div>
      </section>
    </section>
  );
}

function AlertStatusCard({
  detail,
  label,
  status,
  tone,
}: {
  detail: string;
  label: string;
  status: string;
  tone: "info" | "ok" | "warning";
}) {
  return (
    <article className={`alert-status-card tone-${tone}`}>
      <span>{label}</span>
      <strong>{status}</strong>
      <small>{detail}</small>
    </article>
  );
}

function TagSettingsPanel({
  categories,
  onAddTag,
  onDeleteTag,
  onRenameTag,
  onUpdateTagReminderFrequency,
  tagCatalog,
  tagReminderFrequencies,
  transactions,
}: {
  categories: CategoryDefinition[];
  onAddTag: (tagName: string) => void;
  onDeleteTag: (tagName: string) => void;
  onRenameTag: (tagName: string, nextTagName: string) => void;
  onUpdateTagReminderFrequency: (
    tagName: string,
    frequency: ReminderFrequency,
  ) => void;
  tagCatalog: string[];
  tagReminderFrequencies: Record<string, ReminderFrequency>;
  transactions: BudgetTransaction[];
}) {
  const [deleteTagName, setDeleteTagName] = useState<string | null>(null);
  const [expandedCategoryTagName, setExpandedCategoryTagName] = useState<
    string | null
  >(null);
  const [newTagName, setNewTagName] = useState("");
  const [tagDrafts, setTagDrafts] = useState<Record<string, string>>({});
  const [tagError, setTagError] = useState("");
  const rows = useMemo(
    () => buildTagSettingsRows(transactions, categories, tagCatalog),
    [categories, tagCatalog, transactions],
  );

  function addTag() {
    const nextTagName = normalizeTagName(newTagName);
    const validationError = getTagValidationError(nextTagName, tagCatalog);
    if (validationError) {
      setTagError(validationError);
      return;
    }

    onAddTag(nextTagName);
    setNewTagName("");
    setTagError("");
  }

  function renameTag(tagName: string) {
    const nextTagName = normalizeTagName(tagDrafts[tagName] ?? tagName);
    const validationError = getTagValidationError(
      nextTagName,
      tagCatalog,
      tagName,
    );
    if (validationError) {
      setTagError(validationError);
      return;
    }

    onRenameTag(tagName, nextTagName);
    setTagDrafts((currentDrafts) => {
      const { [tagName]: _removedDraft, ...nextDrafts } = currentDrafts;
      return nextDrafts;
    });
    setDeleteTagName(null);
    setTagError("");
  }

  function deleteTag(tagName: string) {
    onDeleteTag(tagName);
    setTagDrafts((currentDrafts) => {
      const { [tagName]: _removedDraft, ...nextDrafts } = currentDrafts;
      return nextDrafts;
    });
    setDeleteTagName(null);
    setTagError("");
  }

  return (
    <section className="settings-panel tag-settings-panel">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Classement transversal</p>
          <h2>Tags</h2>
        </div>
        <span className="section-note">
          {formatCount(rows.length, "tag disponible", "tags disponibles")}
        </span>
      </div>

      <div className="tag-add-row">
        <label>
          Nouveau tag
          <input
            onChange={(event) => {
              setNewTagName(event.target.value);
              setTagError("");
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                addTag();
              }
            }}
            placeholder="Ex. Remboursement, Fiscalité, Vacances..."
            value={newTagName}
          />
        </label>
        <button className="primary-button" onClick={addTag} type="button">
          <Plus aria-hidden="true" size={17} />
          Ajouter
        </button>
      </div>

      {tagError ? <p className="transaction-edit-error">{tagError}</p> : null}

      <div className="tag-management-list">
        {rows.length > 0 ? (
          rows.map((row) => {
            const draftValue = tagDrafts[row.tag] ?? row.tag;
            const hasDraftChanges = draftValue.trim() !== row.tag;
            const isCategoriesOpen = expandedCategoryTagName === row.tag;
            const isDeleteOpen = deleteTagName === row.tag;

            return (
              <article
                className={`tag-management-row ${row.transactionCount === 0 ? "is-catalog-only" : ""}`}
                key={row.tag}
              >
                <div className="tag-management-main">
                  <span className="tag-token">
                    <Tags aria-hidden="true" size={14} />
                  </span>
                  <div>
                    <strong>{row.tag}</strong>
                    <div className="tag-management-stats">
                      <span>
                        {formatCount(row.transactionCount, "transaction")}
                      </span>
                      <button
                        aria-expanded={isCategoriesOpen}
                        className="tag-stat-button"
                        disabled={row.categoryCount === 0}
                        onClick={() =>
                          setExpandedCategoryTagName((currentTagName) =>
                            currentTagName === row.tag ? null : row.tag,
                          )
                        }
                        type="button"
                      >
                        {formatCount(row.categoryCount, "catégorie")}
                      </button>
                      <span className={getSignedAmountToneClass(row.netCents)}>
                        {formatAmount(row.netCents)}
                      </span>
                      <span>
                        {row.lastTransactionDate
                          ? `Dernier ${formatDate(row.lastTransactionDate)}`
                          : "Catalogue uniquement"}
                      </span>
                    </div>
                  </div>
                </div>

                <label className="tag-rename-field">
                  Nom
                  <input
                    onChange={(event) => {
                      setTagDrafts((currentDrafts) => ({
                        ...currentDrafts,
                        [row.tag]: event.target.value,
                      }));
                      setTagError("");
                    }}
                    value={draftValue}
                  />
                </label>

                <label className="tag-frequency-field">
                  Fréquence
                  <select
                    onChange={(event) =>
                      onUpdateTagReminderFrequency(
                        row.tag,
                        event.target.value as ReminderFrequency,
                      )
                    }
                    value={findTagReminderFrequency(
                      row.tag,
                      tagReminderFrequencies,
                    )}
                  >
                    {reminderFrequencyOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="tag-management-actions">
                  <button
                    className="secondary-button"
                    disabled={!hasDraftChanges}
                    onClick={() => renameTag(row.tag)}
                    type="button"
                  >
                    Enregistrer
                  </button>
                  <button
                    className="delete-transaction-button"
                    onClick={() => setDeleteTagName(row.tag)}
                    type="button"
                  >
                    Supprimer
                  </button>
                </div>

                {isCategoriesOpen ? (
                  <div className="tag-category-panel">
                    <strong>Catégories concernées</strong>
                    <div>
                      {row.categoryNames.map((categoryName) => (
                        <span key={categoryName}>{categoryName}</span>
                      ))}
                    </div>
                  </div>
                ) : null}

                {isDeleteOpen ? (
                  <div className="tag-delete-panel">
                    <div>
                      <strong>Supprimer le tag {row.tag} ?</strong>
                      <p>
                        Il sera retiré de{" "}
                        {formatCount(row.transactionCount, "transaction")}.
                      </p>
                    </div>
                    <div className="transaction-edit-actions">
                      <button
                        className="secondary-button"
                        onClick={() => setDeleteTagName(null)}
                        type="button"
                      >
                        Annuler
                      </button>
                      <button
                        className="delete-transaction-button"
                        onClick={() => deleteTag(row.tag)}
                        type="button"
                      >
                        Confirmer
                      </button>
                    </div>
                  </div>
                ) : null}
              </article>
            );
          })
        ) : (
          <p className="empty-panel-state">Aucun tag disponible.</p>
        )}
      </div>
    </section>
  );
}

function findTagReminderFrequency(
  tagName: string,
  frequencies: Record<string, ReminderFrequency>,
): ReminderFrequency {
  const normalizedTag = normalizeSearch(tagName);
  return (
    Object.entries(frequencies).find(
      ([candidate]) => normalizeSearch(candidate) === normalizedTag,
    )?.[1] ?? "none"
  );
}

function formatReminderFrequency(frequency: ReminderFrequency): string {
  return (
    reminderFrequencyOptions.find((option) => option.value === frequency)
      ?.label ?? "Pas de fréquence"
  ).toLowerCase();
}

function normalizeSearch(value: string): string {
  return removeDiacritics(value).toLowerCase().trim();
}

function cloneCategoryDefinition(
  category: CategoryDefinition,
): CategoryDefinition {
  return {
    ...category,
    customFields: category.customFields?.map((field) => ({ ...field })) ?? [],
    subcategories: category.subcategories.map((subcategory) => ({
      ...subcategory,
    })),
  };
}

function normalizeCategoryForSave(
  category: CategoryDefinition,
): CategoryDefinition {
  return {
    ...category,
    color: category.color || "#3158a6",
    customFields: (category.customFields ?? []).map((field) => ({
      ...field,
      label: field.label.trim(),
      unit: field.unit?.trim() || undefined,
    })),
    name: category.name.trim(),
    subcategories: category.subcategories.map((subcategory) => ({
      ...subcategory,
      name: subcategory.name.trim(),
    })),
  };
}

function areCategoryDefinitionsEqual(
  left: CategoryDefinition,
  right: CategoryDefinition,
): boolean {
  return (
    JSON.stringify(normalizeCategoryForSave(left)) ===
    JSON.stringify(normalizeCategoryForSave(right))
  );
}

function uniqueId(baseId: string, existingIds: string[]): string {
  if (!existingIds.includes(baseId)) {
    return baseId;
  }
  let suffix = 2;
  while (existingIds.includes(`${baseId}-${suffix}`)) {
    suffix += 1;
  }
  return `${baseId}-${suffix}`;
}

function normalizeTagName(tagName: string): string {
  return tagName.replace(/\s+/g, " ").trim();
}

function getTagKey(tagName: string): string {
  return normalizeSearch(tagName);
}

function getTagValidationError(
  tagName: string,
  tagCatalog: string[],
  currentTagName?: string,
): string {
  if (!tagName) {
    return "Le nom du tag ne peut pas être vide.";
  }
  if (tagName.includes(",")) {
    return "Un tag ne peut pas contenir de virgule.";
  }
  if (
    tagCatalog.some(
      (tag) =>
        getTagKey(tag) === getTagKey(tagName) &&
        (!currentTagName || getTagKey(tag) !== getTagKey(currentTagName)),
    )
  ) {
    return "Ce tag existe déjà.";
  }
  return "";
}

function buildTagSettingsRows(
  transactions: BudgetTransaction[],
  categories: CategoryDefinition[],
  tagCatalog: string[],
): TagSettingsRow[] {
  const categoryNameById = new Map(
    categories.map((category) => [category.id, category.name]),
  );
  const rowsByTagKey = new Map<string, TagSettingsRow>();
  for (const tag of tagCatalog) {
    rowsByTagKey.set(getTagKey(tag), {
      categoryCount: 0,
      categoryNames: [],
      netCents: 0,
      tag,
      transactionCount: 0,
    });
  }

  for (const transaction of transactions) {
    for (const tag of [
      ...new Set(transaction.tags.map(normalizeTagName)),
    ].filter(Boolean)) {
      const tagKey = getTagKey(tag);
      const row = rowsByTagKey.get(tagKey) ?? {
        categoryCount: 0,
        categoryNames: [],
        netCents: 0,
        tag,
        transactionCount: 0,
      };
      const categoryName =
        categoryNameById.get(transaction.categoryId) ?? transaction.categoryId;
      row.transactionCount += 1;
      row.netCents += transaction.amountCents;
      if (!row.categoryNames.includes(categoryName)) {
        row.categoryNames.push(categoryName);
        row.categoryCount = row.categoryNames.length;
      }
      if (
        !row.lastTransactionDate ||
        transaction.date > row.lastTransactionDate
      ) {
        row.lastTransactionDate = transaction.date;
      }
      rowsByTagKey.set(tagKey, row);
    }
  }

  return [...rowsByTagKey.values()]
    .map((row) => ({
      ...row,
      categoryNames: row.categoryNames.sort((left, right) =>
        left.localeCompare(right, "fr-BE", { sensitivity: "base" }),
      ),
    }))
    .sort((left, right) =>
      left.tag.localeCompare(right.tag, "fr-BE", { sensitivity: "base" }),
    );
}
