import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openBudgetDatabase } from "./database.mjs";
import { createBudgetServer } from "./http.mjs";

const note = { id: "old-note", text: "Mon idée", done: false };

test("notes migration preserves existing budget tables and revision exactly, including after restart", () => {
  const dir = mkdtempSync(join(tmpdir(), "notes-migration-"));
  const file = join(dir, "budget.sqlite");
  // Model an existing database before project_notes exists, with later server edits.
  const old = new DatabaseSync(file);
  old.exec(`CREATE TABLE budget (id INTEGER PRIMARY KEY, revision INTEGER, metadata TEXT);
    INSERT INTO budget VALUES (1, 73, '{"accounts":["Compte serveur"],"custom":"preserve"}');
    CREATE TABLE transactions (id TEXT PRIMARY KEY, position INTEGER, payload TEXT);
    INSERT INTO transactions VALUES ('recent', 0, '{"id":"recent","amountCents":55000}');`);
  old.close();
  let db = openBudgetDatabase(file);
  const before = db.read();
  let state = db.notes.importLegacy([note]);
  state = db.notes.save(
    state.notes.map((n) => ({ ...n, text: "Modifié", done: true })),
    state.revision,
  );
  assert.deepEqual(db.read(), before);
  db.close();
  db = openBudgetDatabase(file);
  assert.deepEqual(db.read(), before);
  assert.deepEqual(db.notes.read(), state);
  db.close();
  rmSync(dir, { recursive: true });
});

test("legacy migration is idempotent after lost response and deletion; differing legacy text is retained", () => {
  const db = openBudgetDatabase(":memory:");
  try {
    const first = db.notes.importLegacy([note]);
    assert.deepEqual(db.notes.importLegacy([note]), first);
    const both = db.notes.importLegacy([
      { ...note, text: "Autre copie locale" },
    ]);
    assert.equal(both.notes.length, 2);
    const empty = db.notes.save([], both.revision);
    assert.deepEqual(db.notes.importLegacy([note]), empty);
  } finally {
    db.close();
  }
});

test("stale writers cannot erase new notes, invalid requests leave state intact", () => {
  const db = openBudgetDatabase(":memory:");
  try {
    const state = db.notes.save([note], 0);
    assert.throws(
      () => db.notes.save([], 0),
      (error) => error.status === 409,
    );
    assert.throws(() => db.notes.save([note, note], state.revision));
    assert.throws(() => db.notes.importLegacy([{ ...note, done: "yes" }]));
    assert.deepEqual(db.notes.read(), state);
    assert.equal(db.read().revision, 0);
  } finally {
    db.close();
  }
});

test("notes API requires authentication and same-origin write protection and returns conflicts", async () => {
  const db = openBudgetDatabase(":memory:");
  const config = {
    port: 0,
    password: "test-secret-long-enough",
    username: "budget",
    publicOrigin: "",
    distDir: "missing",
  };
  const server = createBudgetServer(db, config);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  config.port = server.address().port;
  const url = `http://127.0.0.1:${config.port}`;
  const auth = {
    authorization:
      "Basic " + Buffer.from(`budget:${config.password}`).toString("base64"),
  };
  const headers = {
    ...auth,
    "Content-Type": "application/json",
    "X-BudgetApp-Request": "1",
    Origin: url,
  };
  try {
    assert.equal((await fetch(url + "/api/notes")).status, 401);
    assert.equal(
      (await fetch(url + "/api/notes/import", { method: "PUT" })).status,
      401,
    );
    for (const path of ["/api/notes", "/api/notes/import"]) {
      assert.equal(
        (await fetch(url + path, { method: "PUT", headers: auth, body: "{}" }))
          .status,
        403,
      );
      assert.equal(
        (
          await fetch(url + path, {
            method: "PUT",
            headers: { ...headers, Origin: "https://elsewhere.test" },
            body: "{}",
          })
        ).status,
        403,
      );
    }
    const result = await fetch(url + "/api/notes/import", {
      method: "PUT",
      headers,
      body: JSON.stringify({ notes: [note] }),
    });
    assert.equal(result.status, 200);
    const state = await result.json();
    assert.equal(state.notes[0].text, note.text);
    assert.equal(
      (
        await fetch(url + "/api/notes", {
          method: "PUT",
          headers,
          body: JSON.stringify({ revision: 0, notes: [] }),
        })
      ).status,
      409,
    );
    assert.equal(
      (
        await fetch(url + "/api/notes", {
          method: "PUT",
          headers,
          body: JSON.stringify({ revision: state.revision, notes: [] }),
        })
      ).status,
      200,
    );
    assert.deepEqual(
      await (await fetch(url + "/api/notes", { headers: auth })).json(),
      { revision: 2, notes: [] },
    );
  } finally {
    await new Promise((resolve) => server.close(resolve));
    db.close();
  }
});
