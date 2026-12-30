// @vitest-environment jsdom
import { act, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildImportReviewRows } from "./importReviewModel";
import { ImportReviewView } from "./ImportReviewView";

type Props = ComponentProps<typeof ImportReviewView>;

function makeProps(pendingCount: number): Props {
  return {
    categories: [],
    confirmedCount: 2,
    duplicateCount: 0,
    existingTransactions: [],
    importedTransactionCount: 2,
    importState: {
      analysis: {
        accountBalanceChecks: [],
        categoryLabels: [],
        initialBalanceProposals: [],
        skippedSheets: [],
        source: "transactions.csv",
        transactions: [],
      },
      memoryEntries: [],
      rows: [],
      documents: [],
      pendingCsvImports: [],
      validatedAccountIds: [],
    },
    onAddDocuments: vi.fn(),
    onApplyImport: vi.fn(),
    onCancelImport: vi.fn(),
    onConfirmCsvMapping: vi.fn(),
    onConfirm: vi.fn(),
    onConfirmAll: vi.fn(),
    onConfirmAsNew: vi.fn(),
    onExportCsv: vi.fn(),
    onExportUserData: vi.fn(),
    onExportXlsx: vi.fn(),
    onImportUserData: vi.fn(),
    onMarkAsExisting: vi.fn(),
    onPrepareExistingUpdate: vi.fn(),
    onQuickCreateCategory: vi.fn(),
    onQuickCreateSubcategory: vi.fn(),
    onQuickCreateTag: vi.fn(),
    onReassignImportAccount: vi.fn(),
    onReject: vi.fn(),
    onSkipExisting: vi.fn(),
    onResetMemory: vi.fn(),
    onRestore: vi.fn(),
    onSelect: vi.fn(),
    onUseExistingAsTemplate: vi.fn(),
    onUpdateClassification: vi.fn(),
    onUpdateDetails: vi.fn(),
    onUpdateImportRowAccount: vi.fn(),
    onUndoConfirmation: vi.fn(),
    onValidateImportAccount: vi.fn(),
    pendingCount,
    tagCatalog: [],
    transferMessage: "",
    trackedAccounts: [],
    userDataFilePath: undefined,
  };
}

describe("ImportReviewView — clôture de l’import", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  function button(label: string): HTMLButtonElement {
    const result = Array.from(container.querySelectorAll("button")).find(
      (candidate) => candidate.textContent === label,
    );
    if (!result) throw new Error(`Bouton introuvable : ${label}`);
    return result;
  }

  it("conserve la session si la clôture des propositions restantes est annulée", () => {
    const props = makeProps(3);
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    act(() => root.render(<ImportReviewView {...props} />));

    act(() => button("Terminer sans les 3 restantes").click());

    expect(confirm).toHaveBeenCalledOnce();
    expect(confirm).toHaveBeenCalledWith(
      expect.stringContaining(
        "transactions déjà enregistrées seront conservées",
      ),
    );
    expect(props.onApplyImport).not.toHaveBeenCalled();
    expect(props.onConfirmAll).not.toHaveBeenCalled();
  });

  it("clôture en conservant les transactions après confirmation", () => {
    const props = makeProps(3);
    vi.spyOn(window, "confirm").mockReturnValue(true);
    act(() => root.render(<ImportReviewView {...props} />));

    act(() => button("Terminer sans les 3 restantes").click());

    expect(props.onApplyImport).toHaveBeenCalledExactlyOnceWith("merge");
    expect(props.onConfirmAll).not.toHaveBeenCalled();
  });

  it("termine directement une session traitée et désactive l’acceptation groupée", () => {
    const props = makeProps(0);
    const confirm = vi.spyOn(window, "confirm");
    act(() => root.render(<ImportReviewView {...props} />));

    const accept = button("Toutes les propositions sont traitées");
    expect(accept.disabled).toBe(true);
    act(() => accept.click());
    expect(props.onConfirmAll).not.toHaveBeenCalled();

    act(() => button("Terminer l’import").click());

    expect(confirm).not.toHaveBeenCalled();
    expect(props.onApplyImport).toHaveBeenCalledExactlyOnceWith("merge");
  });
  it("parcourt tout l’historique du compte, filtre par date et distingue les confirmations", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue({
          ok: true,
          json: async () => ({
            status: {
              mode: "evaluation",
              training: false,
              stale: false,
              examples: 0,
              evaluation: { available: false },
            },
            categories: [],
            beneficiaries: [],
          }),
        }),
    );
    const props = makeProps(1);
    props.categories = [
      {
        id: "food",
        name: "Courses",
        archived: false,
        color: "#123456",
        subcategories: [],
      },
    ];
    props.existingTransactions = Array.from({ length: 60 }, (_, i) => ({
      id: `saved-${i}`,
      accountId: "Courant",
      amountCents: -1234,
      categoryId: "food",
      date: "2026-12-31",
      description: `Commerce ${i}`,
      tags: [],
    }));
    props.existingTransactions.push({
      ...props.existingTransactions[0],
      id: "other-account",
      accountId: "Épargne",
      description: "Autre compte",
    });
    const row = buildImportReviewRows(
      [
        {
          ...props.existingTransactions[0],
          id: "import",
          date: "2027-01-02",
          source: "test",
          sourcePeriodIndex: 0,
          sourcePeriodKey: "2027-01",
          sourcePeriodLabel: "Janvier",
          sourceRowNumber: 1,
          sourceSheet: "CSV",
        },
      ],
      [],
      props.existingTransactions,
      props.categories,
    )[0];
    props.selectedRow = row;
    props.importState.rows = [
      row,
      { ...row, id: "confirmed", rowStatus: "confirmed_by_user" },
    ];
    await act(async () => root.render(<ImportReviewView {...props} />));
    act(() => button("Historique du compte").click());
    expect(container.querySelectorAll(".existing-match-card")).toHaveLength(50);
    expect(
      container.querySelector(".existing-match-list")?.textContent,
    ).not.toContain("Autre compte");
    act(() => button("Afficher les suivantes (50 / 60)").click());
    expect(container.querySelectorAll(".existing-match-card")).toHaveLength(60);
    expect(
      container.querySelector(".transaction-row.is-confirmed svg"),
    ).not.toBeNull();
    const input =
      container.querySelector<HTMLInputElement>('input[type="date"]')!;
    act(() => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )!.set!.call(input, "2026-12-30");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(container.querySelectorAll(".existing-match-card")).toHaveLength(0);
    act(() => button("Effacer la date").click());
    expect(container.querySelectorAll(".existing-match-card")).toHaveLength(50);
  });
});
