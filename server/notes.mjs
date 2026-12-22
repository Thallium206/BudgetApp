import { createHash } from "node:crypto";

export function validateNotes(notes) {
  if (!Array.isArray(notes) || notes.length > 2000)
    throw new Error("Le carnet doit contenir au maximum 2 000 notes.");
  const ids = new Set();
  for (const note of notes) {
    if (
      !note ||
      typeof note.id !== "string" ||
      !note.id ||
      note.id.length > 200 ||
      typeof note.text !== "string" ||
      note.text.length > 20000 ||
      typeof note.done !== "boolean" ||
      ids.has(note.id)
    )
      throw new Error("Note invalide ou identifiant en double.");
    ids.add(note.id);
  }
}

// Additive tables only: neither the budget nor its revision is ever written here.
export function openNotesStore(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS project_notes (
    id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL, payload TEXT NOT NULL
  );
  INSERT OR IGNORE INTO project_notes VALUES (1, 0, '[]');
  CREATE TABLE IF NOT EXISTS project_note_imports (fingerprint TEXT PRIMARY KEY);`);

  function read() {
    const row = db
      .prepare("SELECT revision, payload FROM project_notes WHERE id=1")
      .get();
    return { revision: row.revision, notes: JSON.parse(row.payload) };
  }
  function write(notes, revision) {
    db.prepare("UPDATE project_notes SET revision=?, payload=? WHERE id=1").run(
      revision,
      JSON.stringify(notes),
    );
    return { revision, notes };
  }
  function transaction(action) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = action();
      db.exec("COMMIT");
      return result;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
  return {
    read,
    save(notes, revision) {
      validateNotes(notes);
      if (!Number.isSafeInteger(revision) || revision < 0)
        throw new Error("Révision invalide.");
      return transaction(() => {
        const current = read();
        if (current.revision !== revision)
          throw Object.assign(
            new Error(
              "Les notes ont changé sur un autre appareil. Ton brouillon est conservé.",
            ),
            { status: 409 },
          );
        const previous = new Map(current.notes.map((note) => [note.id, note]));
        const now = new Date().toISOString();
        return write(
          notes.map(({ id, text, done }) => {
            const old = previous.get(id);
            return {
              id,
              text,
              done,
              createdAt: old?.createdAt || now,
              updatedAt:
                old && old.text === text && old.done === done
                  ? old.updatedAt
                  : now,
            };
          }),
          revision + 1,
        );
      });
    },
    importLegacy(notes) {
      validateNotes(notes);
      return transaction(() => {
        const current = read();
        const additions = [];
        for (const { id, text, done } of notes) {
          const fingerprint = createHash("sha256")
            .update(JSON.stringify([id, text, done]))
            .digest("hex");
          if (
            db
              .prepare("SELECT 1 FROM project_note_imports WHERE fingerprint=?")
              .get(fingerprint)
          )
            continue;
          const importedId = `legacy-${fingerprint}`;
          if (current.notes.some((note) => note.id === importedId))
            throw new Error("Identifiant de migration déjà utilisé.");
          const now = new Date().toISOString();
          additions.push({
            id: importedId,
            text,
            done,
            createdAt: now,
            updatedAt: now,
          });
          db.prepare("INSERT INTO project_note_imports VALUES (?)").run(
            fingerprint,
          );
        }
        if (!additions.length) return current;
        const merged = [...additions, ...current.notes];
        validateNotes(merged);
        return write(merged, current.revision + 1);
      });
    },
  };
}
