export interface ProjectNote {
  id: string;
  text: string;
  done: boolean;
  createdAt?: string;
  updatedAt?: string;
}
export interface NotesState {
  revision: number;
  notes: ProjectNote[];
}
export const legacyNotesKey = "budgetapp.project-notes.v1";
export const notesDraftKey = "budgetapp.project-notes.draft.v2";

export function validNotes(value: unknown): value is ProjectNote[] {
  return (
    Array.isArray(value) &&
    value.every(
      (note) =>
        note &&
        typeof note.id === "string" &&
        typeof note.text === "string" &&
        typeof note.done === "boolean",
    )
  );
}

export async function requestNotes(
  path = "/api/notes",
  input?: unknown,
): Promise<NotesState> {
  const response = await fetch(path, {
    method: input === undefined ? "GET" : "PUT",
    credentials: "same-origin",
    cache: "no-store",
    headers:
      input === undefined
        ? {}
        : { "Content-Type": "application/json", "X-BudgetApp-Request": "1" },
    body: input === undefined ? undefined : JSON.stringify(input),
  });
  const result = await response.json();
  if (!response.ok)
    throw new Error(
      result.error || "Impossible de joindre le serveur des notes.",
    );
  if (!Number.isSafeInteger(result.revision) || !validNotes(result.notes))
    throw new Error("Réponse du carnet invalide.");
  return result;
}

export async function loadNotes(): Promise<NotesState> {
  let state = await requestNotes();
  const raw = localStorage.getItem(legacyNotesKey);
  if (raw) {
    const notes: unknown = JSON.parse(raw);
    if (!validNotes(notes))
      throw new Error(
        "Anciennes notes illisibles : leur copie locale a été conservée.",
      );
    if (notes.length)
      state = await requestNotes("/api/notes/import", { notes });
    // Keep the original local copy. Server migration receipts prevent duplication,
    // even after a later deletion or a lost HTTP response.
  }
  return state;
}
