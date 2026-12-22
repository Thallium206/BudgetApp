import { useCallback, useEffect, useRef, useState } from "react";
import {
  loadNotes,
  notesDraftKey,
  requestNotes,
  validNotes,
  type NotesState,
  type ProjectNote,
} from "./notesApi";

export function useProjectNotes() {
  const [state, setState] = useState<NotesState>({ revision: 0, notes: [] });
  const [draft, setDraft] = useState("");
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(true);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const mounted = useRef(false);
  const generation = useRef(0);

  const refresh = useCallback(async (restoreDraft = false) => {
    const request = ++generation.current;
    setBusy(true);
    setError("");
    try {
      const server = await loadNotes();
      let recovered: { state: NotesState; draft: string } | null = null;
      if (restoreDraft) {
        const raw = localStorage.getItem(notesDraftKey);
        if (raw) {
          recovered = JSON.parse(raw);
          if (
            !recovered ||
            !Number.isSafeInteger(recovered.state?.revision) ||
            !validNotes(recovered.state?.notes) ||
            typeof recovered.draft !== "string"
          )
            throw new Error(
              "Brouillon local illisible. Il a été conservé dans ce navigateur.",
            );
        }
      }
      if (!mounted.current || request !== generation.current) return;
      if (!restoreDraft) localStorage.removeItem(notesDraftKey);
      setState(recovered?.state || server);
      setDraft(recovered?.draft || "");
      setDirty(!!recovered);
      setReady(true);
      if (recovered)
        setError(
          "Ton brouillon local a été restauré. Enregistre-le pour le partager.",
        );
    } catch (reason) {
      if (mounted.current && request === generation.current)
        setError(
          reason instanceof Error
            ? reason.message
            : "Chargement impossible. Réessaie.",
        );
    } finally {
      if (mounted.current && request === generation.current) setBusy(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void refresh(true);
    return () => {
      mounted.current = false;
      generation.current++;
    };
  }, [refresh]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function edit(notes: ProjectNote[], nextDraft = draft) {
    const next = { ...state, notes };
    setState(next);
    setDraft(nextDraft);
    setDirty(true);
    try {
      localStorage.setItem(
        notesDraftKey,
        JSON.stringify({ state: next, draft: nextDraft }),
      );
    } catch {
      setError(
        "Le brouillon ne peut pas être sauvegardé dans ce navigateur. Garde cette page ouverte et enregistre sur le serveur.",
      );
    }
  }

  async function save() {
    if (!ready || busy) return;
    setBusy(true);
    setError("");
    try {
      // Include a pending new note so the global Save button never drops its text.
      const notes = draft.trim()
        ? [
            { id: crypto.randomUUID(), text: draft.trim(), done: false },
            ...state.notes,
          ]
        : state.notes;
      const saved = await requestNotes("/api/notes", { ...state, notes });
      if (!mounted.current) return;
      setState(saved);
      setDraft("");
      setDirty(false);
      try {
        localStorage.removeItem(notesDraftKey);
      } catch {
        setError(
          "Notes enregistrées sur le serveur. L’ancien brouillon local n’a pas pu être effacé.",
        );
      }
    } catch (reason) {
      if (mounted.current)
        setError(
          reason instanceof Error
            ? reason.message
            : "Enregistrement impossible. Ton brouillon est conservé.",
        );
    } finally {
      if (mounted.current) setBusy(false);
    }
  }
  return { state, draft, dirty, busy, ready, error, edit, save, refresh };
}
