import { useRef, useState } from "react";
import { NotebookPen, Plus, Trash2, X } from "lucide-react";
import "./projectNotes.css";
import { useProjectNotes } from "./useProjectNotes";

export function ProjectNotes() {
  const {
    state: { notes },
    draft,
    dirty,
    busy,
    ready,
    error,
    edit,
    save,
    refresh,
  } = useProjectNotes();
  const [confirmReload, setConfirmReload] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const remaining = notes.filter((note) => !note.done).length;

  return (
    <>
      <button
        className="project-notes-trigger"
        type="button"
        title="Idées et tâches du projet"
        aria-haspopup="dialog"
        onClick={() => {
          dialog.current?.showModal();
          if (ready && !dirty && !busy) void refresh(true);
        }}
      >
        <NotebookPen size={17} aria-hidden="true" />
        Notes
        {remaining > 0 && (
          <span className="project-notes-count">{remaining}</span>
        )}
      </button>
      <dialog
        ref={dialog}
        className="project-notes-dialog"
        aria-labelledby="project-notes-title"
        onClick={(event) => {
          if (event.target === dialog.current) {
            const bounds = dialog.current.getBoundingClientRect();
            if (
              event.clientX < bounds.left ||
              event.clientX > bounds.right ||
              event.clientY < bounds.top ||
              event.clientY > bounds.bottom
            )
              dialog.current.close();
          }
        }}
      >
        <div className="project-notes-heading">
          <div>
            <h2 id="project-notes-title">Carnet du projet</h2>
            <p>Un carnet partagé entre tes appareils.</p>
          </div>
          <button
            type="button"
            className="project-notes-icon"
            aria-label="Fermer les notes"
            onClick={() => dialog.current?.close()}
          >
            <X size={20} />
          </button>
        </div>
        <form
          className="project-notes-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (draft.trim())
              edit(
                [
                  { id: crypto.randomUUID(), text: draft.trim(), done: false },
                  ...notes,
                ],
                "",
              );
          }}
        >
          <label htmlFor="project-note-draft">Une idée à garder ?</label>
          <textarea
            id="project-note-draft"
            disabled={busy || !ready}
            maxLength={20000}
            autoFocus
            rows={3}
            placeholder="Par exemple : ajouter une vue annuelle…"
            value={draft}
            onChange={(event) => edit(notes, event.target.value)}
          />
          <button
            className="primary-button"
            disabled={!draft.trim() || busy || !ready}
            type="submit"
          >
            <Plus size={16} aria-hidden="true" /> Ajouter au brouillon
          </button>
        </form>
        {error && (
          <p role="alert" className="project-notes-error">
            {error}
          </p>
        )}
        <div className="project-notes-actions">
          <span role="status">
            {busy
              ? "Synchronisation…"
              : !ready
                ? "Carnet indisponible"
                : dirty
                  ? "Modifications à enregistrer"
                  : "Notes enregistrées sur le serveur"}
          </span>
          <button
            type="button"
            className="primary-button"
            disabled={busy || !ready || !dirty}
            onClick={() => void save()}
          >
            Enregistrer les notes
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              dirty ? setConfirmReload(true) : void refresh(!ready)
            }
          >
            Actualiser les notes
          </button>
        </div>
        {confirmReload && (
          <div
            className="project-notes-reload"
            role="group"
            aria-label="Abandon du brouillon"
          >
            <p>
              Recharger remplacera ton brouillon par les notes du serveur. Copie
              les textes que tu souhaites garder avant de continuer.
            </p>
            <button type="button" onClick={() => setConfirmReload(false)}>
              Garder mon brouillon
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmReload(false);
                void refresh();
              }}
            >
              Abandonner le brouillon et recharger
            </button>
          </div>
        )}
        <div className="project-notes-toolbar">
          <span>{remaining} à faire</span>
          <label>
            <input
              type="checkbox"
              checked={showDone}
              onChange={(event) => setShowDone(event.target.checked)}
            />{" "}
            Voir les terminées
          </label>
        </div>
        <ul className="project-notes-list">
          {notes
            .filter((note) => showDone || !note.done)
            .map((note) => (
              <li key={note.id} className={note.done ? "is-done" : ""}>
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={note.done}
                  aria-label={`Marquer « ${note.text} » comme ${note.done ? "à faire" : "terminée"}`}
                  onChange={() =>
                    edit(
                      notes.map((item) =>
                        item.id === note.id
                          ? { ...item, done: !item.done }
                          : item,
                      ),
                    )
                  }
                />
                <textarea
                  disabled={busy}
                  maxLength={20000}
                  aria-label="Texte de la note"
                  rows={Math.min(
                    12,
                    Math.max(4, Math.ceil(note.text.length / 45)),
                  )}
                  value={note.text}
                  onChange={(event) =>
                    edit(
                      notes.map((item) =>
                        item.id === note.id
                          ? { ...item, text: event.target.value }
                          : item,
                      ),
                    )
                  }
                />
                <button
                  disabled={busy}
                  type="button"
                  className="project-notes-icon"
                  aria-label={`Supprimer « ${note.text} »`}
                  onClick={() =>
                    edit(notes.filter((item) => item.id !== note.id))
                  }
                >
                  <Trash2 size={16} />
                </button>
              </li>
            ))}
        </ul>
        {ready && !notes.some((note) => showDone || !note.done) && (
          <p className="project-notes-empty">
            {notes.length
              ? "Tout est coché ! Place aux prochaines idées."
              : "Ton carnet est vide. Note ta première idée ci-dessus."}
          </p>
        )}
        <p className="project-notes-footnote">
          Enregistre tes modifications pour les retrouver sur tes autres
          appareils. Fermer ce carnet conserve ton brouillon. Les anciennes
          notes locales sont transférées automatiquement et leur copie locale
          est conservée. Le carnet est sauvegardé avec la base du serveur,
          séparément des exports du budget.
        </p>
      </dialog>
    </>
  );
}
