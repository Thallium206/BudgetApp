import { resolve } from "node:path";

export function readConfig(env = process.env) {
  const host = env.HOST || "127.0.0.1";
  const port = Number(env.PORT || 3001);
  const password = env.BUDGETAPP_PASSWORD || "";
  const publicOrigin = env.APP_ORIGIN ? new URL(env.APP_ORIGIN).origin : "";
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error("PORT invalide.");
  if (
    (!["127.0.0.1", "::1", "localhost"].includes(host) ||
      env.NODE_ENV === "production") &&
    password.length < 16
  )
    throw new Error(
      "Configurer BUDGETAPP_PASSWORD (16 caractères minimum) avant un accès réseau.",
    );
  if (env.NODE_ENV === "production" && !publicOrigin.startsWith("https://"))
    throw new Error("Configurer APP_ORIGIN avec une adresse HTTPS.");
  return {
    host,
    port,
    password,
    username: env.BUDGETAPP_USER || "budget",
    publicOrigin,
    dataFile: resolve(env.DATA_DIR || "data", "budget.sqlite"),
    distDir: resolve("dist"),
  };
}
