import type {
  BudgetTransaction,
  CategoryDefinition,
} from "../../domain/budgetModel";

export const demoCategories: CategoryDefinition[] = [
  makeCategory("housing", "Housing", "#3158a6", "Rent"),
  makeCategory("groceries", "Groceries", "#3f7d3a", "Food"),
  makeCategory("transport", "Transport", "#a66b28", "Public transport"),
  makeCategory("income", "Income", "#208060", "Salary"),
  makeCategory("transfert", "Transfer", "#68737d", "Internal"),
];

export const demoTransactions: BudgetTransaction[] = [
  makeTransaction(
    "demo-salary",
    "2026-07-01",
    250000,
    "Monthly salary",
    "income",
    "salary",
  ),
  makeTransaction(
    "demo-rent",
    "2026-07-02",
    -85000,
    "Monthly rent",
    "housing",
    "rent",
  ),
  makeTransaction(
    "demo-groceries",
    "2026-07-05",
    -6425,
    "Weekly groceries",
    "groceries",
    "food",
  ),
  makeTransaction(
    "demo-transport",
    "2026-07-08",
    -2900,
    "Transit pass",
    "transport",
    "public-transport",
  ),
];

function makeCategory(
  id: string,
  name: string,
  color: string,
  subcategoryName: string,
): CategoryDefinition {
  return {
    archived: false,
    balanceAlertEnabled: false,
    color,
    customFields: [],
    id,
    name,
    subcategories: [
      {
        archived: false,
        id: subcategoryName.toLowerCase().replace(/\s+/g, "-"),
        name: subcategoryName,
      },
    ],
  };
}

function makeTransaction(
  id: string,
  date: string,
  amountCents: number,
  description: string,
  categoryId: string,
  subcategoryId: string,
): BudgetTransaction {
  return {
    accountId: "Demo account",
    amountCents,
    categoryId,
    date,
    description,
    id,
    source: "Demo data",
    subcategoryId,
    tags: [],
  };
}
