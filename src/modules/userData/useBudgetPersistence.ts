import { useEffect } from "react";
import { createUserDataBundle, type UserDataBundleInput } from "./bundle";
import { queueBudgetSave } from "./budgetApi";

/** Persist only budget data, never transient selections or import-review drafts. */
export function useBudgetPersistence(data: UserDataBundleInput): void {
  useEffect(() => {
    queueBudgetSave(createUserDataBundle(data));
  }, [
    data.accountBalanceChecks,
    data.accountNumbers,
    data.categories,
    data.classificationMemory,
    data.initialAccountBalances,
    data.monitoringOptions,
    data.tags,
    data.tagReminderFrequencies,
    data.trackedAccounts,
    data.transactions,
  ]);
}
