import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { defaultMonitoringOptions } from "./domain/budgetModel";
import { initializeBudget } from "./modules/userData/budgetApi";
import { StorageStatus } from "./features/storage/StorageStatus";
import "./styles.css";
const root = createRoot(document.getElementById("root") as HTMLElement);
root.render(<main className="startup-screen">Chargement du budget…</main>);
initializeBudget({
  version: 1,
  exportedAt: new Date().toISOString(),
  transactions: [],
  categories: [],
  trackedAccounts: [],
  tags: [],
  classificationMemory: [],
  accountBalanceChecks: [],
  accountNumbers: {},
  initialAccountBalances: {},
  tagReminderFrequencies: {},
  monitoringOptions: defaultMonitoringOptions,
})
  .then(() =>
    root.render(
      <StrictMode>
        <StorageStatus />
        <App />
      </StrictMode>,
    ),
  )
  .catch((error) =>
    root.render(
      <main className="startup-screen">
        <h1>BudgetApp</h1>
        <p>{error.message}</p>
        <button onClick={() => location.reload()}>Réessayer</button>
      </main>,
    ),
  );
