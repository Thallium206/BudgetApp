import { describe, expect, it } from "vitest";
import {
  defaultMonitoringOptions,
  type BudgetTransaction,
  type CategoryDefinition,
} from "../../domain/budgetModel";
import { buildMonthlyMonitoringSummary } from "./monthlyMonitoring";

const categories: CategoryDefinition[] = [
  {
    archived: false,
    color: "#4f8fc9",
    id: "course",
    name: "Course",
    reminderFrequency: "monthly",
    subcategories: [],
  },
  {
    archived: false,
    color: "#5f9f70",
    id: "divers",
    name: "Divers",
    reminderFrequency: "none",
    subcategories: [],
  },
  {
    archived: false,
    color: "#999999",
    id: "transfert",
    name: "Transfert",
    reminderFrequency: "none",
    subcategories: [],
  },
];

function transaction(
  id: string,
  date: string,
  amountCents: number,
  categoryId: string,
  accountId = "Compte",
): BudgetTransaction {
  return {
    accountId,
    amountCents,
    categoryId,
    date,
    description: id,
    id,
    tags: [],
  };
}

describe("monthly monitoring", () => {
  it("keeps signed movements while excluding internal transfers from the monthly balance", () => {
    const transactions = [
      transaction("course-jan", "2027-01-10", -30_000, "course"),
      transaction("revenu-jan", "2027-01-25", 200_000, "divers"),
      transaction("course-fev", "2027-02-05", -20_000, "course"),
      transaction("remboursement-course", "2027-02-08", 5_000, "course"),
      transaction("transfert-sortant", "2027-02-09", -50_000, "transfert"),
      transaction(
        "transfert-entrant",
        "2027-02-09",
        50_000,
        "transfert",
        "Épargne",
      ),
    ];

    const summary = buildMonthlyMonitoringSummary(transactions, categories, {
      allTransactions: transactions,
      availableMonthKeys: ["2027-01", "2027-02"],
      excludeCategoryIds: ["transfert"],
      initialAccountBalances: { Compte: 100_000, Épargne: 0 },
      monitoringOptions: { ...defaultMonitoringOptions, averageMonthCount: 1 },
      referenceDate: new Date(2027, 1, 15),
      selectedAccountIds: ["Compte", "Épargne"],
      selectedMonthKeys: ["2027-02"],
      tagReminderFrequencies: {},
    });

    expect(summary.currentMovementCents).toBe(-15_000);
    expect(summary.averageMovementCents).toBe(170_000);
    expect(summary.regularRows[0]).toMatchObject({
      averageCents: -30_000,
      currentCents: -15_000,
      label: "Course",
    });
    expect(summary.totalBalanceCents).toBe(255_000);
    expect(summary.totalBalanceDeltaCents).toBe(-15_000);
  });

  it("reminds annual movements during the preceding month", () => {
    const annualCategories: CategoryDefinition[] = [
      {
        archived: false,
        color: "#5f9f70",
        id: "taxe",
        name: "Taxe",
        reminderFrequency: "annual",
        subcategories: [],
      },
    ];
    const transactions = [
      {
        ...transaction("Taxe routière", "2026-07-12", -40_000, "taxe"),
        description: "Taxe routière",
      },
    ];

    const summary = buildMonthlyMonitoringSummary(
      transactions,
      annualCategories,
      {
        allTransactions: transactions,
        availableMonthKeys: ["2026-07", "2027-06"],
        initialAccountBalances: {},
        monitoringOptions: defaultMonitoringOptions,
        referenceDate: new Date(2027, 5, 15),
        selectedAccountIds: ["Compte"],
        selectedMonthKeys: ["2027-06"],
        tagReminderFrequencies: {},
      },
    );

    expect(summary.alerts).toEqual([
      expect.objectContaining({
        title: "Taxe à prévoir le 12 juillet 2027",
        tone: "reminder",
      }),
    ]);
  });

  it("uses the configured reminder lead time", () => {
    const annualCategories: CategoryDefinition[] = [
      {
        archived: false,
        color: "#5f9f70",
        id: "taxe",
        name: "Taxe",
        reminderFrequency: "annual",
        subcategories: [],
      },
    ];
    const transactions = [
      {
        ...transaction("taxe", "2026-07-12", -40_000, "taxe"),
        description: "Taxe routière",
      },
    ];

    const summary = buildMonthlyMonitoringSummary(
      transactions,
      annualCategories,
      {
        allTransactions: transactions,
        availableMonthKeys: ["2026-07", "2027-06"],
        initialAccountBalances: {},
        monitoringOptions: {
          ...defaultMonitoringOptions,
          annualReminderLeadDays: 20,
        },
        referenceDate: new Date(2027, 5, 15),
        selectedAccountIds: ["Compte"],
        selectedMonthKeys: ["2027-06"],
        tagReminderFrequencies: {},
      },
    );

    expect(summary.alerts).toEqual([]);
  });

  it("uses a subcategory frequency for the upcoming reminder", () => {
    const categoriesWithReminder: CategoryDefinition[] = [
      {
        archived: false,
        color: "#5f9f70",
        id: "logement",
        name: "Logement",
        reminderFrequency: "none",
        subcategories: [
          {
            archived: false,
            id: "assurance",
            name: "Assurance habitation",
            reminderFrequency: "annual",
          },
        ],
      },
    ];
    const transactions = [
      {
        ...transaction("assurance-2026", "2026-07-12", -24_000, "logement"),
        description: "Prime habitation",
        subcategoryId: "assurance",
      },
    ];

    const summary = buildMonthlyMonitoringSummary(
      transactions,
      categoriesWithReminder,
      {
        allTransactions: transactions,
        availableMonthKeys: ["2026-07", "2027-06"],
        initialAccountBalances: {},
        monitoringOptions: defaultMonitoringOptions,
        referenceDate: new Date(2027, 5, 15),
        selectedAccountIds: ["Compte"],
        selectedMonthKeys: ["2027-06"],
        tagReminderFrequencies: {},
      },
    );

    expect(summary.alerts).toEqual([
      expect.objectContaining({
        title: "Logement · Assurance habitation à prévoir le 12 juillet 2027",
        tone: "reminder",
      }),
    ]);
  });

  it("reminds a weekly subcategory two days before its estimated date", () => {
    const weeklyCategories: CategoryDefinition[] = [
      {
        archived: false,
        color: "#4f8fc9",
        id: "courses",
        name: "Courses",
        reminderFrequency: "none",
        subcategories: [
          {
            archived: false,
            id: "marche",
            name: "Marché",
            reminderFrequency: "weekly",
          },
        ],
      },
    ];
    const transactions = [
      {
        ...transaction("marche", "2027-06-12", -5_000, "courses"),
        description: "Marché du samedi",
        subcategoryId: "marche",
      },
    ];

    const summary = buildMonthlyMonitoringSummary(
      transactions,
      weeklyCategories,
      {
        allTransactions: transactions,
        availableMonthKeys: ["2027-06"],
        initialAccountBalances: {},
        monitoringOptions: defaultMonitoringOptions,
        referenceDate: new Date(2027, 5, 17),
        selectedAccountIds: ["Compte"],
        selectedMonthKeys: ["2027-06"],
        tagReminderFrequencies: {},
      },
    );

    expect(summary.alerts).toEqual([
      expect.objectContaining({
        detail: expect.stringContaining("dans 2 jours"),
        title: "Courses · Marché à prévoir le 19 juin 2027",
        tone: "reminder",
      }),
    ]);
  });
});
