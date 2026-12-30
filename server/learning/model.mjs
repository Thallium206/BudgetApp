// Multinomial naive Bayes over word and character features. No external service.
export const MODEL_VERSION = 1;
const normalize = (value) =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
const labelOf = (t) =>
  (typeof t.originalBankLabel === "string" && t.originalBankLabel.trim()) ||
  (typeof t.description === "string" ? t.description : "");
export function features(transaction) {
  const text = normalize(labelOf(transaction))
    .replace(/\d+/g, " ")
    .replace(/[^a-z]+/g, " ")
    .trim()
    .slice(0, 1000);
  const words = text.split(/\s+/).filter((word) => word.length > 2);
  const values = new Set(words.map((word) => `w:${word}`));
  for (const word of words)
    for (let i = 0; i < word.length - 2; i++)
      values.add(`c:${word.slice(i, i + 3)}`);
  // Date, category, tags and edited beneficiary are deliberately not features.
  values.add(`account:${normalize(transaction.accountId)}`);
  values.add(`sign:${Math.sign(transaction.amountCents)}`);
  values.add(
    `amount:${Math.floor(Math.log2(1 + Math.abs(transaction.amountCents) / 100))}`,
  );
  return [...values].slice(0, 180);
}
function trainTarget(rows, target) {
  const counts = new Map();
  for (const row of rows) {
    const label = target(row);
    if (label) counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const classes = new Map();
  const vocabulary = new Set();
  for (const row of rows) {
    const label = target(row);
    if (!label || counts.get(label) < 3) continue;
    if (!classes.has(label))
      classes.set(label, { label, documents: 0, total: 0, tokens: {} });
    const item = classes.get(label);
    item.documents++;
    for (const token of features(row)) {
      vocabulary.add(token);
      item.tokens[token] = (item.tokens[token] ?? 0) + 1;
      item.total++;
    }
  }
  return {
    classes: [...classes.values()],
    vocabulary: [...vocabulary],
    documents: [...classes.values()].reduce(
      (sum, item) => sum + item.documents,
      0,
    ),
  };
}
export function rank(target, transaction) {
  if (!target?.classes.length) return [];
  const vocabulary = new Set(target.vocabulary);
  const input = features(transaction);
  const tokens = input.filter((token) => vocabulary.has(token));
  const knownText = tokens.filter(
    (token) => token.startsWith("w:") || token.startsWith("c:"),
  );
  const allText = input.filter(
    (token) => token.startsWith("w:") || token.startsWith("c:"),
  );
  if (
    knownText.length < 2 ||
    !allText.length ||
    knownText.length / allText.length < 0.25
  )
    return [];
  const scores = target.classes
    .map((item) => ({
      label: item.label,
      examples: item.documents,
      logScore:
        Math.log(item.documents / target.documents) +
        tokens.reduce(
          (sum, token) =>
            sum +
            Math.log(
              ((item.tokens[token] ?? 0) + 1) /
                (item.total + target.vocabulary.length),
            ),
          0,
        ),
    }))
    .sort((a, b) => b.logScore - a.logScore || a.label.localeCompare(b.label));
  const best = scores[0].logScore;
  // These normalized scores are ranking strengths, NOT calibrated probabilities.
  const strengths = scores.map((item) => Math.exp((item.logScore - best) / 3));
  const total = strengths.reduce((sum, value) => sum + value, 0);
  return scores.slice(0, 3).map((item, index) => ({
    label: item.label,
    examples: item.examples,
    strength: strengths[index] / total,
  }));
}
function train(rows) {
  return {
    category: trainTarget(rows, (row) => row.categoryId),
    beneficiary: trainTarget(rows, (row) => row.beneficiary?.trim()),
  };
}
function evaluate(rows) {
  // Entire dates stay on one side of the split: no future or same-day leakage.
  const cutoff = rows[Math.floor(rows.length * 0.8)]?.date;
  const training = rows.filter((row) => row.date < cutoff);
  const testing = rows.filter((row) => row.date >= cutoff);
  if (training.length < 20 || testing.length < 10)
    return {
      available: false,
      reason: "Pas encore assez d’historique réparti sur plusieurs dates.",
      training: training.length,
      testing: testing.length,
    };
  const trained = train(training);
  const categoryCounts = new Map();
  for (const row of training)
    categoryCounts.set(
      row.categoryId,
      (categoryCounts.get(row.categoryId) ?? 0) + 1,
    );
  const majority = [...categoryCounts].sort((a, b) => b[1] - a[1])[0]?.[0];
  let correct = 0,
    topThree = 0,
    suggested = 0,
    baselineCorrect = 0,
    beneficiaryCorrect = 0,
    beneficiarySuggested = 0,
    beneficiaryTotal = 0;
  const perCategory = new Map();
  for (const row of testing) {
    const predictions = rank(trained.category, row);
    const hit = predictions[0]?.label === row.categoryId;
    if (predictions.length) suggested++;
    if (hit) correct++;
    if (predictions.some((item) => item.label === row.categoryId)) topThree++;
    if (majority === row.categoryId) baselineCorrect++;
    const stats = perCategory.get(row.categoryId) ?? { total: 0, correct: 0 };
    stats.total++;
    if (hit) stats.correct++;
    perCategory.set(row.categoryId, stats);
    if (row.beneficiary?.trim()) {
      beneficiaryTotal++;
      const beneficiary = rank(trained.beneficiary, row);
      if (beneficiary.length) beneficiarySuggested++;
      if (beneficiary[0]?.label === row.beneficiary.trim())
        beneficiaryCorrect++;
    }
  }
  return {
    available: true,
    cutoff,
    training: training.length,
    testing: testing.length,
    correct,
    topThree,
    suggested,
    baselineCorrect,
    macroAccuracy:
      [...perCategory.values()].reduce(
        (sum, item) => sum + item.correct / item.total,
        0,
      ) / perCategory.size,
    beneficiary: {
      correct: beneficiaryCorrect,
      suggested: beneficiarySuggested,
      total: beneficiaryTotal,
    },
  };
}
export function trainModel(bundle, revision) {
  const categories = new Map(
    (bundle?.categories ?? [])
      .filter(
        (category) =>
          !category.archived &&
          !/^(?:a|à) classer$/i.test(category.name.trim()),
      )
      .map((category) => [category.id, category.name]),
  );
  const seen = new Set();
  const rows = (bundle?.transactions ?? [])
    .filter((row) => {
      if (
        !categories.has(row.categoryId) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(row.date) ||
        !labelOf(row).trim()
      )
        return false;
      const key = JSON.stringify([
        row.accountId,
        row.date,
        row.amountCents,
        labelOf(row),
        row.categoryId,
        row.beneficiary,
      ]);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  return {
    version: MODEL_VERSION,
    revision,
    trainedAt: new Date().toISOString(),
    examples: rows.length,
    categoryNames: Object.fromEntries(categories),
    evaluation: evaluate(rows),
    ...train(rows),
  };
}
export function predict(model, transaction) {
  return {
    categories: rank(model.category, transaction).map((item) => ({
      ...item,
      name: model.categoryNames[item.label],
    })),
    beneficiaries: rank(model.beneficiary, transaction),
  };
}
