import { describe, expect, it } from "vitest";
import { buildCustomCategorySummaries } from "../features/graphs/customFieldGraphModel";
import type { BudgetTransaction, CategoryDefinition } from "./budgetModel";

const fuelCategory: CategoryDefinition = {
  archived: false,
  color: "#db7d31",
  customFields: [
    {
      id: "price-per-litre",
      label: "Prix par litre",
      type: "number",
      unit: "€/L",
    },
    { id: "mileage", label: "Kilométrage", type: "number", unit: "km" },
    { id: "station", label: "Station", type: "text" },
  ],
  id: "essence",
  name: "Essence",
  subcategories: [],
};

function fuelTransaction(
  id: string,
  date: string,
  customFields: Record<string, string>,
): BudgetTransaction {
  return {
    accountId: "ING",
    amountCents: -5000,
    categoryId: "essence",
    customFields,
    date,
    description: `Plein ${id}`,
    id,
    tags: [],
  };
}

describe("special category graph summaries", () => {
  it("builds monthly averages and daily points for numeric custom fields", () => {
    const summaries = buildCustomCategorySummaries(
      [
        fuelTransaction("one", "2025-05-03", {
          "price-per-litre": "1,60",
          mileage: "100000",
          station: "Q8",
        }),
        fuelTransaction("two", "2025-05-03", {
          "price-per-litre": "1.80",
          mileage: "100100",
          station: "Shell",
        }),
        fuelTransaction("three", "2025-06-07", {
          "price-per-litre": "1,70",
          mileage: "100500",
          station: "Q8",
        }),
      ],
      [fuelCategory],
      ["essence"],
      ["2025-06", "2025-05"],
    );

    expect(summaries).toHaveLength(1);
    expect(summaries[0].transactionCount).toBe(3);
    expect(summaries[0].fields[0].monthValues).toEqual([
      { displayValue: "1,7", monthKey: "2025-06", valueCount: 1 },
      { displayValue: "1,7", monthKey: "2025-05", valueCount: 2 },
    ]);
    expect(summaries[0].fields[0].dailyPoints).toEqual([
      { date: "2025-05-03", value: 1.7, valueCount: 2 },
      { date: "2025-06-07", value: 1.7, valueCount: 1 },
    ]);
    expect(summaries[0].fields[2].totalDisplayValue).toBe("Q8 (+1)");
    expect(summaries[0].rows).toEqual([
      {
        amountCents: -5000,
        date: "2025-05-03",
        id: "one",
        values: {
          "price-per-litre": "1,60",
          mileage: "100000",
          station: "Q8",
        },
      },
      {
        amountCents: -5000,
        date: "2025-05-03",
        id: "two",
        values: {
          "price-per-litre": "1.80",
          mileage: "100100",
          station: "Shell",
        },
      },
      {
        amountCents: -5000,
        date: "2025-06-07",
        id: "three",
        values: {
          "price-per-litre": "1,70",
          mileage: "100500",
          station: "Q8",
        },
      },
    ]);
  });

  it("stays hidden until a category with custom fields is explicitly selected", () => {
    const transaction = fuelTransaction("one", "2025-05-03", {
      "price-per-litre": "1,60",
    });

    expect(
      buildCustomCategorySummaries(
        [transaction],
        [fuelCategory],
        [],
        ["2025-05"],
      ),
    ).toEqual([]);
  });
});
