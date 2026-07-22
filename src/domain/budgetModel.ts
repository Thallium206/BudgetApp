export interface SubcategoryDefinition {
  id: string;
  name: string;
  archived: boolean;
}

export type CategoryCustomFieldType = "number" | "text" | "date";

export interface CategoryCustomFieldDefinition {
  id: string;
  label: string;
  type: CategoryCustomFieldType;
  unit?: string;
  required?: boolean;
}

export type TransactionCustomFieldValues = Record<string, string>;

export interface CategoryDefinition {
  id: string;
  name: string;
  color: string;
  archived: boolean;
  balanceAlertEnabled?: boolean;
  customFields?: CategoryCustomFieldDefinition[];
  subcategories: SubcategoryDefinition[];
}

export interface BudgetTransaction {
  id: string;
  accountId: string;
  amountCents: number;
  date: string;
  description: string;
  categoryId: string;
  subcategoryId?: string;
  beneficiary?: string;
  tags: string[];
  customFields?: TransactionCustomFieldValues;
  source?: string;
  sourceSheet?: string;
  sourcePeriodKey?: string;
  sourcePeriodLabel?: string;
  sourcePeriodIndex?: number;
  sourceRowNumber?: number;
  sourceRowCount?: number;
}

export interface AccountBalanceCheck {
  id: string;
  accountId: string;
  balanceCents: number;
  closingBalanceCents?: number;
  closingBalanceSourceRowNumber?: number;
  date: string;
  source: string;
  sourceSheet: string;
  sourcePeriodKey: string;
  sourcePeriodLabel: string;
  sourcePeriodIndex: number;
  sourceRowNumber: number;
}

export function createCategoryId(name: string): string {
  const normalized = name
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return normalized || "categorie";
}

export function cloneCategories(categories: CategoryDefinition[]): CategoryDefinition[] {
  return categories.map((category) => ({
    ...category,
    customFields: category.customFields?.map((field) => ({ ...field })),
    subcategories: category.subcategories.map((subcategory) => ({ ...subcategory })),
  }));
}
