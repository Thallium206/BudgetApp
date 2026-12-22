import {
  analyzeCsvImport,
  inspectCsvImport,
  type CsvColumnMapping,
} from "./transactionCsvImport";

describe("CSV transaction import", () => {
  it("parses the supplied Belgian bank CSV format", async () => {
    const csv = [
      "\uFEFFExtrait;Date;Date valeur;IBAN;Description;Montant;Devise",
      "2026/0007/0039;22/07/2026;22/07/2026;BE90650834084132;Barbara Brooymans BE90650834084132 Cruise TReC 26/08 11 EUR;-11,00;EUR",
      "2026/0007/0038;22/07/2026;22/07/2026;FR7617118820080000001112604;GC RE FLORA FR7617118820080000001112604 Flora by Ethias 31.58 EUR;-31,58;EUR",
      '2026/0007/0037;21/07/2026;21/07/2026;-;"Commerce; avec séparateur";+1.234,56;EUR',
    ].join("\r\n");

    const analysis = await analyzeCsvImport(
      new TextEncoder().encode(csv),
      "Transactions.csv",
      "Keytrade",
    );

    expect(analysis.transactions).toHaveLength(3);
    expect(analysis.transactions[0]).toMatchObject({
      accountId: "Keytrade",
      amountCents: -1100,
      bankReference: "2026/0007/0039",
      date: "2026-07-22",
      originalBankLabel: expect.stringContaining("Barbara Brooymans"),
      sourceSheet: "CSV",
    });
    expect(analysis.transactions[1].amountCents).toBe(-3158);
    expect(analysis.transactions[2]).toMatchObject({
      amountCents: 123456,
      description: "Commerce; avec séparateur",
      date: "2026-07-21",
    });
    expect(analysis.initialBalanceProposals).toEqual([
      expect.objectContaining({
        accountId: "Keytrade",
        confidence: "fallback",
      }),
    ]);
  });

  it("supports an explicit account column and ISO dates", async () => {
    const csv = [
      "Date,Compte,Description,Montant",
      '2026-07-22,ING,"Libellé, avec virgule",-12.34',
    ].join("\n");

    const analysis = await analyzeCsvImport(
      new TextEncoder().encode(csv),
      "generic.csv",
      "Compte par défaut",
    );

    expect(analysis.transactions[0]).toMatchObject({
      accountId: "ING",
      amountCents: -1234,
      date: "2026-07-22",
      description: "Libellé, avec virgule",
    });
  });

  it("keeps short Belgian dates on the intended calendar day", async () => {
    const csv = [
      "Date;Description;Montant;Compte",
      "01-07-26;Salaire juillet;2.305,70 €;Keytrade",
    ].join("\n");

    const analysis = await analyzeCsvImport(
      new TextEncoder().encode(csv),
      "budget.csv",
      "Keytrade",
    );

    expect(analysis.transactions[0]).toMatchObject({
      amountCents: 230570,
      date: "2026-07-01",
      description: "Salaire juillet",
    });
  });

  it("proposes a mapping for the supplied ING CSV headers", () => {
    const csv = [
      "Numéro de compte;Nom du compte;Compte contrepartie;Numéro de mouvement;Date comptable;Date valeur;Montant;Devise;Libellés;Détails du mouvement;Message",
      "BE96363249800605;Compte courant;;42;28/07/2026;28/07/2026;-12,45;EUR;Paiement carte;;",
    ].join("\r\n");

    const inspection = inspectCsvImport(new TextEncoder().encode(csv));

    expect(inspection.delimiter).toBe(";");
    expect(inspection.mapping).toEqual({
      accountIndex: 0,
      amountIndex: 6,
      categoryIndex: undefined,
      dateIndex: 4,
      descriptionIndex: 8,
      referenceIndex: 3,
    });
    expect(inspection.sampleRows[0][8]).toBe("Paiement carte");
  });

  it("uses the mapping confirmed by the user", async () => {
    const csv = [
      "Quand;Texte court;Texte complet;Valeur",
      "28/07/2026;IGNORER;Libellé choisi;-19,99",
    ].join("\n");
    const mapping: CsvColumnMapping = {
      amountIndex: 3,
      dateIndex: 0,
      descriptionIndex: 2,
    };

    const analysis = await analyzeCsvImport(
      new TextEncoder().encode(csv),
      "manuel.csv",
      "Compte principal",
      mapping,
    );

    expect(analysis.transactions[0]).toMatchObject({
      accountId: "Compte principal",
      amountCents: -1999,
      date: "2026-07-28",
      description: "Libellé choisi",
    });
  });
});
