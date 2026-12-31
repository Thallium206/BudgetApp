import { useEffect, useState, useSyncExternalStore } from "react";
import {
  downloadBudget,
  flushBudget,
  getRecoveryDrafts,
  getSyncSnapshot,
  subscribeSync,
  matchesSavedBudget,
} from "../../modules/userData/budgetApi";

export function StorageStatus() {
  const { status, message } = useSyncExternalStore(
    subscribeSync,
    getSyncSnapshot,
  );
  const [recoveries, setRecoveries] = useState(getRecoveryDrafts);
  useEffect(() => {
    const refresh = () => setRecoveries(getRecoveryDrafts());
    refresh();
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, [status]);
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
      <details className="storage-tools">
        <summary>
          {recoveries.length
            ? `Copies de secours (${recoveries.length})`
            : "Sauvegarde"}
        </summary>
        <div className="storage-tools-content">
          {status === "saved" && (
            <button onClick={() => window.location.reload()}>
              Charger la dernière version du serveur
            </button>
          )}
          {recoveries.length > 0 ? (
            <>
              <p>
                Ces copies sont conservées dans ce navigateur. Elles peuvent
                contenir des changements non enregistrés. Les télécharger ne
                modifie pas ton budget.
              </p>
              <p>
                La comparaison porte sur la dernière version du serveur chargée
                ou enregistrée dans cette session.
              </p>
              <ul className="storage-recoveries">
                {recoveries.map((recovery, index) => {
                  const value = JSON.parse(recovery.json);
                  const date = new Date(value.exportedAt);
                  return (
                    <li key={recovery.key}>
                      <div>
                        <strong>Copie de secours {index + 1}</strong>
                        <span>
                          {Number.isNaN(date.getTime())
                            ? "Date inconnue"
                            : `Date du budget : ${date.toLocaleString("fr-BE")}`}{" "}
                          · {value.transactions.length} opérations
                        </span>
                        <span>
                          {matchesSavedBudget(value)
                            ? "Identique au budget enregistré"
                            : "Différente du budget enregistré — à vérifier"}
                        </span>
                      </div>
                      <button
                        onClick={() =>
                          downloadBudget(
                            value,
                            `budget-secours-${index + 1}.dodo`,
                          )
                        }
                      >
                        Télécharger la copie {index + 1}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : (
            <p>Aucune copie de secours en attente dans ce navigateur.</p>
          )}
        </div>
      </details>
    </aside>
  );
}
