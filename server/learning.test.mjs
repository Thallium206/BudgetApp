import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { trainModel, predict, features } from "./learning/model.mjs";
import { createLearningService } from "./learning/service.mjs";
import { createBudgetServer } from "./http.mjs";

function fixture() {
  const categories = [
    { id: "food", name: "Courses" },
    { id: "transport", name: "Transport" },
    { id: "pending", name: "À classer" },
  ];
  const transactions = Array.from({ length: 100 }, (_, i) => ({
    id: `t-${i}`,
    accountId: "Courant",
    amountCents: i % 2 ? -5000 : -2000,
    date: new Date(Date.UTC(2025, 0, i + 1)).toISOString().slice(0, 10),
    originalBankLabel:
      i % 2 ? "PAIEMENT STATION ESSENCE NOVA" : "PAIEMENT SUPERMARCHE LUNE",
    description: "Libellé modifié",
    beneficiary: i % 2 ? "Station Nova" : "Supermarché Lune",
    categoryId: i % 2 ? "transport" : "food",
    tags: [],
  }));
  return { categories, transactions };
}
const transaction = {
  accountId: "Courant",
  amountCents: -2500,
  description: "CB SUPERMARCHE LUNE 1234",
};
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function trained(service) {
  for (let i = 0; i < 200; i++) {
    if (!service.status().training && !service.status().stale) return;
    await wait(10);
  }
  throw new Error("Training timed out");
}

test("learns categories and beneficiaries, measures a chronological holdout without modifying the input", () => {
  const bundle = fixture(),
    before = structuredClone(bundle);
  const model = trainModel(bundle, 7);
  assert.deepEqual(bundle, before);
  assert.equal(model.revision, 7);
  const prediction = predict(model, transaction);
  assert.equal(prediction.categories[0].label, "food");
  assert.equal(prediction.beneficiaries[0].label, "Supermarché Lune");
  assert.equal(model.evaluation.testing, 20);
  assert.equal(model.evaluation.correct, 20);
  assert.equal(model.evaluation.baselineCorrect, 10);
  assert.ok(
    bundle.transactions.filter((row) => row.date < model.evaluation.cutoff)
      .length === model.evaluation.training,
  );
  assert.deepEqual(
    features(transaction),
    features({
      ...transaction,
      beneficiary: "Secret",
      categoryId: "Secret",
      tags: ["Secret"],
      date: "2050-01-01",
    }),
  );
});
test("abstains on empty or unknown text and excludes uncategorized and rare examples", () => {
  const bundle = fixture();
  bundle.transactions.push({
    ...bundle.transactions[0],
    id: "rare",
    categoryId: "pending",
  });
  const model = trainModel(bundle, 1);
  assert.equal(model.examples, 100);
  assert.deepEqual(
    predict(model, { ...transaction, description: "" }).categories,
    [],
  );
  assert.deepEqual(
    predict(model, { ...transaction, description: "zzzzxxxxxqqqq" }).categories,
    [],
  );
  const tiny = trainModel(
    { ...bundle, transactions: bundle.transactions.slice(0, 2) },
    2,
  );
  assert.equal(tiny.evaluation.available, false);
  assert.deepEqual(predict(tiny, transaction).categories, []);
});
test("holdout counts unseen categories as errors and keeps equal dates together", () => {
  const bundle = fixture();
  bundle.categories.push({ id: "new", name: "Nouvelle" });
  bundle.transactions.slice(80).forEach((row) => {
    row.categoryId = "new";
    row.date = "2026-01-01";
    row.originalBankLabel += row.id;
  });
  const model = trainModel(bundle, 1);
  assert.equal(model.evaluation.correct, 0);
  assert.equal(model.evaluation.training, 80);
});
test("persists independently, reloads, rejects stale predictions and learns corrections without writing the budget", async () => {
  const directory = mkdtempSync(join(tmpdir(), "budget-learning-"));
  let state = { revision: 1, bundle: fixture() };
  const database = {
    read: () => structuredClone(state),
    save: () => assert.fail("Model must not write budget"),
  };
  let service = createLearningService(
    database,
    join(directory, "budget.sqlite"),
    { debounceMs: 5 },
  );
  try {
    await trained(service);
    assert.equal(service.predict(transaction).categories[0].label, "food");
    await service.close();
    const saved = JSON.parse(
      readFileSync(join(directory, "learning/model.json"), "utf8"),
    );
    assert.equal(saved.revision, 1);
    service = createLearningService(
      database,
      join(directory, "budget.sqlite"),
      { debounceMs: 5 },
    );
    assert.equal(service.status().stale, false);
    state = structuredClone(state);
    state.revision++;
    state.bundle.transactions.forEach((row) => {
      if (row.categoryId === "food") row.categoryId = "transport";
    });
    assert.equal(service.predict(transaction).status.stale, true);
    assert.deepEqual(service.predict(transaction).categories, []);
    service.schedule();
    await trained(service);
    assert.equal(service.predict(transaction).categories[0].label, "transport");
    await service.close();
    writeFileSync(join(directory, "learning/model.json"), "corrupt");
    service = createLearningService(
      database,
      join(directory, "budget.sqlite"),
      { debounceMs: 5 },
    );
    await trained(service);
    assert.equal(service.status().error, false);
  } finally {
    await service.close();
    rmSync(directory, { recursive: true });
  }
});
test("learning endpoints require authentication, same-origin guards and valid bounded input", async () => {
  const config = {
    port: 0,
    username: "budget",
    password: "test-only-password",
    distDir: tmpdir(),
  };
  let predictions = 0;
  const database = { read: () => ({ revision: 1, bundle: null }) };
  const learning = {
    status: () => ({ mode: "evaluation" }),
    predict: () => {
      predictions++;
      return { categories: [] };
    },
  };
  const server = createBudgetServer(database, config, learning);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  config.port = server.address().port;
  const url = `http://127.0.0.1:${config.port}`;
  const authorization =
    "Basic " + Buffer.from("budget:test-only-password").toString("base64");
  try {
    assert.equal((await fetch(url + "/api/learning")).status, 401);
    assert.equal(
      (await fetch(url + "/api/learning", { headers: { authorization } }))
        .status,
      200,
    );
    const options = {
      method: "PUT",
      headers: {
        authorization,
        "Content-Type": "application/json",
        "X-BudgetApp-Request": "1",
      },
      body: JSON.stringify(transaction),
    };
    assert.equal(
      (
        await fetch(url + "/api/learning/predict", {
          ...options,
          headers: { ...options.headers, Origin: "https://untrusted.invalid" },
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await fetch(url + "/api/learning/predict", {
          ...options,
          body: JSON.stringify({
            ...transaction,
            description: "x".repeat(2001),
          }),
        })
      ).status,
      400,
    );
    assert.equal(
      (await fetch(url + "/api/learning/predict", options)).status,
      200,
    );
    assert.equal(predictions, 1);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
