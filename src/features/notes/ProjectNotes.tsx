import { useRef, useState } from "react";
import { NotebookPen, Plus, Trash2, X } from "lucide-react";
import "./projectNotes.css";

interface Note {
  id: string;
  text: string;
  done: boolean;
}

const storageKey = "budgetapp.project-notes.v1";

function readNotes(): { notes: Note[]; error: string } {
  try {
    const raw = localStorage.getItem(storageKey);
    const value: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(value) || !value.every((note) =>
      note && typeof note.id === "string" && typeof note.text === "string" && typeof note.done === "boolean",
    )) throw new Error("Invalid notes");
    return { notes: value, error: "" };
  } catch {
    return { notes: [], error: "Impossible de charger les notes. Recharge la page avant de réessayer." };
  }
}

export function ProjectNotes() {
  const [initial] = useState(readNotes);
  const [notes, setNotes] = useState(initial.notes);
  const [error, setError] = useState(initial.error);
  const [draft, setDraft] = useState("");
  const [showDone, setShowDone] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const remaining = notes.filter((note) => !note.done).length;

  function save(next: Note[]) {
    if (initial.error) return false;
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setNotes(next);
      setError("");
      return true;
    } catch {
      setError("Sauvegarde impossible : le stockage du navigateur est indisponible ou plein. Réessaie après avoir libéré de l’espace.");
      return false;
    }
  }

  return (
    <>
      <button className="project-notes-trigger" type="button" title="Idées et tâches du projet" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
        <NotebookPen size={17} aria-hidden="true" />
        Notes{remaining > 0 && <span className="project-notes-count">{remaining}</span>}
      </button>
      <dialog ref={dialog} className="project-notes-dialog" aria-labelledby="project-notes-title" onClick={(event) => {
        if (event.target === dialog.current) {
          const bounds = dialog.current.getBoundingClientRect();
          if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.current.close();
        }
      }}>
        <div className="project-notes-heading">
          <div>
            <h2 id="project-notes-title">Carnet du projet</h2>
            <p>Améliorations, fonctionnalités et choses à faire.</p>
          </div>
          <button type="button" className="project-notes-icon" aria-label="Fermer les notes" onClick={() => dialog.current?.close()}><X size={20} /></button>
        </div>
        <form className="project-notes-form" onSubmit={(event) => {
          event.preventDefault();
          if (draft.trim() && save([{ id: crypto.randomUUID(), text: draft.trim(), done: false }, ...notes])) setDraft("");
        }}>
          <label htmlFor="project-note-draft">Une idée à garder ?</label>
          <textarea id="project-note-draft" autoFocus rows={3} placeholder="Par exemple : ajouter une vue annuelle…" value={draft} onChange={(event) => setDraft(event.target.value)} />
          <button className="primary-button" disabled={!draft.trim() || !!initial.error} type="submit"><Plus size={16} aria-hidden="true" /> Ajouter</button>
        </form>
        {error && <p role="alert" className="project-notes-error">{error}</p>}
        <div className="project-notes-toolbar">
          <span>{remaining} à faire</span>
          <label><input type="checkbox" checked={showDone} onChange={(event) => setShowDone(event.target.checked)} /> Voir les terminées</label>
        </div>
        <ul className="project-notes-list">
          {notes.filter((note) => showDone || !note.done).map((note) => (
            <li key={note.id} className={note.done ? "is-done" : ""}>
              <input type="checkbox" checked={note.done} aria-label={`Marquer « ${note.text} » comme ${note.done ? "à faire" : "terminée"}`} onChange={() => save(notes.map((item) => item.id === note.id ? { ...item, done: !item.done } : item))} />
              <textarea aria-label="Texte de la note" rows={3} value={note.text} onChange={(event) => save(notes.map((item) => item.id === note.id ? { ...item, text: event.target.value } : item))} />
              <button type="button" className="project-notes-icon" aria-label={`Supprimer « ${note.text} »`} onClick={() => save(notes.filter((item) => item.id !== note.id))}><Trash2 size={16} /></button>
            </li>
          ))}
        </ul>
        {!notes.some((note) => showDone || !note.done) && <p className="project-notes-empty">{notes.length ? "Tout est coché ! Place aux prochaines idées." : "Ton carnet est vide. Note ta première idée ci-dessus."}</p>}
        <p className="project-notes-footnote">Enregistrement automatique dans ce navigateur uniquement. Ces notes ne sont pas incluses dans les exports du budget.</p>
      </dialog>
    </>
  );
}
