import { Worker } from "node:worker_threads";
import { mkdirSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { dirname, join } from "node:path";
import { MODEL_VERSION, predict } from "./model.mjs";

export function createLearningService(
  database,
  dataFile,
  { debounceMs = 20000, timeoutMs = 120000 } = {},
) {
  const filename = join(dirname(dataFile), "learning", "model.json");
  let model,
    worker,
    timer,
    watchdog,
    closed = false,
    error = false;
  try {
    const saved = JSON.parse(readFileSync(filename, "utf8"));
    if (
      saved.version === MODEL_VERSION &&
      Array.isArray(saved.category?.classes) &&
      Array.isArray(saved.beneficiary?.classes)
    )
      model = saved;
  } catch {
    /* Regenerable cache. */
  }
  function status() {
    const revision = database.read().revision;
    return {
      mode: "evaluation",
      training: Boolean(worker || timer),
      stale: model?.revision !== revision,
      error,
      revision: model?.revision ?? null,
      trainedAt: model?.trainedAt ?? null,
      examples: model?.examples ?? 0,
      categories: model?.category.classes.length ?? 0,
      beneficiaries: model?.beneficiary.classes.length ?? 0,
      evaluation: model?.evaluation ?? {
        available: false,
        reason: "Premier apprentissage en préparation.",
      },
    };
  }
  function schedule(delay = debounceMs) {
    if (closed) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      try {
        start();
      } catch {
        timer = undefined;
        error = true;
      }
    }, delay);
    timer.unref?.();
  }
  function start() {
    timer = undefined;
    if (closed) return;
    if (worker) {
      schedule();
      return;
    }
    const state = database.read();
    if (model?.revision === state.revision) return;
    error = false;
    const current = new Worker(new URL("./worker.mjs", import.meta.url), {
      workerData: state,
    });
    worker = current;
    watchdog = setTimeout(() => {
      error = true;
      current.terminate();
    }, timeoutMs);
    current.on("message", (next) => {
      try {
        if (closed || database.read().revision !== next.revision) {
          if (!closed) schedule();
          return;
        }
        mkdirSync(dirname(filename), { recursive: true, mode: 0o700 });
        writeFileSync(filename + ".tmp", JSON.stringify(next), { mode: 0o600 });
        renameSync(filename + ".tmp", filename);
        model = next;
      } catch {
        error = true;
      }
    });
    current.on("error", () => {
      error = true;
    });
    current.on("exit", (code) => {
      clearTimeout(watchdog);
      worker = undefined;
      if (code !== 0 && !closed) error = true;
    });
  }
  schedule(0);
  return {
    status,
    schedule,
    predict(transaction) {
      const info = status();
      if (info.stale) {
        if (!worker && !timer) schedule(0);
        return { status: info, categories: [], beneficiaries: [] };
      }
      return { status: info, ...predict(model, transaction) };
    },
    async close() {
      closed = true;
      clearTimeout(timer);
      clearTimeout(watchdog);
      await worker?.terminate();
    },
  };
}
