import { act, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OverviewTransactionsSection } from "./OverviewView";
import { createDefaultOverviewFilters } from "./overviewFilters";
import {
  enrichTransactions,
  defaultTransactionSort,
} from "../../domain/transactionFilters";

const categories = [
  {
    id: "food",
    name: "Courses",
    color: "#123456",
    archived: false,
    subcategories: [],
  },
];
const transactions = enrichTransactions(
  [
    {
      id: "one",
      accountId: "Courant",
      amountCents: -1234,
      date: "2026-12-01",
      description: "Première opération",
      categoryId: "food",
      tags: [],
    },
    {
      id: "two",
      accountId: "Courant",
      amountCents: -500,
      date: "2026-12-02",
      description: "Deuxième opération",
      categoryId: "food",
      tags: [],
    },
  ],
  categories,
);

describe("transaction editing journeys", () => {
  let host: HTMLDivElement;
  let root: Root;
  let props: ComponentProps<typeof OverviewTransactionsSection>;
  const nativeShowModal = Object.getOwnPropertyDescriptor(
    HTMLDialogElement.prototype,
    "showModal",
  );
  const nativeClose = Object.getOwnPropertyDescriptor(
    HTMLDialogElement.prototype,
    "close",
  );

  beforeEach(() => {
    // jsdom does not implement native dialog modality; only emulate its open state.
    Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = true;
      },
    });
    Object.defineProperty(HTMLDialogElement.prototype, "close", {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = false;
      },
    });
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    props = {
      categories,
      transactions,
      trackedAccounts: ["Courant"],
      tagCatalog: [],
      onlyExpenses: false,
      search: "",
      sort: defaultTransactionSort,
      overviewFilters: createDefaultOverviewFilters(),
      totals: { expenseCents: 1734, incomeCents: 0, balanceCents: -1734 },
      onAddTransaction: vi.fn(),
      onDeleteTransaction: vi.fn(),
      onDeleteTransactions: vi.fn(),
      onQuickCreateCategory: vi.fn(),
      onQuickCreateSubcategory: vi.fn(),
      onQuickCreateTag: vi.fn(),
      onChangeFilters: vi.fn(),
      onChangeSearch: vi.fn(),
      onChangeSort: vi.fn(),
      onToggleOnlyExpenses: vi.fn(),
      onUpdateTransaction: vi.fn(),
      onUpdateTransactions: vi.fn(),
      onDirtyChange: vi.fn(),
    };
    render();
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    vi.restoreAllMocks();
    if (nativeShowModal)
      Object.defineProperty(
        HTMLDialogElement.prototype,
        "showModal",
        nativeShowModal,
      );
    else Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
    if (nativeClose)
      Object.defineProperty(HTMLDialogElement.prototype, "close", nativeClose);
    else Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
  });

  function render() {
    act(() => root.render(<OverviewTransactionsSection {...props} />));
  }
  function click(element: Element | null) {
    expect(element).not.toBeNull();
    act(() => (element as HTMLElement).click());
  }
  function button(label: string) {
    return [...host.querySelectorAll("button")].find(
      (item) => item.textContent?.trim() === label,
    )!;
  }
  function changeDescription(value: string) {
    const label = [
      ...host.querySelectorAll(".transaction-edit-panel label"),
    ].find((item) => item.textContent?.trim() === "Description")!;
    const input = label.querySelector("input")!;
    act(() => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )!.set!.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    return input;
  }

  it("keeps a new operation local until save and cancellation writes nothing", () => {
    click(
      host.querySelector('[aria-label="Ajouter une transaction manuellement"]'),
    );
    expect(props.onAddTransaction).not.toHaveBeenCalled();
    expect(host.textContent).toContain("brouillon non enregistré");
    click(button("Annuler"));
    expect(props.onAddTransaction).not.toHaveBeenCalled();
    expect(host.querySelector(".transaction-edit-panel")).toBeNull();
  });

  it("creates exactly one operation on save with the entered description", () => {
    click(
      host.querySelector('[aria-label="Ajouter une transaction manuellement"]'),
    );
    changeDescription("Achat manuel");
    click(button("Enregistrer"));
    expect(props.onAddTransaction).toHaveBeenCalledTimes(1);
    expect(props.onAddTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ description: "Achat manuel" }),
    );
    expect(props.onUpdateTransaction).not.toHaveBeenCalled();
  });

  it("protects changed drafts when opening another operation and on reload", () => {
    click(host.querySelector(".ledger-transaction-row"));
    const input = changeDescription("À conserver");
    const confirm = vi.spyOn(window, "confirm");
    click(host.querySelectorAll(".ledger-transaction-row")[1]);
    expect(confirm).not.toHaveBeenCalled();
    expect(host.querySelector("dialog")?.open).toBe(true);
    expect(input.value).toBe("À conserver");
    expect(props.onDirtyChange).toHaveBeenLastCalledWith(true);
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(props.onUpdateTransaction).not.toHaveBeenCalled();
  });

  it("keeps a modified operation editable when filters hide it", () => {
    click(host.querySelector(".ledger-transaction-row"));
    changeDescription("Modification conservée");
    props = { ...props, transactions: [] };
    render();
    expect(host.querySelector(".transaction-edit-panel")).not.toBeNull();
    click(button("Enregistrer"));
    expect(props.onUpdateTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "one",
        description: "Modification conservée",
      }),
    );
  });

  it("only abandons an edited draft when cancellation is confirmed", () => {
    click(
      host.querySelector('[aria-label="Ajouter une transaction manuellement"]'),
    );
    changeDescription("À ne pas perdre");
    click(button("Annuler"));
    expect(host.querySelector(".transaction-edit-panel")).not.toBeNull();
    expect(host.querySelector("dialog")?.open).toBe(true);
    click(button("Continuer la saisie"));
    expect(host.querySelector("dialog")?.open).toBe(false);
    expect(host.querySelector(".transaction-edit-panel")).not.toBeNull();
    click(button("Annuler"));
    click(button("Abandonner les modifications"));
    expect(host.querySelector(".transaction-edit-panel")).toBeNull();
    expect(props.onDirtyChange).toHaveBeenLastCalledWith(false);
    expect(props.onAddTransaction).not.toHaveBeenCalled();
  });

  it("keeps the draft on Escape and runs the requested row change after confirmation", () => {
    click(host.querySelector(".ledger-transaction-row"));
    changeDescription("Brouillon conservé");
    click(host.querySelectorAll(".ledger-transaction-row")[1]);
    const dialog = host.querySelector("dialog")!;
    expect(
      document.getElementById(dialog.getAttribute("aria-labelledby")!)
        ?.textContent,
    ).toBe("Abandonner les modifications ?");
    act(() =>
      dialog.dispatchEvent(
        new Event("cancel", { bubbles: true, cancelable: true }),
      ),
    );
    expect(dialog.open).toBe(false);
    expect(host.querySelector(".transaction-edit-panel h3")?.textContent).toBe(
      "Première opération",
    );
    click(host.querySelectorAll(".ledger-transaction-row")[1]);
    click(button("Abandonner les modifications"));
    expect(dialog.open).toBe(false);
    expect(host.querySelector(".transaction-edit-panel h3")?.textContent).toBe(
      "Deuxième opération",
    );
    expect(props.onUpdateTransaction).not.toHaveBeenCalled();
  });

  it("opens a draft from a request on mount and does not repeat the same request", () => {
    act(() => root.unmount());
    root = createRoot(host);
    props = { ...props, addTransactionRequest: 1 };
    render();
    expect(host.querySelector(".transaction-edit-panel")).not.toBeNull();
    expect(props.onAddTransaction).not.toHaveBeenCalled();
    click(button("Annuler"));
    render();
    expect(host.querySelector(".transaction-edit-panel")).toBeNull();
    props = { ...props, addTransactionRequest: 2 };
    render();
    expect(host.querySelector(".transaction-edit-panel")).not.toBeNull();
    expect(props.onAddTransaction).not.toHaveBeenCalled();
    click(button("Annuler"));
    props = { ...props, addTransactionRequest: 0 };
    render();
    props = { ...props, addTransactionRequest: 2 };
    render();
    expect(host.querySelector(".transaction-edit-panel")).not.toBeNull();
  });

  it("protects an existing draft when a new quick-add request arrives", () => {
    click(host.querySelector(".ledger-transaction-row"));
    changeDescription("À conserver");
    props = { ...props, addTransactionRequest: 1 };
    render();
    expect(host.querySelector("dialog")?.open).toBe(true);
    click(button("Continuer la saisie"));
    render();
    expect(host.querySelector("dialog")?.open).toBe(false);
    expect(host.querySelector(".transaction-edit-panel h3")?.textContent).toBe(
      "Première opération",
    );
    expect(props.onAddTransaction).not.toHaveBeenCalled();
    expect(props.onUpdateTransaction).not.toHaveBeenCalled();
  });

  it("opens individual and batch editors through distinct actions", () => {
    click(host.querySelector('[aria-label="Sélectionner Première opération"]'));
    click(host.querySelector('[aria-label="Sélectionner Deuxième opération"]'));
    click(host.querySelector(".ledger-transaction-row"));
    expect(host.querySelector(".transaction-edit-panel")).not.toBeNull();
    expect(host.querySelector(".transaction-batch-edit-panel")).toBeNull();
    click(button("Modifier la sélection"));
    expect(host.textContent).toContain("Modifications groupées");
    props = { ...props, transactions: [] };
    render();
    expect(host.textContent).toContain("2 transactions sélectionnées");
    expect(props.onUpdateTransactions).not.toHaveBeenCalled();
  });
});
