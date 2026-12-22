import { get } from "node:http";
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openBudgetDatabase, RevisionConflict } from "./database.mjs";
import { createBudgetServer } from "./http.mjs";
import { readConfig } from "./config.mjs";

const fixture = () => ({
  version: 1,
  exportedAt: "2026-01-01T00:00:00Z",
  transactions: [
    {
      id: "t1",
      accountId: "Compte",
      date: "2026-01-01",
      description: "Épargne",
      categoryId: "c1",
      amountCents: -1234,
      tags: ["Maison"],
      customFields: { liters: 42 },
      additionalFutureField: "preserved",
    },
  ],
  categories: [
    {
      id: "c1",
      name: "Courses",
      color: "#123456",
      archived: false,
      subcategories: [{ id: "s1", name: "Test", archived: false }],
    },
  ],
  classificationMemory: [],
  accountBalanceChecks: [],
  trackedAccounts: ["Compte"],
  tags: ["Maison"],
  accountNumbers: {},
  initialAccountBalances: { Compte: 10000 },
  monitoringOptions: {
    averageMonthCount: 6,
    largeMovementThresholdCents: 10000,
    overrunMinimumCents: 2000,
    overrunPercent: 10,
    ignoredIrregularCategoryIds: [],
    ignoredIrregularTags: [],
  },
  tagReminderFrequencies: {},
});

test("lossless save, restart, conflict rejection, invalid import and revision recovery", () => {
  const dir = mkdtempSync(join(tmpdir(), "budget-db-"));
  let db = openBudgetDatabase(join(dir, "budget.sqlite"));
  try {
    const first = fixture();
    assert.deepEqual(db.read(), { revision: 0, bundle: null });
    assert.equal(db.save(first, 0), 1);
    db.close();
    db = openBudgetDatabase(join(dir, "budget.sqlite"));
    assert.deepEqual(db.read().bundle, first);
    const next = structuredClone(first);
    next.transactions[0].amountCents = 600;
    assert.equal(db.save(next, 1), 2);
    assert.throws(() => db.save(first, 1), RevisionConflict);
    assert.deepEqual(db.read().bundle, next);
    assert.deepEqual(db.snapshot(1), first);
    const bad = structuredClone(next);
    bad.transactions.push(bad.transactions[0]);
    assert.throws(() => db.save(bad, 2));
    assert.equal(db.read().revision, 2);
    const malformed = structuredClone(next);
    malformed.transactions[0].amountCents = 1.2;
    assert.throws(() => db.save(malformed, 2));
    assert.equal(db.revisions().length, 2);
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("HTTP authentication, protected exports, origin checks, conflict responses and static isolation", async () => {
  const dir = mkdtempSync(join(tmpdir(), "budget-http-"));
  writeFileSync(join(dir, "index.html"), "<h1>BudgetApp</h1>");
  const db = openBudgetDatabase(":memory:");
  const config = {
    host: "127.0.0.1",
    port: 0,
    password: "a-test-password-long-enough",
    username: "budget",
    publicOrigin: "",
    distDir: dir,
  };
  const server = createBudgetServer(db, config);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  config.port = server.address().port;
  const url = `http://127.0.0.1:${config.port}`;
  const auth = {
    Authorization:
      "Basic " + Buffer.from(`budget:${config.password}`).toString("base64"),
  };
  const headers = {
    ...auth,
    "Content-Type": "application/json",
    "X-BudgetApp-Request": "1",
    Origin: url,
  };
  try {
    assert.equal((await fetch(url + "/api/budget")).status, 401);
    assert.equal((await fetch(url + "/api/export")).status, 401);
    assert.equal((await fetch(url + "/", { headers: auth })).status, 200);
    const payload = JSON.stringify({ revision: 0, bundle: fixture() });
    assert.equal(
      (
        await fetch(url + "/api/budget", {
          method: "PUT",
          headers: { ...headers, Origin: "https://other.example" },
          body: payload,
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await fetch(url + "/api/budget", {
          method: "PUT",
          headers,
          body: payload,
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await fetch(url + "/api/budget", {
          method: "PUT",
          headers,
          body: payload,
        })
      ).status,
      409,
    );
    assert.deepEqual(
      await (await fetch(url + "/api/export", { headers: auth })).json(),
      fixture(),
    );
    for (const path of [
      "/data/budget.sqlite",
      "/backups/private.dodo",
      "/BudgetApp.html",
      "/.env",
    ])
      assert.equal((await fetch(url + path, { headers: auth })).status, 404);
    assert.equal(
      (
        await fetch(url + "/api/budget", {
          method: "PUT",
          headers,
          body: "{broken",
        })
      ).status,
      400,
    );
    const hostileStatus = await new Promise((resolve, reject) =>
      get(
        url + "/api/budget",
        { headers: { ...auth, Host: "attacker.example" } },
        (response) => {
          response.resume();
          resolve(response.statusCode);
        },
      ).on("error", reject),
    );
    assert.equal(hostileStatus, 403);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("public deployment requires password and HTTPS origin", () => {
  assert.throws(() => readConfig({ HOST: "0.0.0.0" }));
  assert.throws(() =>
    readConfig({
      NODE_ENV: "production",
      BUDGETAPP_PASSWORD: "a-long-enough-password",
    }),
  );
  assert.equal(readConfig({}).host, "127.0.0.1");
});
