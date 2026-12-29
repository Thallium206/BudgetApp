import type {
  BudgetTransaction,
  CategoryDefinition,
} from "../../domain/budgetModel";
import {
  buildAmountSearchTerms,
  normalizeSearchText,
} from "../../domain/textNormalization";

export function matchesImportSearch(
  transaction: BudgetTransaction,
  query: string,
  categories: CategoryDefinition[],
): boolean {
  const [year, month, day] = transaction.date.split("-");
  const category = categories.find(
    (item) => item.id === transaction.categoryId,
  );
  const dates = [
    transaction.date,
    `${day}/${month}/${year}`,
    `${day}-${month}-${year}`,
    `${day}.${month}.${year}`,
    `${Number(day)}/${Number(month)}/${year}`,
    `${day}/${month}`,
    `${month}/${year}`,
  ];
  const haystack = normalizeSearchText(
    [
      ...dates,
      transaction.description,
      transaction.originalBankLabel,
      transaction.beneficiary,
      buildAmountSearchTerms(transaction.amountCents),
      transaction.accountId,
      category?.name,
      category?.subcategories.find(
        (item) => item.id === transaction.subcategoryId,
      )?.name,
      ...transaction.tags,
    ]
      .filter(Boolean)
      .join(" "),
  );
  return normalizeSearchText(query)
    .split(/\s+/)
    .every((term) => haystack.includes(term));
}
