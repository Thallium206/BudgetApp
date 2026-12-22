import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { legacyNotesKey, notesDraftKey, loadNotes } from "./notesApi";
import { useProjectNotes } from "./useProjectNotes";

const local = [{ id: "legacy-1", text: "Idée locale", done: false }];
const server = {
  revision: 4,
  notes: [{ id: "server-1", text: "Note serveur", done: false }],
};
const reply = (value: unknown, status = 200) =>
  Promise.resolve({
    ok: status < 400,
    status,
    json: async () => value,
  } as Response);
let root: Root;
let host: HTMLDivElement;
let hook: ReturnType<typeof useProjectNotes>;
function Harness() {
  hook = useProjectNotes();
  return null;
}
beforeEach(() => {
  (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
  localStorage.clear();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

it("imports browser notes without sending or replacing budget and retains the local copy", async () => {
  localStorage.setItem(legacyNotesKey, JSON.stringify(local));
  const fetcher = vi
    .fn()
    .mockImplementationOnce(() => reply(server))
    .mockImplementationOnce(() =>
      reply({ ...server, revision: 5, notes: [...local, ...server.notes] }),
    );
  vi.stubGlobal("fetch", fetcher);
  const state = await loadNotes();
  expect(state.notes).toHaveLength(2);
  expect(fetcher.mock.calls.map((call) => call[0])).toEqual([
    "/api/notes",
    "/api/notes/import",
  ]);
  expect(JSON.parse(fetcher.mock.calls[1][1].body)).toEqual({ notes: local });
  expect(localStorage.getItem(legacyNotesKey)).toEqual(JSON.stringify(local));
});

it("failed migration retains local notes for retry", async () => {
  localStorage.setItem(legacyNotesKey, JSON.stringify(local));
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockImplementationOnce(() => reply(server))
      .mockRejectedValueOnce(new Error("Offline")),
  );
  await expect(loadNotes()).rejects.toThrow("Offline");
  expect(localStorage.getItem(legacyNotesKey)).toEqual(JSON.stringify(local));
});

it("a conflict retains edited text and the recoverable draft without overwriting server data", async () => {
  const fetcher = vi
    .fn()
    .mockImplementationOnce(() => reply(server))
    .mockImplementationOnce(() => reply({ error: "Autre appareil" }, 409));
  vi.stubGlobal("fetch", fetcher);
  await act(async () => root.render(<Harness />));
  act(() => hook.edit([{ ...server.notes[0], text: "Mon brouillon" }]));
  await act(async () => hook.save());
  expect(hook.dirty).toBe(true);
  expect(hook.state.notes[0].text).toBe("Mon brouillon");
  expect(hook.error).toBe("Autre appareil");
  expect(localStorage.getItem(notesDraftKey)).toContain("Mon brouillon");
  expect(JSON.parse(fetcher.mock.calls[1][1].body).revision).toBe(4);
});

it("restores an offline draft after remount and saves a pending new note", async () => {
  localStorage.setItem(
    notesDraftKey,
    JSON.stringify({ state: server, draft: "Nouvelle idée" }),
  );
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockImplementationOnce(() => reply(server))
      .mockImplementationOnce((_url, options) =>
        reply({ ...JSON.parse(options.body), revision: 5 }),
      ),
  );
  await act(async () => root.render(<Harness />));
  expect(hook.draft).toBe("Nouvelle idée");
  await act(async () => hook.save());
  expect(hook.state.notes[0].text).toBe("Nouvelle idée");
  expect(hook.dirty).toBe(false);
  expect(localStorage.getItem(notesDraftKey)).toBeNull();
});
