// Validate without normalizing: an export/import must preserve every original field.
export function validateBundle(bundle) {
  const record = (value) =>
    value && typeof value === "object" && !Array.isArray(value);
  const strings = (value) =>
    Array.isArray(value) && value.every((item) => typeof item === "string");
  const unique = (items, name) => {
    if (
      !Array.isArray(items) ||
      items.some(
        (item) => !record(item) || typeof item.id !== "string" || !item.id,
      ) ||
      new Set(items.map((item) => item.id)).size !== items.length
    ) {
      throw new Error(
        `Collection invalide ou identifiants en double : ${name}`,
      );
    }
  };
  if (
    !record(bundle) ||
    bundle.version !== 1 ||
    typeof bundle.exportedAt !== "string"
  )
    throw new Error("Format BudgetApp invalide.");
  for (const key of [
    "transactions",
    "categories",
    "classificationMemory",
    "accountBalanceChecks",
  ])
    unique(bundle[key], key);
  for (const key of ["tags", "trackedAccounts"])
    if (!strings(bundle[key])) throw new Error(`Liste invalide : ${key}`);
  for (const key of [
    "accountNumbers",
    "initialAccountBalances",
    "monitoringOptions",
    "tagReminderFrequencies",
  ])
    if (!record(bundle[key])) throw new Error(`Réglages invalides : ${key}`);
  for (const t of bundle.transactions) {
    if (
      !Number.isSafeInteger(t.amountCents) ||
      !["accountId", "date", "description", "categoryId"].every(
        (k) => typeof t[k] === "string",
      ) ||
      !strings(t.tags)
    )
      throw new Error("Transaction invalide.");
  }
  for (const c of bundle.categories) {
    if (
      !["name", "color"].every((k) => typeof c[k] === "string") ||
      typeof c.archived !== "boolean"
    )
      throw new Error("Catégorie invalide.");
    unique(c.subcategories, "subcategories");
    if (
      c.subcategories.some(
        (s) => typeof s.name !== "string" || typeof s.archived !== "boolean",
      )
    )
      throw new Error("Sous-catégorie invalide.");
  }
  for (const m of bundle.classificationMemory) {
    if (
      !record(m.classification) ||
      typeof m.classification.category !== "string" ||
      !strings(m.classification.tags) ||
      !Number.isSafeInteger(m.amountCents) ||
      !["accountId", "description", "confirmedAt"].every(
        (k) => typeof m[k] === "string",
      ) ||
      !Number.isFinite(m.confirmationCount)
    )
      throw new Error("Règle de classement invalide.");
  }
  for (const c of bundle.accountBalanceChecks)
    if (
      !Number.isSafeInteger(c.balanceCents) ||
      typeof c.accountId !== "string" ||
      typeof c.date !== "string"
    )
      throw new Error("Solde invalide.");
  if (
    Object.values(bundle.initialAccountBalances).some(
      (v) => !Number.isSafeInteger(v),
    )
  )
    throw new Error("Solde initial invalide.");
  if (Object.values(bundle.accountNumbers).some((v) => typeof v !== "string"))
    throw new Error("Numéro de compte invalide.");
  if (
    Object.values(bundle.tagReminderFrequencies).some(
      (v) => !["none", "weekly", "monthly", "annual"].includes(v),
    )
  )
    throw new Error("Fréquence invalide.");
  const options = bundle.monitoringOptions;
  if (
    ![
      "averageMonthCount",
      "largeMovementThresholdCents",
      "overrunMinimumCents",
      "overrunPercent",
    ].every((key) => Number.isFinite(options[key])) ||
    !strings(options.ignoredIrregularCategoryIds) ||
    !strings(options.ignoredIrregularTags)
  )
    throw new Error("Options de suivi invalides.");
  return bundle;
}
