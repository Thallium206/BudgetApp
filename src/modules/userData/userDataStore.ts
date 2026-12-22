// Server adapter: App only mounts after the budget has loaded.
import { currentBudget, queueBudgetSave } from "./budgetApi";
import type { UserDataBundle } from "./bundle";
import type {
  AccountBalanceCheck,
  BudgetTransaction,
  CategoryDefinition,
} from "../../domain/budgetModel";
import type { ClassificationMemoryEntry } from "../../domain/transactionSimilarity";
export {
  createUserDataBundle,
  parseUserDataBundle,
  type UserDataBundle,
} from "./bundle";
export const loadBudgetTransactions = (_fallback: BudgetTransaction[] = []) =>
  structuredClone(currentBudget().transactions);
export const loadAccountBalanceChecks = (
  _fallback: AccountBalanceCheck[] = [],
) => structuredClone(currentBudget().accountBalanceChecks);
export const loadAccountNumbers = () =>
  structuredClone(currentBudget().accountNumbers);
export const loadInitialAccountBalances = (
  _fallback: Record<string, number> = {},
) => structuredClone(currentBudget().initialAccountBalances);
export const loadTrackedAccounts = (_fallback: string[] = []) => [
  ...currentBudget().trackedAccounts,
];
export const loadCategoryCatalog = (_fallback: CategoryDefinition[] = []) =>
  structuredClone(currentBudget().categories);
export const loadClassificationMemory = (
  _fallback: ClassificationMemoryEntry[] = [],
) => structuredClone(currentBudget().classificationMemory);
export const loadTagCatalog = (_fallback: string[] = []) => [
  ...currentBudget().tags,
];
export const loadMonitoringOptions = () =>
  structuredClone(currentBudget().monitoringOptions);
export const loadTagReminderFrequencies = () =>
  structuredClone(currentBudget().tagReminderFrequencies);
export const saveUserDataBundle = (bundle: UserDataBundle) =>
  queueBudgetSave(bundle);
export const restoreUserDataBundle = (bundle: UserDataBundle) =>
  queueBudgetSave(bundle);
export const resetCategoryCatalog = () => {};
export const resetClassificationMemory = () => {};
export const getUserDataFilePath = (): string | undefined => undefined;
export const getUserDataStorageError = () => "";
