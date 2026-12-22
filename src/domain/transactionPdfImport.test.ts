import { describe, expect, it } from "vitest";
import { parseKeytradePdfRows } from "./transactionPdfImport";

describe("parseKeytradePdfRows", () => {
  it("parses European amounts and joins multiline descriptions", () => {
    const transactions = parseKeytradePdfRows(
      [
        {
          pageNumber: 1,
          text: "22/07/2026 Barbara Brooymans BE09065034084132 Cruise TReC 26/08 11 EUR - 11 EUR",
        },
        { pageNumber: 1, text: "vers : Barbara Brooymans BE09065034084132" },
        {
          pageNumber: 1,
          text: "22/07/2026 GC RE FLORA FR761711882008000001112604 Flora by Ethias 31.58 EUR - 31,58 EUR",
        },
        {
          pageNumber: 1,
          text: "vers : GC RE FLORA FR761711882008000001112604",
        },
        {
          pageNumber: 2,
          text: "02/01/2026 Credit Transfer LU710028294679775200 LING LEUNG + 11 EUR",
        },
        { pageNumber: 2, text: "de : LING LEUNG LU710028294679775200" },
      ],
      "Transactions.pdf",
      "Keytrade",
    );

    expect(transactions).toHaveLength(3);
    expect(transactions[0]).toMatchObject({
      accountId: "Keytrade",
      amountCents: -1100,
      date: "2026-07-22",
      originalBankLabel: expect.stringContaining("Barbara Brooymans"),
    });
    expect(transactions[0].description).toContain("vers : Barbara Brooymans");
    expect(transactions[1].amountCents).toBe(-3158);
    expect(transactions[2]).toMatchObject({
      amountCents: 1100,
      date: "2026-01-02",
      sourceSheet: "Page 2",
    });
  });
});
