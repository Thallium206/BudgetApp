import { describe, expect, it } from "vitest";
import {
  confirmReviewDraft,
  createReviewDraft,
  findClassificationCandidates,
  findClassificationSuggestion,
  recordConfirmedClassification,
  type ClassificationMemoryEntry,
  type ImportedTransactionDraft,
} from "./transactionSimilarity";

const exampleClinicMemory: ClassificationMemoryEntry = {
  id: "confirmed-example-clinic",
  accountId: "checking",
  amountCents: -6500,
  description: "CABINET EXAMPLE CLINIC SAMPLETOWN",
  beneficiary: "Example Clinic",
  classification: {
    category: "Santé",
    subcategory: "Médecin",
    normalizedBeneficiary: "Example Clinic",
    tags: ["Medical"],
  },
  confirmationCount: 4,
  confirmedAt: "2026-06-12T10:00:00.000Z",
};

describe("findClassificationSuggestion", () => {
  it("prefills classification data from a similar previously confirmed transaction", () => {
    const draft: ImportedTransactionDraft = {
      id: "new-example-clinic",
      accountId: "checking",
      amountCents: -6400,
      description: "PAIEMENT EXAMPLE CLINIC",
    };

    const suggestion = findClassificationSuggestion(draft, [
      exampleClinicMemory,
    ]);

    expect(suggestion).toBeDefined();
    expect(suggestion?.classification).toEqual({
      category: "Santé",
      subcategory: "Médecin",
      normalizedBeneficiary: "Example Clinic",
      tags: ["Medical"],
      note: undefined,
    });
    expect(suggestion?.confidence).toBeGreaterThanOrEqual(0.72);
    expect(suggestion?.requiresUserConfirmation).toBe(true);
    expect(suggestion?.canPersistWithoutConfirmation).toBe(false);
    expect(suggestion?.reasons).toContain("Meme compte");
  });

  it("does not suggest a classification when the amount sign differs", () => {
    const draft: ImportedTransactionDraft = {
      id: "refund-example-clinic",
      accountId: "checking",
      amountCents: 6500,
      description: "REMBOURSEMENT EXAMPLE CLINIC",
    };

    expect(
      findClassificationSuggestion(draft, [exampleClinicMemory]),
    ).toBeUndefined();
  });

  it("treats an identical amount and date as a very strong match", () => {
    const candidates = findClassificationCandidates(
      {
        id: "same-amount-and-date",
        accountId: "checking",
        amountCents: -6500,
        date: "2026-07-15",
        description: "LIBELLE IMPORT TRES DIFFERENT",
      },
      [
        {
          ...exampleClinicMemory,
          date: "2026-07-15",
          description: "ANCIEN LIBELLE SANS MOT COMMUN",
        },
      ],
      { minimumConfidence: 0.05 },
    );

    expect(candidates[0].confidence).toBeGreaterThanOrEqual(0.97);
    expect(candidates[0].reasons).toContain(
      "Montant et date identiques — correspondance très forte",
    );
    expect(
      candidates[0].components.find((component) => component.key === "amount")
        ?.weight,
    ).toBe(0.32);
    expect(
      candidates[0].components.find(
        (component) => component.key === "date_frequency",
      )?.weight,
    ).toBe(0.28);
  });

  it("uses explicit recurring references as a high-confidence signal", () => {
    const memory: ClassificationMemoryEntry = {
      id: "confirmed-example-telecom",
      accountId: "checking",
      amountCents: -4899,
      description: "DOMICILIATION EXAMPLE TELECOM ABONNEMENT REF REF-1001",
      beneficiary: "Example Telecom",
      recurringReference: "REF-1001",
      classification: {
        category: "Abonnements",
        subcategory: "Télécom",
        normalizedBeneficiary: "Example Telecom",
        tags: ["Internet", "Récurrent"],
        note: "Facture mensuelle maison",
      },
      reusableFields: { note: true },
      confirmationCount: 6,
      confirmedAt: "2026-07-01T10:00:00.000Z",
    };
    const draft: ImportedTransactionDraft = {
      id: "new-example-telecom",
      accountId: "checking",
      amountCents: -4899,
      description: "SEPA EXAMPLE TELECOM ABONNEMENT REF REF-1001",
      recurringReference: "REF-1001",
    };

    const suggestion = findClassificationSuggestion(draft, [memory]);

    expect(suggestion?.classification.note).toBe("Facture mensuelle maison");
    expect(suggestion?.confidence).toBeGreaterThanOrEqual(0.9);
    expect(suggestion?.reasons).toContain("Reference recurrente identique");
  });

  it("does not prefill variable custom field values unless they are explicitly reusable", () => {
    const memory: ClassificationMemoryEntry = {
      id: "confirmed-fuel",
      accountId: "checking",
      amountCents: -5890,
      description: "CARTE EXAMPLE FUEL SAMPLETOWN",
      beneficiary: "Example Fuel",
      classification: {
        category: "Essence",
        subcategory: "Carburant",
        normalizedBeneficiary: "Example Fuel",
        tags: ["Voiture"],
        customFields: {
          "prix-litre": "1.72",
          "litres-plein": "34.2",
          kilometrage: "84200",
        },
      },
      reusableFields: { customFieldIds: [] },
      confirmationCount: 4,
      confirmedAt: "2026-07-01T10:00:00.000Z",
    };
    const draft: ImportedTransactionDraft = {
      id: "new-fuel",
      accountId: "checking",
      amountCents: -6040,
      description: "PAIEMENT EXAMPLE FUEL SAMPLETOWN",
    };

    const suggestion = findClassificationSuggestion(draft, [memory]);

    expect(suggestion?.classification.category).toBe("Essence");
    expect(suggestion?.classification.customFields).toBeUndefined();
  });

  it("increases confidence when the same exact classification was confirmed repeatedly", () => {
    const draft: ImportedTransactionDraft = {
      id: "new-example-grocery",
      accountId: "checking",
      amountCents: -8274,
      description: "PAIEMENT EXAMPLE GROCERY SAMPLETOWN",
    };

    const singleConfirmation = findClassificationSuggestion(
      draft,
      [
        {
          ...exampleClinicMemory,
          id: "single-example-grocery",
          description: "CARTE EXAMPLE GROCERY SAMPLETOWN",
          beneficiary: "Example Grocery",
          amountCents: -8274,
          classification: {
            category: "Courses",
            subcategory: "Alimentation",
            normalizedBeneficiary: "Example Grocery",
            tags: ["Maison"],
          },
          confirmationCount: 1,
        },
      ],
      { confidenceThreshold: 0.5 },
    );

    const repeatedConfirmation = findClassificationSuggestion(
      draft,
      [
        {
          ...exampleClinicMemory,
          id: "repeated-example-grocery",
          description: "CARTE EXAMPLE GROCERY SAMPLETOWN",
          beneficiary: "Example Grocery",
          amountCents: -8274,
          classification: {
            category: "Courses",
            subcategory: "Alimentation",
            normalizedBeneficiary: "Example Grocery",
            tags: ["Maison"],
          },
          confirmationCount: 8,
        },
      ],
      { confidenceThreshold: 0.5 },
    );

    expect(repeatedConfirmation?.confidence).toBeGreaterThan(
      singleConfirmation?.confidence ?? 0,
    );
  });

  it("leaves uncertain transactions without a proposal", () => {
    const draft: ImportedTransactionDraft = {
      id: "unknown",
      accountId: "savings",
      amountCents: -3299,
      description: "ACHAT BOUTIQUE SANS LIEN",
    };

    expect(
      findClassificationSuggestion(draft, [exampleClinicMemory]),
    ).toBeUndefined();
  });

  it("returns the strongest low-confidence candidates for manual comparison", () => {
    const draft: ImportedTransactionDraft = {
      id: "manual-comparison",
      accountId: "checking",
      amountCents: -6600,
      description: "PAIEMENT CLINIC SAMPLETOWN",
    };
    const weakerMemory: ClassificationMemoryEntry = {
      ...exampleClinicMemory,
      id: "weaker-candidate",
      amountCents: -12000,
      description: "AUTRE CLINIC",
      confirmationCount: 1,
    };

    const candidates = findClassificationCandidates(
      draft,
      [weakerMemory, exampleClinicMemory],
      { limit: 2, minimumConfidence: 0.05 },
    );

    expect(candidates).toHaveLength(2);
    expect(candidates[0].confidence).toBeGreaterThanOrEqual(
      candidates[1].confidence,
    );
    expect(candidates.map((candidate) => candidate.matchedEntryId)).toContain(
      "weaker-candidate",
    );
  });

  it.each([
    {
      draftDate: "2026-07-21",
      entryDate: "2025-07-21",
      reason: "Même échéance annuelle",
      score: 1,
    },
    {
      draftDate: "2026-08-21",
      entryDate: "2026-07-21",
      reason: "Même jour du mois",
      score: 0.98,
    },
    {
      draftDate: "2026-07-28",
      entryDate: "2026-07-21",
      reason: "Même jour de la semaine",
      score: 0.88,
    },
  ])(
    "scores recurring calendar pattern: $reason",
    ({ draftDate, entryDate, reason, score }) => {
      const candidates = findClassificationCandidates(
        {
          id: "dated-import",
          accountId: "checking",
          amountCents: -6500,
          date: draftDate,
          description: "CABINET EXAMPLE CLINIC",
        },
        [{ ...exampleClinicMemory, date: entryDate }],
        { minimumConfidence: 0.35 },
      );

      expect(candidates[0].reasons).toContain(reason);
      expect(
        candidates[0].components.find(
          (component) => component.key === "date_frequency",
        )?.score,
      ).toBe(score);
    },
  );
});

describe("review flow", () => {
  it("creates a non-persisted review draft that still requires user confirmation", () => {
    const draft: ImportedTransactionDraft = {
      id: "new-example-clinic",
      accountId: "checking",
      amountCents: -6400,
      description: "PAIEMENT EXAMPLE CLINIC",
    };
    const suggestion = findClassificationSuggestion(draft, [
      exampleClinicMemory,
    ]);

    const reviewDraft = createReviewDraft(draft, suggestion);

    expect(reviewDraft.classification.category).toBe("Santé");
    expect(reviewDraft.validationStatus).toBe("pending_user_confirmation");
    expect(reviewDraft.isPersisted).toBe(false);
  });

  it("refuses to mark an imported transaction as ready to save without explicit user confirmation", () => {
    const reviewDraft = createReviewDraft(
      {
        id: "new-example-clinic",
        accountId: "checking",
        amountCents: -6400,
        description: "PAIEMENT EXAMPLE CLINIC",
      },
      findClassificationSuggestion(
        {
          id: "new-example-clinic",
          accountId: "checking",
          amountCents: -6400,
          description: "PAIEMENT EXAMPLE CLINIC",
        },
        [exampleClinicMemory],
      ),
    );

    expect(() =>
      confirmReviewDraft(reviewDraft, { confirmedByUser: false }),
    ).toThrow("validation utilisateur");
  });

  it("reinforces the matched memory entry after explicit user confirmation", () => {
    const draft: ImportedTransactionDraft = {
      id: "new-example-clinic",
      accountId: "checking",
      amountCents: -6400,
      description: "PAIEMENT EXAMPLE CLINIC",
    };
    const reviewDraft = createReviewDraft(
      draft,
      findClassificationSuggestion(draft, [exampleClinicMemory]),
    );
    const confirmed = confirmReviewDraft(reviewDraft, {
      confirmedByUser: true,
      confirmedAt: "2026-07-19T20:30:00.000Z",
    });

    const learning = recordConfirmedClassification(confirmed, [
      exampleClinicMemory,
    ]);

    expect(learning.action).toBe("reinforced");
    expect(learning.learnedEntry.id).toBe(exampleClinicMemory.id);
    expect(learning.learnedEntry.confirmationCount).toBe(5);
    expect(learning.learnedEntry.confirmedAt).toBe("2026-07-19T20:30:00.000Z");
    expect(exampleClinicMemory.confirmationCount).toBe(4);
  });

  it("creates a new memory entry when the user confirms a corrected classification", () => {
    const reviewDraft = createReviewDraft({
      id: "unknown-medical",
      accountId: "checking",
      amountCents: -4300,
      description: "PAIEMENT THERAPIST SAMPLETOWN",
    });
    const correctedReviewDraft = {
      ...reviewDraft,
      classification: {
        category: "Santé",
        subcategory: "Kinésithérapie",
        normalizedBeneficiary: "Therapist Sampletown",
        tags: ["Rééducation"],
      },
    };
    const confirmed = confirmReviewDraft(correctedReviewDraft, {
      confirmedByUser: true,
      confirmedAt: "2026-07-19T20:35:00.000Z",
    });

    const learning = recordConfirmedClassification(
      confirmed,
      [exampleClinicMemory],
      {
        idFactory: () => "mem-therapist-sampletown",
      },
    );

    expect(learning.action).toBe("created");
    expect(learning.memoryEntries).toHaveLength(2);
    expect(learning.learnedEntry).toMatchObject({
      id: "mem-therapist-sampletown",
      accountId: "checking",
      amountCents: -4300,
      confirmationCount: 1,
      beneficiary: "Therapist Sampletown",
    });
  });

  it("stores custom tracking fields on explicit confirmation", () => {
    const reviewDraft = createReviewDraft({
      id: "fuel-tracking",
      accountId: "checking",
      amountCents: -6040,
      description: "PAIEMENT EXAMPLE FUEL SAMPLETOWN",
    });
    const confirmed = confirmReviewDraft(
      {
        ...reviewDraft,
        classification: {
          category: "Essence",
          subcategory: "Carburant",
          normalizedBeneficiary: "Example Fuel",
          tags: ["Voiture"],
          customFields: {
            "prix-litre": "1.74",
            "litres-plein": "34.7",
            kilometrage: "84620",
          },
        },
      },
      {
        confirmedByUser: true,
        confirmedAt: "2026-07-19T20:38:00.000Z",
      },
    );

    const learning = recordConfirmedClassification(confirmed, [], {
      idFactory: () => "mem-fuel-tracking",
    });

    expect(learning.learnedEntry.classification.customFields).toEqual({
      "prix-litre": "1.74",
      "litres-plein": "34.7",
      kilometrage: "84620",
    });
  });

  it("uses learned confirmations to increase future confidence", () => {
    const draft: ImportedTransactionDraft = {
      id: "new-example-clinic",
      accountId: "checking",
      amountCents: -6400,
      description: "PAIEMENT EXAMPLE CLINIC",
    };
    const initialSuggestion = findClassificationSuggestion(draft, [
      exampleClinicMemory,
    ]);
    const confirmed = confirmReviewDraft(
      createReviewDraft(draft, initialSuggestion),
      {
        confirmedByUser: true,
        confirmedAt: "2026-07-19T20:40:00.000Z",
      },
    );

    const learning = recordConfirmedClassification(confirmed, [
      exampleClinicMemory,
    ]);
    const nextSuggestion = findClassificationSuggestion(
      {
        id: "next-example-clinic",
        accountId: "checking",
        amountCents: -6500,
        description: "CARTE EXAMPLE CLINIC",
      },
      learning.memoryEntries,
    );

    expect(nextSuggestion?.confidence).toBeGreaterThan(
      initialSuggestion?.confidence ?? 0,
    );
    expect(nextSuggestion?.reasons).toContain(
      "Classement deja confirme 5 fois",
    );
  });
});
