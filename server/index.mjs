import { createLearningService } from "./learning/service.mjs";
import { readConfig } from "./config.mjs";
import { openBudgetDatabase } from "./database.mjs";
import { createBudgetServer } from "./http.mjs";
import { spawn } from "node:child_process";

const config = readConfig();
const database = openBudgetDatabase(config.dataFile);
const learning = createLearningService(database, config.dataFile);
const server = createBudgetServer(database, config, learning);
server.listen(config.port, config.host, () => {
  const browserHost = config.host === "0.0.0.0" ? "127.0.0.1" : config.host;
  const url = `http://${browserHost.includes(":") ? `[${browserHost}]` : browserHost}:${config.port}`;
  console.log(`BudgetApp : ${url}`);
  if (process.argv.includes("--open") && process.platform === "win32") {
    const browser = spawn("explorer.exe", [url], { stdio: "ignore" });
    browser.on("error", () =>
      console.log(`Ouvrez cette adresse dans votre navigateur : ${url}`),
    );
    browser.unref();
  }
});
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () =>
    server.close(async () => {
      await learning.close();
      database.close();
      process.exit(0);
    }),
  );
