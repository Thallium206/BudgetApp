const euroFormatter = new Intl.NumberFormat("fr-BE", {
  style: "currency",
  currency: "EUR",
  signDisplay: "always",
});

const compactEuroFormatter = new Intl.NumberFormat("fr-BE", {
  currency: "EUR",
  maximumFractionDigits: 0,
  signDisplay: "exceptZero",
  style: "currency",
});

const percentFormatter = new Intl.NumberFormat("fr-BE", {
  maximumFractionDigits: 1,
  style: "percent",
});

export function formatDate(date: string): string {
  const parsedDate = new Date(`${date}T00:00:00`);
  if (Number.isNaN(parsedDate.getTime())) {
    return date;
  }

  return new Intl.DateTimeFormat("fr-BE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(parsedDate);
}

export function formatShortMonthLabel(monthKey: string): string {
  const [year, month] = monthKey.split("-").map(Number);
  if (!year || !month) {
    return monthKey;
  }

  return new Intl.DateTimeFormat("fr-BE", {
    month: "short",
    year: "2-digit",
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

export function formatAmount(amountCents: number): string {
  return euroFormatter.format(amountCents / 100);
}

export function formatCompactAmount(amountCents: number): string {
  return compactEuroFormatter.format(amountCents / 100);
}

export function formatSignedAmount(amountCents: number): string {
  return euroFormatter.format(amountCents / 100);
}

export function formatNumber(value: number): string {
  return value.toLocaleString("fr-BE");
}

export function pluralize(
  count: number,
  singular: string,
  plural = `${singular}s`,
): string {
  return Math.abs(count) === 1 ? singular : plural;
}

export function formatCount(
  count: number,
  singular: string,
  plural = `${singular}s`,
): string {
  return `${formatNumber(count)} ${pluralize(count, singular, plural)}`;
}

export function formatPercent(value: number): string {
  return percentFormatter.format(value);
}

export function getSignedAmountToneClass(amountCents: number): string {
  if (amountCents > 0) {
    return "is-positive";
  }
  if (amountCents < 0) {
    return "is-negative";
  }
  return "is-zero";
}
