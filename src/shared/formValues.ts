export function formatAmountInputValue(amountCents: number): string {
  return (amountCents / 100).toFixed(2).replace(".", ",");
}

export function parseAmountInputToCents(value: string): number | undefined {
  const normalizedValue = value
    .replace(/\s/g, "")
    .replace("€", "")
    .replace(",", ".")
    .trim();

  if (!normalizedValue || !/^[+-]?\d+(\.\d+)?$/.test(normalizedValue)) {
    return undefined;
  }

  const parsedValue = Number(normalizedValue);
  return Number.isFinite(parsedValue)
    ? Math.round(parsedValue * 100)
    : undefined;
}
