// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { LearningSuggestions } from "./LearningSuggestions";
import type { ReviewRow } from "./importReviewTypes";
const row = {
  id: "a",
  accountId: "Courant",
  amountCents: -1234,
  importedDescription: "CB Supermarché",
  classification: {
    category: "Autre",
    subcategory: "Ancienne",
    customFields: { liters: "42" },
    tags: ["Personnel"],
  },
} as unknown as ReviewRow;
const categories = [
  {
    id: "food",
    name: "Courses",
    archived: false,
    color: "#123456",
    subcategories: [],
  },
];
const result = {
  status: {
    mode: "evaluation",
    training: false,
    stale: false,
    error: false,
    examples: 100,
    evaluation: {
      available: true,
      training: 80,
      testing: 20,
      correct: 15,
      topThree: 18,
      baselineCorrect: 10,
    },
  },
  categories: [
    { label: "food", name: "Courses", strength: 0.99, examples: 30 },
  ],
  beneficiaries: [{ label: "Supermarché", examples: 12 }],
};
let root: Root, container: HTMLDivElement;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});
it("does not prefill automatically, applies only the chosen field and shows empirical quality", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({ ok: true, json: async () => result }),
  );
  const apply = vi.fn();
  await act(async () =>
    root.render(
      <LearningSuggestions
        row={row}
        categories={categories}
        onApply={apply}
        disabled={false}
      />,
    ),
  );
  expect(apply).not.toHaveBeenCalled();
  expect(container.textContent).toContain("75 % (15/20)");
  expect(container.textContent).not.toContain("99 %");
  const button = Array.from(container.querySelectorAll("button")).find((item) =>
    item.textContent?.includes("Courses"),
  )!;
  act(() => button.click());
  expect(apply).toHaveBeenCalledExactlyOnceWith({
    ...row.classification,
    category: "Courses",
    subcategory: undefined,
    customFields: undefined,
  });
});
it("leaves existing classification untouched when the model fails", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Offline")));
  const apply = vi.fn();
  await act(async () =>
    root.render(
      <LearningSuggestions
        row={row}
        categories={categories}
        onApply={apply}
        disabled={false}
      />,
    ),
  );
  expect(container.textContent).toContain(
    "suggestions habituelles restent utilisables",
  );
  expect(apply).not.toHaveBeenCalled();
});
it("does not allow changing a confirmed operation", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({ ok: true, json: async () => result }),
  );
  const apply = vi.fn();
  await act(async () =>
    root.render(
      <LearningSuggestions
        row={row}
        categories={categories}
        onApply={apply}
        disabled
      />,
    ),
  );
  const button = Array.from(container.querySelectorAll("button")).find((item) =>
    item.textContent?.includes("Courses"),
  )!;
  expect(button.disabled).toBe(true);
  act(() => button.click());
  expect(apply).not.toHaveBeenCalled();
});
