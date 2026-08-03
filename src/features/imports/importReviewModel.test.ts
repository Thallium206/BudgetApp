import { describe, expect, it } from "vitest";
import {
  applyReviewRowToTransaction,
  findNextImportReviewRowId,
  ignoreImportReviewRow,
} from "./importReviewModel";
import type { ReviewRow } from "./importReviewTypes";

function row(
  id: string,
  rowStatus: ReviewRow["rowStatus"] = "pending_user_confirmation",
): ReviewRow {
  return {
    id,
    rowStatus,
    validationStatus: rowStatus,
    importReviewKind: "new_transaction",
    importedDescription: `Libellé bancaire ${id}`,
    description: `Suggestion ${id}`,
    classification: { category: "Groceries", tags: ["Carte"] },
  } as ReviewRow;
}

describe("import review decisions", () => {
  it("marks a rejected suggestion as ignored instead of leaving it pending", () => {
    const ignored = ignoreImportReviewRow(row("current"));

    expect(ignored.rowStatus).toBe("proposal_rejected");
    expect(ignored.validationStatus).toBe("proposal_rejected");
    expect(ignored.description).toBe("Libellé bancaire current");
    expect(ignored.classification).toEqual({ category: "", tags: [] });
  });

  it("continues to the next reviewable row and skips confirmed or ignored rows", () => {
    const rows = [
      row("current"),
      row("ignored", "proposal_rejected"),
      row("confirmed", "confirmed_by_user"),
      row("next", "pending_user_confirmation"),
    ];

    expect(findNextImportReviewRowId(rows, "current")).toBe("next");
  });

  it("applies the account selected for an imported transaction", () => {
    const reviewRow = {
      ...row("account-change"),
      accountId: "Compte épargne",
    };
    const transaction = {
      accountId: "Compte courant",
      amountCents: -2500,
      categoryId: "groceries",
      date: "2026-08-02",
      description: "Paiement",
      id: "account-change",
      tags: [],
    };

    const updated = applyReviewRowToTransaction(transaction, reviewRow, [
      {
        archived: false,
        color: "#123456",
        id: "groceries",
        name: "Groceries",
        subcategories: [],
      },
    ]);

    expect(updated.accountId).toBe("Compte épargne");
  });
});
