import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { createUserDataBundle } from "./bundle";

const budget = () =>
  createUserDataBundle({
    transactions: [],
    categories: [],
    accountBalanceChecks: [],
    classificationMemory: [],
    initialAccountBalances: {},
    tags: [],
    trackedAccounts: [],
  });
beforeEach(() => {
  vi.resetModules();
  localStorage.clear();
});
afterEach(() => vi.unstubAllGlobals());

it("does not save on opening; sequential saves use the acknowledged revision", async () => {
  const initial = budget();
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ revision: 7, bundle: initial }),
    })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ revision: 8 }) })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ revision: 9 }) });
  vi.stubGlobal("fetch", fetcher);
  const api = await import("./budgetApi");
  await api.initializeBudget(initial);
  api.queueBudgetSave({ ...initial, exportedAt: "another-date" });
  expect(fetcher).toHaveBeenCalledTimes(1);
  api.queueBudgetSave({ ...initial, tags: ["one"] });
  await vi.waitFor(() => expect(api.getSyncSnapshot().status).toBe("saved"));
  api.queueBudgetSave({ ...initial, tags: ["two"] });
  await vi.waitFor(() => expect(api.getSyncSnapshot().status).toBe("saved"));
  expect(JSON.parse(fetcher.mock.calls[1][1].body).revision).toBe(7);
  expect(JSON.parse(fetcher.mock.calls[2][1].body).revision).toBe(8);
  expect(api.getRecoveryDraft()).toBeNull();
});

it("retains the unsaved budget and stops writes after a conflict", async () => {
  const initial = budget();
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ revision: 1, bundle: initial }),
    })
    .mockResolvedValue({ ok: false, status: 409 });
  vi.stubGlobal("fetch", fetcher);
  const api = await import("./budgetApi");
  await api.initializeBudget(initial);
  api.queueBudgetSave({ ...initial, tags: ["my change"] });
  await vi.waitFor(() => expect(api.getSyncSnapshot().status).toBe("conflict"));
  api.queueBudgetSave({ ...initial, tags: ["newer change"] });
  await api.flushBudget();
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(JSON.parse(api.getRecoveryDraft()!).tags).toEqual(["newer change"]);
});

it("keeps unsaved changes on a connection failure and retries them", async () => {
  const initial = budget();
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ revision: 1, bundle: initial }),
    })
    .mockRejectedValueOnce(new Error("Offline"))
    .mockResolvedValueOnce({ ok: true, json: async () => ({ revision: 2 }) });
  vi.stubGlobal("fetch", fetcher);
  const api = await import("./budgetApi");
  await api.initializeBudget(initial);
  api.queueBudgetSave({ ...initial, tags: ["offline"] });
  await vi.waitFor(() => expect(api.getSyncSnapshot().status).toBe("error"));
  expect(api.getRecoveryDraft()).not.toBeNull();
  await api.flushBudget();
  expect(api.getSyncSnapshot().status).toBe("saved");
});
