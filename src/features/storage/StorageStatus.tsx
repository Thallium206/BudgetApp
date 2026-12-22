import { useState, useSyncExternalStore } from "react";
import {
  downloadBudget,
  flushBudget,
  getRecoveryDrafts,
  getSyncSnapshot,
  subscribeSync,
} from "../../modules/userData/budgetApi";

export function StorageStatus() {
  const { status, message } = useSyncExternalStore(
    subscribeSync,
    getSyncSnapshot,
  );
  const [recoveries] = useState(getRecoveryDrafts);
  return (
    <aside
      className={`storage-status storage-status--${status}`}
      aria-live="polite"
    >
      <span>
        {status === "saved"
          ? "Budget enregistré"
          : status === "saving"
            ? "Enregistrement en cours…"
            : message}
      </span>
      {status === "error" && (
        <button onClick={() => void flushBudget()}>Réessayer</button>
      )}
      {(status === "error" || status === "conflict") && (
        <button onClick={() => downloadBudget()}>
          Exporter mes changements
        </button>
      )}
      {status === "conflict" && (
        <button
          onClick={() => {
            downloadBudget();
            window.location.reload();
          }}
        >
          Exporter puis charger la version du serveur
        </button>
      )}
      {status === "saved" && (
        <button onClick={() => window.location.reload()}>
          Actualiser le budget
        </button>
      )}
      {recoveries.map((recovery, index) => (
        <span key={recovery.key}>
          Un brouillon local a été conservé.{" "}
          <button
            onClick={() =>
              downloadBudget(
                JSON.parse(recovery.json),
                `budget-brouillon-${index + 1}.dodo`,
              )
            }
          >
            Exporter le brouillon {index + 1}
          </button>
        </span>
      ))}
    </aside>
  );
}
