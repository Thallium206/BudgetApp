import { createServer } from "node:http";
import { createHash, timingSafeEqual } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { RevisionConflict } from "./database.mjs";

const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".mjs": "text/javascript",
};
const digest = (value) => createHash("sha256").update(value).digest();
function send(res, status, value) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(value));
}
async function body(req) {
  if (!req.headers["content-type"]?.startsWith("application/json"))
    throw Object.assign(new Error("JSON requis."), { status: 415 });
  let length = 0;
  const chunks = [];
  for await (const chunk of req) {
    length += chunk.length;
    if (length > 20 * 1024 * 1024)
      throw Object.assign(
        new Error("Fichier trop volumineux (20 Mo maximum)."),
        { status: 413 },
      );
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw Object.assign(new Error("JSON invalide."), { status: 400 });
  }
}

export function createBudgetServer(database, config, learning) {
  return createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; worker-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
    );
    try {
      const allowedHosts = new Set([
        `127.0.0.1:${config.port}`,
        `localhost:${config.port}`,
        `[::1]:${config.port}`,
        ...(config.publicOrigin ? [new URL(config.publicOrigin).host] : []),
      ]);
      if (!allowedHosts.has(req.headers.host))
        return send(res, 403, { error: "Hôte non autorisé." });
      if (config.password) {
        const expected =
          "Basic " +
          Buffer.from(`${config.username}:${config.password}`).toString(
            "base64",
          );
        if (
          !timingSafeEqual(
            digest(req.headers.authorization || ""),
            digest(expected),
          )
        ) {
          res.setHeader(
            "WWW-Authenticate",
            'Basic realm="BudgetApp", charset="UTF-8"',
          );
          return send(res, 401, { error: "Authentification requise." });
        }
      }
      const url = new URL(req.url, "http://localhost");
      if (req.method === "PUT") {
        const origin = req.headers.origin;
        const allowedOrigins = new Set([
          `http://127.0.0.1:${config.port}`,
          `http://localhost:${config.port}`,
          config.publicOrigin,
        ]);
        if (process.env.NODE_ENV !== "production") {
          allowedOrigins.add("http://127.0.0.1:5173");
          allowedOrigins.add("http://localhost:5173");
        }
        if (
          (origin && !allowedOrigins.has(origin)) ||
          req.headers["x-budgetapp-request"] !== "1"
        )
          return send(res, 403, { error: "Origine non autorisée." });
      }
      if (url.pathname === "/api/learning" && req.method === "GET") {
        return send(res, 200, learning?.status() ?? { mode: "unavailable" });
      }
      if (url.pathname === "/api/learning/predict" && req.method === "PUT") {
        const input = await body(req);
        if (
          !input ||
          typeof input.description !== "string" ||
          input.description.length > 2000 ||
          typeof input.accountId !== "string" ||
          input.accountId.length > 200 ||
          !Number.isSafeInteger(input.amountCents)
        )
          return send(res, 400, { error: "Transaction à analyser invalide." });
        if (!learning)
          return send(res, 503, { error: "Apprentissage indisponible." });
        return send(
          res,
          200,
          learning.predict({
            description: input.description,
            accountId: input.accountId,
            amountCents: input.amountCents,
          }),
        );
      }
      if (url.pathname === "/api/budget" && req.method === "GET")
        return send(res, 200, database.read());
      if (url.pathname === "/api/notes" && req.method === "GET")
        return send(res, 200, database.notes.read());
      if (
        ["/api/notes", "/api/notes/import"].includes(url.pathname) &&
        req.method === "PUT"
      ) {
        const input = await body(req);
        try {
          const state = url.pathname.endsWith("/import")
            ? database.notes.importLegacy(input?.notes)
            : database.notes.save(input?.notes, input?.revision);
          return send(res, 200, state);
        } catch (error) {
          return send(res, error.status === 409 ? 409 : 400, {
            error: error.message,
          });
        }
      }
      if (url.pathname === "/api/budget" && req.method === "PUT") {
        const input = await body(req);
        try {
          const revision = database.save(input.bundle, input.revision);
          learning?.schedule();
          return send(res, 200, { revision });
        } catch (error) {
          if (error instanceof RevisionConflict)
            return send(res, 409, { error: error.message });
          return send(res, 400, { error: error.message });
        }
      }
      if (url.pathname === "/api/export" && req.method === "GET") {
        const state = database.read();
        res.setHeader(
          "Content-Disposition",
          'attachment; filename="my_budget.dodo"',
        );
        return send(res, 200, state.bundle);
      }
      if (url.pathname === "/api/revisions" && req.method === "GET")
        return send(res, 200, database.revisions());
      if (
        /^\/api\/revisions\/\d+$/.test(url.pathname) &&
        req.method === "GET"
      ) {
        const snapshot = database.snapshot(
          Number(url.pathname.split("/").at(-1)),
        );
        return send(
          res,
          snapshot ? 200 : 404,
          snapshot || { error: "Révision inconnue." },
        );
      }
      if (url.pathname.startsWith("/api/"))
        return send(res, 404, { error: "Route inconnue." });
      if (!["GET", "HEAD"].includes(req.method))
        return send(res, 405, { error: "Méthode non autorisée." });
      // Serve only the build directory. Never expose sources, SQLite, or backups.
      const file = resolve(
        config.distDir,
        "." +
          decodeURIComponent(
            url.pathname === "/" ? "/index.html" : url.pathname,
          ),
      );
      if (!file.startsWith(config.distDir + sep))
        return send(res, 403, { error: "Chemin interdit." });
      try {
        if (!(await stat(file)).isFile())
          return send(res, 404, { error: "Fichier inconnu." });
        const bytes = await readFile(file);
        res.writeHead(200, {
          "Content-Type": mime[extname(file)] || "application/octet-stream",
        });
        res.end(req.method === "HEAD" ? undefined : bytes);
      } catch {
        send(res, 404, {
          error: "Application non construite ou fichier inconnu.",
        });
      }
    } catch (error) {
      send(res, error.status || 500, {
        error: error.status ? error.message : "Erreur du serveur.",
      });
    }
  });
}
