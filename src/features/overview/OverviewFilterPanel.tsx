import { RotateCcw } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";
import type { CategoryDefinition } from "../../domain/budgetModel";
import type { ExpenseReport } from "../../domain/financeReports";
import { formatMonthLabel } from "../../domain/transactionFilters";
import {
  formatAmount,
  formatCount,
  formatNumber,
  getSignedAmountToneClass,
} from "../../shared/formatters";
import {
  FILTER_NONE_VALUE,
  NO_SUBCATEGORY_VALUE,
  NO_TAG_VALUE,
  areOverviewFiltersEqual,
  compareFilterOptionsAlphabetically,
  compareFilterOptionsByValueDescending,
  compareSubcategoryOptionsAlphabetically,
  createDefaultOverviewFilters,
  emptyOverviewFilterStats,
  getSelectedOptionValues,
  toggleOverviewSelection,
  type OverviewFilterOption,
  type OverviewFilterStats,
  type OverviewFilters,
  type OverviewOptionScope,
} from "./overviewFilters";

export function OverviewFilterPanel({
  availableOptions,
  categories,
  filters,
  headingTitle = "Périmètre commun",
  hasAdditionalFilters = false,
  onChangeFilters,
  onResetFilters,
  report,
}: {
  availableOptions: OverviewOptionScope;
  categories: CategoryDefinition[];
  filters: OverviewFilters;
  headingTitle?: string;
  hasAdditionalFilters?: boolean;
  onChangeFilters: Dispatch<SetStateAction<OverviewFilters>>;
  onResetFilters: () => void;
  report: ExpenseReport;
}) {
  const hasNonDefaultFilters = !areOverviewFiltersEqual(
    filters,
    createDefaultOverviewFilters(),
  );
  const categoryOptions = categories
    .filter((category) => availableOptions.categoryIds.has(category.id))
    .map((category) => ({
      label: category.name,
      stats: availableOptions.stats.categoryIds.get(category.id),
      value: category.id,
    }))
    .sort(compareFilterOptionsAlphabetically);
  const yearOptions = availableOptions.yearKeys
    .map((yearKey) => ({
      label: yearKey,
      stats: availableOptions.stats.yearKeys.get(yearKey),
      value: yearKey,
    }))
    .sort(compareFilterOptionsByValueDescending);
  const monthOptions = availableOptions.monthKeys
    .map((month) => ({
      label: formatMonthLabel(month),
      stats: availableOptions.stats.monthKeys.get(month),
      value: month,
    }))
    .sort(compareFilterOptionsByValueDescending);
  const accountOptions = availableOptions.accountIds
    .map((accountId) => ({
      label: accountId,
      stats: availableOptions.stats.accountIds.get(accountId),
      value: accountId,
    }))
    .sort(compareFilterOptionsAlphabetically);
  const subcategoryOptions = [...availableOptions.subcategories]
    .sort(compareSubcategoryOptionsAlphabetically)
    .map((option) => ({
      label:
        option.key === NO_SUBCATEGORY_VALUE
          ? "Sans sous-catégorie"
          : `${option.categoryName} · ${option.subcategoryName}`,
      stats: availableOptions.stats.subcategoryKeys.get(option.key),
      value: option.key,
    }));
  const tagOptions = availableOptions.tags
    .map((tag) => ({
      label: tag === NO_TAG_VALUE ? "Sans tag" : tag,
      stats: availableOptions.stats.tags.get(tag),
      value: tag,
    }))
    .sort(compareFilterOptionsAlphabetically);

  function toggleFilter(
    filterKey: keyof OverviewFilters,
    value: string,
    optionValues: string[],
  ) {
    onChangeFilters((currentFilters) => ({
      ...currentFilters,
      [filterKey]: toggleOverviewSelection(
        currentFilters[filterKey],
        value,
        availableOptions.allValues[filterKey],
      ),
    }));
  }

  function selectAllFilter(filterKey: keyof OverviewFilters) {
    onChangeFilters((currentFilters) => ({
      ...currentFilters,
      [filterKey]: [],
    }));
  }

  function deselectAllFilter(filterKey: keyof OverviewFilters) {
    onChangeFilters((currentFilters) => ({
      ...currentFilters,
      [filterKey]: [FILTER_NONE_VALUE],
    }));
  }

  return (
    <section className="overview-filter-panel">
      <div className="overview-filter-heading">
        <div>
          <p className="eyebrow">Filtres</p>
          <h2>{headingTitle}</h2>
        </div>
        <div className="overview-filter-summary">
          <OverviewFilterStatsSummary stats={availableOptions.stats.current} />
          <span>{formatCount(report.rows.length, "catégorie")}</span>
          <button
            className="compact-button"
            disabled={!hasNonDefaultFilters && !hasAdditionalFilters}
            onClick={onResetFilters}
            type="button"
          >
            <RotateCcw aria-hidden="true" size={16} />
            Tout réinitialiser
          </button>
        </div>
      </div>

      <div className="overview-filter-layout">
        <div className="overview-filter-row">
          <OverviewFilterGroup
            emptyText="Aucune année disponible."
            onDeselectAll={() => deselectAllFilter("yearKeys")}
            onSelectAll={() => selectAllFilter("yearKeys")}
            onToggle={(value, optionValues) =>
              toggleFilter("yearKeys", value, optionValues)
            }
            options={yearOptions}
            selectedValues={filters.yearKeys}
            title="Année"
          />
          <OverviewFilterGroup
            emptyText="Aucun mois disponible."
            onDeselectAll={() => deselectAllFilter("monthKeys")}
            onSelectAll={() => selectAllFilter("monthKeys")}
            onToggle={(value, optionValues) =>
              toggleFilter("monthKeys", value, optionValues)
            }
            options={monthOptions}
            selectedValues={filters.monthKeys}
            title="Mois"
          />
          <OverviewFilterGroup
            emptyText="Aucun compte disponible."
            onDeselectAll={() => deselectAllFilter("accountIds")}
            onSelectAll={() => selectAllFilter("accountIds")}
            onToggle={(value, optionValues) =>
              toggleFilter("accountIds", value, optionValues)
            }
            options={accountOptions}
            selectedValues={filters.accountIds}
            title="Comptes"
          />
        </div>
        <div className="overview-filter-row">
          <OverviewFilterGroup
            emptyText="Aucune catégorie disponible."
            onDeselectAll={() => deselectAllFilter("categoryIds")}
            onSelectAll={() => selectAllFilter("categoryIds")}
            onToggle={(value, optionValues) =>
              toggleFilter("categoryIds", value, optionValues)
            }
            options={categoryOptions}
            selectedValues={filters.categoryIds}
            title="Catégories"
          />
          <OverviewFilterGroup
            emptyText="Aucune sous-catégorie disponible."
            onDeselectAll={() => deselectAllFilter("subcategoryKeys")}
            onSelectAll={() => selectAllFilter("subcategoryKeys")}
            onToggle={(value, optionValues) =>
              toggleFilter("subcategoryKeys", value, optionValues)
            }
            options={subcategoryOptions}
            selectedValues={filters.subcategoryKeys}
            title="Sous-catégories"
          />
          <OverviewFilterGroup
            emptyText="Aucun tag disponible."
            onDeselectAll={() => deselectAllFilter("tags")}
            onSelectAll={() => selectAllFilter("tags")}
            onToggle={(value, optionValues) =>
              toggleFilter("tags", value, optionValues)
            }
            options={tagOptions}
            selectedValues={filters.tags}
            title="Tags"
          />
        </div>
      </div>
    </section>
  );
}

function OverviewFilterStatsSummary({ stats }: { stats: OverviewFilterStats }) {
  return (
    <span className="overview-filter-current-stats">
      <strong>{formatCount(stats.transactionCount, "transaction")}</strong>
      <small className={getSignedAmountToneClass(stats.netCents)}>
        {formatAmount(stats.netCents)} total
      </small>
    </span>
  );
}

function OverviewFilterOptionStats({ stats }: { stats?: OverviewFilterStats }) {
  const safeStats = stats ?? emptyOverviewFilterStats();

  return (
    <span
      className="filter-option-stats"
      title={`${formatCount(safeStats.transactionCount, "transaction")} · ${formatAmount(
        safeStats.netCents,
      )} total`}
    >
      <span>{formatNumber(safeStats.transactionCount)}</span>
      <span
        className={`filter-stat-total ${getSignedAmountToneClass(safeStats.netCents)}`}
      >
        {formatAmount(safeStats.netCents)}
      </span>
    </span>
  );
}

function OverviewFilterGroup({
  emptyText,
  onDeselectAll,
  onSelectAll,
  onToggle,
  options,
  selectedValues,
  title,
}: {
  emptyText: string;
  onDeselectAll: () => void;
  onSelectAll: () => void;
  onToggle: (value: string, optionValues: string[]) => void;
  options: OverviewFilterOption[];
  selectedValues: string[];
  title: string;
}) {
  const optionValues = options.map((option) => option.value);
  const selectedOptionValues = getSelectedOptionValues(
    selectedValues,
    optionValues,
  );
  const selectedOptionValueSet = new Set(selectedOptionValues);
  const hasEveryOptionSelected =
    optionValues.length > 0 &&
    selectedOptionValues.length === optionValues.length;
  const actionLabel = hasEveryOptionSelected
    ? "Tout désélectionner"
    : "Tout sélectionner";

  const selectedLabels = options
    .filter((option) => selectedOptionValueSet.has(option.value))
    .map((option) => option.label);
  const selectionLabel = hasEveryOptionSelected
    ? "Tout"
    : selectedLabels.length === 0
      ? "Aucun"
      : selectedLabels.length <= 2
        ? selectedLabels.join(", ")
        : `${selectedLabels.slice(0, 2).join(", ")} +${selectedLabels.length - 2}`;

  return (
    <details className="compact-filter-group">
      <summary>
        <span className="compact-filter-title">{title}</span>
        <span
          className="compact-filter-value"
          title={selectedLabels.join(", ")}
        >
          {selectionLabel}
        </span>
      </summary>
      <fieldset className="overview-filter-group">
        <legend className="visually-hidden">{title}</legend>
        <div className="filter-group-actions">
          <button
            className="filter-clear-button"
            disabled={optionValues.length === 0}
            onClick={hasEveryOptionSelected ? onDeselectAll : onSelectAll}
            type="button"
          >
            {actionLabel}
          </button>
        </div>
        <div className="filter-checkbox-list">
          {options.length > 0 ? (
            options.map((option) => {
              const checked = selectedOptionValueSet.has(option.value);
              return (
                <label
                  className={`filter-checkbox ${checked ? "is-selected" : ""}`}
                  key={option.value}
                >
                  <input
                    checked={checked}
                    onChange={() => onToggle(option.value, optionValues)}
                    type="checkbox"
                  />
                  <span className="filter-option-content">
                    <span className="filter-option-label">{option.label}</span>
                    <OverviewFilterOptionStats stats={option.stats} />
                  </span>
                </label>
              );
            })
          ) : (
            <p className="empty-filter-state">{emptyText}</p>
          )}
        </div>
      </fieldset>
    </details>
  );
}
