import type { UserDataBundle } from "./bundle";

export type SyncStatus = "saved" | "saving" | "error" | "conflict";
let bundle: UserDataBundle;
let revision = 0;
let savedContent = "";
let pending: UserDataBundle | undefined;
let running = false;
let status: SyncStatus = "saved";
let message = "";
const listeners = new Set<() => void>();
const recoveryPrefix = "budget-app.server.unsaved.v1";
// Every page owns its draft: another tab must never delete or overwrite it.
const recoveryKey = `${recoveryPrefix}.${crypto.randomUUID()}`;
const content = (value: UserDataBundle) =>
  JSON.stringify({ ...value, exportedAt: "" }, (_key, item) =>
    item && typeof item === "object" && !Array.isArray(item)
      ? Object.fromEntries(
          Object.keys(item)
            .sort()
            .map((key) => [key, item[key]]),
        )
      : item,
  );
let snapshot: { status: SyncStatus; message: string } = { status, message };
function notify(next: SyncStatus, detail = "") {
  status = next;
  message = detail;
  snapshot = { status, message };
  listeners.forEach((listener) => listener());
}
export const subscribeSync = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
export const getSyncSnapshot = () => snapshot;
export const currentBudget = () => bundle;
export const matchesSavedBudget = (value: UserDataBundle) =>
  content(value) === savedContent;
export function getRecoveryDraft(): string | null {
  return (
    getRecoveryDrafts().find((draft) => draft.key === recoveryKey)?.json ??
    getRecoveryDrafts()[0]?.json ??
    null
  );
}
export function getRecoveryDrafts(): Array<{ key: string; json: string }> {
  try {
    return Object.keys(localStorage)
      .filter((key) => key.startsWith(recoveryPrefix))
      .flatMap((key) => {
        const json = localStorage.getItem(key);
        if (!json) return [];
        try {
          const parsed = JSON.parse(json);
          return parsed.version === 1 && Array.isArray(parsed.transactions)
            ? [{ key, json }]
            : [];
        } catch {
          return [];
        }
      });
  } catch {
    return [];
  }
}
export async function initializeBudget(empty: UserDataBundle): Promise<void> {
  const response = await fetch("/api/budget", { cache: "no-store" });
  if (!response.ok)
    throw new Error("Impossible de charger le budget depuis le serveur.");
  const data = await response.json();
  if (!Number.isSafeInteger(data.revision))
    throw new Error("Réponse serveur invalide.");
  bundle = data.bundle ?? empty;
  revision = data.revision;
  savedContent = content(bundle);
  pending = undefined;
  notify("saved");
}
export function queueBudgetSave(next: UserDataBundle): void {
  bundle = next;
  // Opening the page must never rewrite the database.
  if (!running && content(next) === savedContent) {
    pending = undefined;
    return;
  }
  pending = structuredClone(next);
  try {
    localStorage.setItem(recoveryKey, JSON.stringify(next));
  } catch {
    /* Export remains available in memory. */
  }
  if (status !== "conflict" && status !== "error") void flushBudget();
}
export async function flushBudget(): Promise<void> {
  if (running || !pending || status === "conflict") return;
  running = true;
  notify("saving");
  try {
    while (pending) {
      const saving = pending;
      pending = undefined;
      try {
        const response = await fetch("/api/budget", {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            "X-BudgetApp-Request": "1",
          },
          body: JSON.stringify({ revision, bundle: saving }),
        });
        if (response.status === 409) {
          pending ??= saving;
          notify(
            "conflict",
            "Une autre session a modifié ce budget. Vos changements sont conservés ici, mais ne sont pas enregistrés sur le serveur.",
          );
          return;
        }
        if (!response.ok)
          throw new Error(
            "Enregistrement impossible. Vos changements restent disponibles dans cette session.",
          );
        const result = await response.json();
        if (!Number.isSafeInteger(result.revision))
          throw new Error("Réponse serveur invalide.");
        revision = result.revision;
        savedContent = content(saving);
        if (pending && content(pending) === savedContent) pending = undefined;
      } catch (error) {
        pending ??= saving;
        throw error;
      }
    }
    try {
      localStorage.removeItem(recoveryKey);
    } catch {
      /* Optional recovery storage. */
    }
    notify("saved");
  } catch (error) {
    notify(
      "error",
      error instanceof Error ? error.message : "Serveur indisponible.",
    );
  } finally {
    running = false;
  }
}
export function downloadBudget(
  value = bundle,
  filename = "my_budget.dodo",
): void {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }),
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
if (typeof window !== "undefined")
  window.addEventListener("beforeunload", (event) => {
    if (pending || running) {
      event.preventDefault();
      event.returnValue = "";
    }
  });
