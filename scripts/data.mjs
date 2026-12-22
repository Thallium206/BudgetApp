import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { openBudgetDatabase } from "../server/database.mjs";

const [action, file] = process.argv.slice(2);
if (!file || !["import", "export"].includes(action))
  throw new Error(
    "Usage : npm run data:import -- fichier.dodo / npm run data:export -- fichier.dodo",
  );
const db = openBudgetDatabase(
  resolve(process.env.DATA_DIR || "data", "budget.sqlite"),
);
try {
  if (action === "import") {
    const current = db.read();
    if (current.revision !== 0)
      throw new Error(
        "La base contient déjà un budget. Utilisez la restauration dans l’application après export.",
      );
    const bundle = JSON.parse(readFileSync(file, "utf8"));
    db.save(bundle, 0);
    console.log(
      `Import vérifié : ${bundle.transactions.length} transactions, ${bundle.categories.length} catégories.`,
    );
  } else {
    const { bundle } = db.read();
    if (!bundle) throw new Error("Aucun budget enregistré.");
    writeFileSync(file, JSON.stringify(bundle, null, 2), { flag: "wx" });
    console.log(`Export complet : ${file}`);
  }
} finally {
  db.close();
}
