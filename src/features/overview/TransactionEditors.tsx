import { Check, Plus, X } from "lucide-react";
import { useState } from "react";
import type { CategoryDefinition } from "../../domain/budgetModel";
import { type EnrichedBudgetTransaction } from "../../domain/transactionFilters";
import { formatCount, pluralize } from "../../shared/formatters";

import {
  BatchEditField,
  TransactionBatchEditDraft,
  TransactionEditDraft,
  appendTagToTagsInput,
  getTagSuggestions,
} from "./transactionEditModel";
export function TransactionEditAccordion({
  categories,
  isNew = false,
  onCancel,
  deleteConfirmationVisible,
  draft,
  error,
  onCancelDelete,
  onConfirmDelete,
  onPatchCustomField,
  onPatchDraft,
  onQuickCreateCategory,
  onQuickCreateSubcategory,
  onQuickCreateTag,
  onRequestDelete,
  onSave,
  tagCatalog,
  transaction,
  trackedAccounts,
}: {
  categories: CategoryDefinition[];
  isNew?: boolean;
  onCancel: () => void;
  deleteConfirmationVisible: boolean;
  draft: TransactionEditDraft;
  error: string;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
  onPatchCustomField: (fieldId: string, value: string) => void;
  onPatchDraft: (patch: Partial<TransactionEditDraft>) => void;
  onQuickCreateCategory: (name: string) => string | undefined;
  onQuickCreateSubcategory: (
    categoryId: string,
    name: string,
  ) => string | undefined;
  onQuickCreateTag: (name: string) => string | undefined;
  onRequestDelete: () => void;
  onSave: () => void;
  tagCatalog: string[];
  transaction: EnrichedBudgetTransaction;
  trackedAccounts: string[];
}) {
  const selectedCategory = categories.find(
    (category) => category.id === draft.categoryId,
  );
  const subcategories = selectedCategory?.subcategories ?? [];
  const customFields = selectedCategory?.customFields ?? [];
  const accountOptions = trackedAccounts.includes(draft.accountId)
    ? trackedAccounts
    : [...trackedAccounts, draft.accountId].filter(Boolean);

  return (
    <form
      className="transaction-edit-panel"
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
    >
      <div className="transaction-edit-heading">
        <div>
          <p className="eyebrow">
            {isNew
              ? "Nouvelle transaction · brouillon non enregistré"
              : "Modification"}
          </p>
          <h3>{transaction.description}</h3>
        </div>
      </div>

      <div className="transaction-edit-grid">
        <label>
          Date
          <input
            onChange={(event) => onPatchDraft({ date: event.target.value })}
            type="date"
            value={draft.date}
          />
        </label>
        <label>
          Montant signé
          <input
            inputMode="decimal"
            onChange={(event) =>
              onPatchDraft({ amountValue: event.target.value })
            }
            placeholder="-42,50"
            value={draft.amountValue}
          />
        </label>
        <label>
          Compte
          <select
            onChange={(event) =>
              onPatchDraft({ accountId: event.target.value })
            }
            value={draft.accountId}
          >
            {accountOptions.map((accountId) => (
              <option key={accountId} value={accountId}>
                {accountId}
              </option>
            ))}
          </select>
        </label>
        <label>
          Bénéficiaire
          <input
            onChange={(event) =>
              onPatchDraft({ beneficiary: event.target.value })
            }
            placeholder="Optionnel"
            value={draft.beneficiary}
          />
        </label>
        <label className="wide-field">
          Description
          <input
            onChange={(event) =>
              onPatchDraft({ description: event.target.value })
            }
            value={draft.description}
          />
        </label>
        <label className="wide-field">
          Libellé bancaire original
          <textarea
            onChange={(event) =>
              onPatchDraft({ originalBankLabel: event.target.value })
            }
            placeholder="Optionnel — libellé brut fourni par la banque"
            rows={2}
            value={draft.originalBankLabel}
          />
        </label>
        <div className="transaction-quick-create-field">
          <label>
            Catégorie
            <select
              onChange={(event) =>
                onPatchDraft({
                  categoryId: event.target.value,
                  customFields: {},
                  subcategoryId: "",
                })
              }
              value={draft.categoryId}
            >
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>
          <QuickCreateControl
            actionLabel="Nouvelle catégorie"
            onCreate={(name) => {
              const categoryId = onQuickCreateCategory(name);
              if (!categoryId) {
                return false;
              }
              onPatchDraft({ categoryId, customFields: {}, subcategoryId: "" });
              return true;
            }}
            placeholder="Nom de la catégorie"
          />
        </div>
        <div className="transaction-quick-create-field">
          <label>
            Sous-catégorie
            <select
              disabled={!selectedCategory}
              onChange={(event) =>
                onPatchDraft({ subcategoryId: event.target.value })
              }
              value={draft.subcategoryId}
            >
              <option value="">Aucune</option>
              {subcategories.map((subcategory) => (
                <option key={subcategory.id} value={subcategory.id}>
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
              const subcategoryId = onQuickCreateSubcategory(
                selectedCategory.id,
                name,
              );
              if (!subcategoryId) {
                return false;
              }
              onPatchDraft({ subcategoryId });
              return true;
            }}
            placeholder="Nom de la sous-catégorie"
          />
        </div>
        <div className="wide-field tag-editor-field">
          <label>
            Tags
            <input
              onChange={(event) =>
                onPatchDraft({ tagsValue: event.target.value })
              }
              placeholder="Maison, Santé, Récurrent"
              value={draft.tagsValue}
            />
          </label>
          <TagSuggestionChips
            onPickTag={(tag) =>
              onPatchDraft({
                tagsValue: appendTagToTagsInput(draft.tagsValue, tag),
              })
            }
            tagCatalog={tagCatalog}
            tagsValue={draft.tagsValue}
          />
          <QuickCreateControl
            actionLabel="Nouveau tag"
            onCreate={(name) => {
              const tag = onQuickCreateTag(name);
              if (!tag) {
                return false;
              }
              onPatchDraft({
                tagsValue: appendTagToTagsInput(draft.tagsValue, tag),
              });
              return true;
            }}
            placeholder="Nom du tag"
          />
        </div>
      </div>

      {customFields.length > 0 ? (
        <div className="transaction-edit-custom-fields">
          <h4>Champs spéciaux</h4>
          <div className="transaction-edit-grid compact">
            {customFields.map((field) => (
              <label key={field.id}>
                {field.label}
                <span className={field.unit ? "unit-input" : undefined}>
                  <input
                    onChange={(event) =>
                      onPatchCustomField(field.id, event.target.value)
                    }
                    required={field.required}
                    type={field.type === "number" ? "number" : field.type}
                    value={draft.customFields[field.id] ?? ""}
                  />
                  {field.unit ? <small>{field.unit}</small> : null}
                </span>
              </label>
            ))}
          </div>
        </div>
      ) : null}

      {error ? <p className="transaction-edit-error">{error}</p> : null}

      {deleteConfirmationVisible ? (
        <div className="transaction-delete-confirmation">
          <div>
            <strong>Confirmer la suppression ?</strong>
            <p>La transaction sera retirée des totaux et de la liste locale.</p>
          </div>
          <div className="transaction-edit-actions">
            <button
              className="secondary-button"
              onClick={onCancelDelete}
              type="button"
            >
              Annuler
            </button>
            <button
              className="delete-transaction-button"
              onClick={onConfirmDelete}
              type="button"
            >
              Supprimer définitivement
            </button>
          </div>
        </div>
      ) : (
        <div className="transaction-edit-actions">
          <button className="secondary-button" onClick={onCancel} type="button">
            Annuler
          </button>
          {!isNew ? (
            <button
              className="delete-transaction-button"
              onClick={onRequestDelete}
              type="button"
            >
              Supprimer
            </button>
          ) : null}
          <button className="save-transaction-button" type="submit">
            Enregistrer
          </button>
        </div>
      )}
    </form>
  );
}

export function TransactionBatchEditAccordion({
  accountOptions,
  categories,
  confirmationVisible,
  draft,
  error,
  onApply,
  onCancel,
  onCancelConfirmation,
  onPatchDraft,
  onRequestConfirmation,
  onToggleField,
  selectedFieldLabels,
  selectedTransactionCount,
  tagCatalog,
}: {
  accountOptions: string[];
  categories: CategoryDefinition[];
  confirmationVisible: boolean;
  draft: TransactionBatchEditDraft;
  error: string;
  onApply: () => void;
  onCancel: () => void;
  onCancelConfirmation: () => void;
  onPatchDraft: (
    patch: Partial<Omit<TransactionBatchEditDraft, "enabledFields">>,
  ) => void;
  onRequestConfirmation: () => void;
  onToggleField: (field: BatchEditField, enabled: boolean) => void;
  selectedFieldLabels: string[];
  selectedTransactionCount: number;
  tagCatalog: string[];
}) {
  const selectedCategory = categories.find(
    (category) => category.id === draft.categoryId,
  );
  const subcategories = selectedCategory?.subcategories ?? [];

  function isFieldEnabled(field: BatchEditField) {
    return draft.enabledFields.includes(field);
  }

  return (
    <form
      className="transaction-edit-panel transaction-batch-edit-panel"
      onSubmit={(event) => {
        event.preventDefault();
        onRequestConfirmation();
      }}
    >
      <div className="transaction-edit-heading batch-edit-heading">
        <div>
          <p className="eyebrow">Modifications groupées</p>
          <h3>
            {formatCount(selectedTransactionCount, "transaction")}{" "}
            {pluralize(
              selectedTransactionCount,
              "sélectionnée",
              "sélectionnées",
            )}
          </h3>
        </div>
        <span className="batch-warning-pill">
          {formatCount(
            draft.enabledFields.length,
            "champ actif",
            "champs actifs",
          )}
        </span>
      </div>

      <div className="batch-edit-grid">
        <label
          className={`batch-field ${isFieldEnabled("date") ? "is-enabled" : ""}`}
        >
          <span className="batch-field-toggle">
            <input
              checked={isFieldEnabled("date")}
              onChange={(event) => onToggleField("date", event.target.checked)}
              type="checkbox"
            />
            Date
          </span>
          <input
            disabled={!isFieldEnabled("date")}
            onChange={(event) => onPatchDraft({ date: event.target.value })}
            type="date"
            value={draft.date}
          />
        </label>

        <label
          className={`batch-field ${isFieldEnabled("amountCents") ? "is-enabled" : ""}`}
        >
          <span className="batch-field-toggle">
            <input
              checked={isFieldEnabled("amountCents")}
              onChange={(event) =>
                onToggleField("amountCents", event.target.checked)
              }
              type="checkbox"
            />
            Montant signé
          </span>
          <input
            disabled={!isFieldEnabled("amountCents")}
            inputMode="decimal"
            onChange={(event) =>
              onPatchDraft({ amountValue: event.target.value })
            }
            placeholder="Valeurs différentes"
            value={draft.amountValue}
          />
        </label>

        <label
          className={`batch-field ${isFieldEnabled("accountId") ? "is-enabled" : ""}`}
        >
          <span className="batch-field-toggle">
            <input
              checked={isFieldEnabled("accountId")}
              onChange={(event) =>
                onToggleField("accountId", event.target.checked)
              }
              type="checkbox"
            />
            Compte
          </span>
          <select
            disabled={!isFieldEnabled("accountId")}
            onChange={(event) =>
              onPatchDraft({ accountId: event.target.value })
            }
            value={draft.accountId}
          >
            <option value="">
              {isFieldEnabled("accountId")
                ? "Choisir..."
                : "Valeurs différentes"}
            </option>
            {accountOptions.map((accountId) => (
              <option key={accountId} value={accountId}>
                {accountId}
              </option>
            ))}
          </select>
        </label>

        <label
          className={`batch-field ${isFieldEnabled("beneficiary") ? "is-enabled" : ""}`}
        >
          <span className="batch-field-toggle">
            <input
              checked={isFieldEnabled("beneficiary")}
              onChange={(event) =>
                onToggleField("beneficiary", event.target.checked)
              }
              type="checkbox"
            />
            Bénéficiaire
          </span>
          <input
            disabled={!isFieldEnabled("beneficiary")}
            onChange={(event) =>
              onPatchDraft({ beneficiary: event.target.value })
            }
            placeholder="Vide = effacer"
            value={draft.beneficiary}
          />
        </label>

        <label
          className={`batch-field wide-field ${isFieldEnabled("description") ? "is-enabled" : ""}`}
        >
          <span className="batch-field-toggle">
            <input
              checked={isFieldEnabled("description")}
              onChange={(event) =>
                onToggleField("description", event.target.checked)
              }
              type="checkbox"
            />
            Description
          </span>
          <input
            disabled={!isFieldEnabled("description")}
            onChange={(event) =>
              onPatchDraft({ description: event.target.value })
            }
            placeholder="Valeurs différentes"
            value={draft.description}
          />
        </label>

        <label
          className={`batch-field ${isFieldEnabled("categoryId") ? "is-enabled" : ""}`}
        >
          <span className="batch-field-toggle">
            <input
              checked={isFieldEnabled("categoryId")}
              onChange={(event) =>
                onToggleField("categoryId", event.target.checked)
              }
              type="checkbox"
            />
            Catégorie
          </span>
          <select
            disabled={!isFieldEnabled("categoryId")}
            onChange={(event) =>
              onPatchDraft({ categoryId: event.target.value })
            }
            value={draft.categoryId}
          >
            <option value="">
              {isFieldEnabled("categoryId")
                ? "Choisir..."
                : "Valeurs différentes"}
            </option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </label>

        <label
          className={`batch-field ${isFieldEnabled("subcategoryId") ? "is-enabled" : ""}`}
        >
          <span className="batch-field-toggle">
            <input
              checked={isFieldEnabled("subcategoryId")}
              onChange={(event) =>
                onToggleField("subcategoryId", event.target.checked)
              }
              type="checkbox"
            />
            Sous-catégorie
          </span>
          <select
            disabled={!isFieldEnabled("subcategoryId") || !draft.categoryId}
            onChange={(event) =>
              onPatchDraft({ subcategoryId: event.target.value })
            }
            value={draft.subcategoryId}
          >
            <option value="">
              {isFieldEnabled("subcategoryId")
                ? "Aucune"
                : "Valeurs différentes"}
            </option>
            {subcategories.map((subcategory) => (
              <option key={subcategory.id} value={subcategory.id}>
                {subcategory.name}
              </option>
            ))}
          </select>
        </label>

        <div
          className={`batch-field tag-editor-field ${isFieldEnabled("tagsAdd") ? "is-enabled" : ""}`}
        >
          <label className="batch-field-toggle">
            <input
              checked={isFieldEnabled("tagsAdd")}
              onChange={(event) =>
                onToggleField("tagsAdd", event.target.checked)
              }
              type="checkbox"
            />
            Ajouter des tags
          </label>
          <input
            disabled={!isFieldEnabled("tagsAdd")}
            onChange={(event) =>
              onPatchDraft({ tagsAddValue: event.target.value })
            }
            placeholder="Tag 1, Tag 2"
            value={draft.tagsAddValue}
          />
          {isFieldEnabled("tagsAdd") ? (
            <TagSuggestionChips
              onPickTag={(tag) =>
                onPatchDraft({
                  tagsAddValue: appendTagToTagsInput(draft.tagsAddValue, tag),
                })
              }
              tagCatalog={tagCatalog}
              tagsValue={draft.tagsAddValue}
            />
          ) : null}
        </div>

        <div
          className={`batch-field tag-editor-field ${isFieldEnabled("tagsReplace") ? "is-enabled" : ""}`}
        >
          <label className="batch-field-toggle">
            <input
              checked={isFieldEnabled("tagsReplace")}
              onChange={(event) =>
                onToggleField("tagsReplace", event.target.checked)
              }
              type="checkbox"
            />
            Remplacer les tags
          </label>
          <input
            disabled={!isFieldEnabled("tagsReplace")}
            onChange={(event) =>
              onPatchDraft({ tagsReplaceValue: event.target.value })
            }
            placeholder="Vide = retirer les tags"
            value={draft.tagsReplaceValue}
          />
          {isFieldEnabled("tagsReplace") ? (
            <TagSuggestionChips
              onPickTag={(tag) =>
                onPatchDraft({
                  tagsReplaceValue: appendTagToTagsInput(
                    draft.tagsReplaceValue,
                    tag,
                  ),
                })
              }
              tagCatalog={tagCatalog}
              tagsValue={draft.tagsReplaceValue}
            />
          ) : null}
        </div>
      </div>

      {error ? <p className="transaction-edit-error">{error}</p> : null}

      {confirmationVisible ? (
        <div className="batch-confirmation-panel" role="alertdialog">
          <div>
            <strong>
              {formatCount(selectedTransactionCount, "transaction")}{" "}
              {pluralize(
                selectedTransactionCount,
                "sera modifiée",
                "seront modifiées",
              )}
            </strong>
            <p>
              Champs appliqués:{" "}
              {selectedFieldLabels.length > 0
                ? selectedFieldLabels.join(", ")
                : "aucun"}
              .
            </p>
          </div>
          <div className="transaction-edit-actions">
            <button
              className="secondary-button"
              onClick={onCancelConfirmation}
              type="button"
            >
              Annuler
            </button>
            <button
              className="save-transaction-button"
              onClick={onApply}
              type="button"
            >
              Confirmer
            </button>
          </div>
        </div>
      ) : (
        <div className="transaction-edit-actions">
          <button className="secondary-button" onClick={onCancel} type="button">
            Annuler
          </button>
          <button className="save-transaction-button" type="submit">
            Préparer la modification
          </button>
        </div>
      )}
    </form>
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
    <div className="quick-create-control">
      <input
        aria-label={actionLabel}
        autoFocus
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            submit();
          }
        }}
        placeholder={placeholder}
        value={value}
      />
      <button
        className="quick-create-confirm"
        disabled={!value.trim()}
        onClick={submit}
        type="button"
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
    </div>
  );
}

function TagSuggestionChips({
  onPickTag,
  tagCatalog,
  tagsValue,
}: {
  onPickTag: (tag: string) => void;
  tagCatalog: string[];
  tagsValue: string;
}) {
  const suggestions = getTagSuggestions(tagsValue, tagCatalog);

  if (suggestions.length === 0) {
    return null;
  }

  return (
    <div className="tag-suggestion-row" aria-label="Tags suggérés">
      {suggestions.map((tag) => (
        <button
          className="tag-suggestion-chip"
          key={tag}
          onClick={() => onPickTag(tag)}
          type="button"
        >
          {tag}
        </button>
      ))}
    </div>
  );
}
