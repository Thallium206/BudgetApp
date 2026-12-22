import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { validateBundle } from "./validation.mjs";
import { openNotesStore } from "./notes.mjs";

const collections = {
  transactions: "transactions",
  categories: "categories",
  classificationMemory: "classification_memory",
  accountBalanceChecks: "account_balance_checks",
};

export class RevisionConflict extends Error {}

export function openBudgetDatabase(filename) {
  if (filename !== ":memory:")
    mkdirSync(dirname(filename), { recursive: true });
  const db = new DatabaseSync(filename);
  db.exec(
    "PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000;",
  );
  db.exec(`CREATE TABLE IF NOT EXISTS schema_version (version INTEGER PRIMARY KEY);
    INSERT OR IGNORE INTO schema_version VALUES (1);
    CREATE TABLE IF NOT EXISTS budget (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL, metadata TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS revisions (revision INTEGER PRIMARY KEY, created_at TEXT NOT NULL, payload TEXT NOT NULL);`);
  if (
    db.prepare("SELECT MAX(version) AS version FROM schema_version").get()
      .version !== 1
  )
    throw new Error("Version de base de données non prise en charge.");
  for (const table of Object.values(collections))
    db.exec(
      `CREATE TABLE IF NOT EXISTS ${table} (id TEXT PRIMARY KEY, position INTEGER NOT NULL, payload TEXT NOT NULL);`,
    );

  function read() {
    db.exec("BEGIN");
    try {
      const state = db
        .prepare("SELECT revision, metadata FROM budget WHERE id=1")
        .get();
      if (!state) {
        db.exec("COMMIT");
        return { revision: 0, bundle: null };
      }
      const bundle = JSON.parse(state.metadata);
      for (const [field, table] of Object.entries(collections))
        bundle[field] = db
          .prepare(`SELECT payload FROM ${table} ORDER BY position`)
          .all()
          .map((row) => JSON.parse(row.payload));
      db.exec("COMMIT");
      return { revision: state.revision, bundle };
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }

  function save(bundle, expectedRevision) {
    validateBundle(bundle);
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0)
      throw new Error("Révision invalide.");
    db.exec("BEGIN IMMEDIATE");
    try {
      const revision =
        db.prepare("SELECT revision FROM budget WHERE id=1").get()?.revision ??
        0;
      if (revision !== expectedRevision)
        throw new RevisionConflict(
          "Ce budget a été modifié dans une autre session.",
        );
      const metadata = { ...bundle };
      for (const [field, table] of Object.entries(collections)) {
        delete metadata[field];
        db.exec(`DELETE FROM ${table}`);
        const insert = db.prepare(
          `INSERT INTO ${table} (id, position, payload) VALUES (?, ?, ?)`,
        );
        bundle[field].forEach((item, index) =>
          insert.run(item.id, index, JSON.stringify(item)),
        );
      }
      const next = revision + 1;
      db.prepare(
        "INSERT INTO budget VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET revision=excluded.revision, metadata=excluded.metadata",
      ).run(next, JSON.stringify(metadata));
      db.prepare("INSERT INTO revisions VALUES (?, ?, ?)").run(
        next,
        new Date().toISOString(),
        JSON.stringify(bundle),
      );
      // Keep the 50 last complete snapshots for local recovery; external exports remain independent.
      db.prepare("DELETE FROM revisions WHERE revision <= ?").run(next - 50);
      db.exec("COMMIT");
      return next;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
  return {
    notes: openNotesStore(db),
    read,
    save,
    close: () => db.close(),
    revisions: () =>
      db
        .prepare(
          "SELECT revision, created_at FROM revisions ORDER BY revision DESC",
        )
        .all(),
    snapshot: (revision) => {
      const row = db
        .prepare("SELECT payload FROM revisions WHERE revision=?")
        .get(revision);
      return row ? JSON.parse(row.payload) : null;
    },
  };
}
