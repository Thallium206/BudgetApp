const BANK_PREFIX_WORDS = new Set([
  "achat",
  "bancontact",
  "bank",
  "be",
  "carte",
  "cb",
  "domiciliation",
  "en",
  "line",
  "mastercard",
  "online",
  "operation",
  "paiement",
  "payconiq",
  "pos",
  "sepa",
  "terminal",
  "transaction",
  "virement",
  "visa",
  "web",
]);

const LABEL_STOP_WORDS = new Set(["le", "la", "les", "de", "du", "des", "d", "a", "au", "aux"]);

export function removeDiacritics(value: string): string {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "");
}

export function normalizeLabel(value: string): string {
  return tokenize(value, { removeBankWords: false }).join(" ");
}

export function normalizeDescription(value: string): string {
  return tokenize(value, { removeBankWords: true }).join(" ");
}

export function tokenize(
  value: string,
  options: { removeBankWords: boolean } = { removeBankWords: true },
): string[] {
  const normalized = removeDiacritics(value)
    .toLowerCase()
    .replace(/\b[a-z]{2}\d{2}[a-z0-9]{8,}\b/g, " ")
    .replace(/\b\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?\b/g, " ")
    .replace(/\b\d{4,}\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

  if (!normalized) {
    return [];
  }

  return normalized
    .split(/\s+/)
    .filter((token) => token.length > 1)
    .filter((token) => !LABEL_STOP_WORDS.has(token))
    .filter((token) => !options.removeBankWords || !BANK_PREFIX_WORDS.has(token));
}

export function extractExplicitReferences(value: string): string[] {
  const text = removeDiacritics(value).toLowerCase();
  const references = new Set<string>();
  const patterns = [
    /\b(?:ref|reference|communication|mandat|abo|abonnement|client|customer)\s*[:#-]?\s*([a-z0-9-]{4,})\b/g,
    /\b(?:facture|invoice)\s*[:#-]?\s*([a-z0-9-]{4,})\b/g,
  ];

  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      if (match[1]) {
        references.add(match[1].replace(/[^a-z0-9]+/g, ""));
      }
    }
  }

  return [...references].filter((reference) => reference.length >= 4);
}

export function tokenDiceSimilarity(left: string, right: string): number {
  const leftTokens = new Set(tokenize(left));
  const rightTokens = new Set(tokenize(right));

  if (leftTokens.size === 0 || rightTokens.size === 0) {
    return 0;
  }

  let intersection = 0;
  for (const token of leftTokens) {
    if (rightTokens.has(token)) {
      intersection += 1;
    }
  }

  const dice = (2 * intersection) / (leftTokens.size + rightTokens.size);
  const subset = intersection / Math.min(leftTokens.size, rightTokens.size);
  return Math.max(dice, subset * 0.9);
}

export function containsAllTokens(source: string, expected: string): boolean {
  const sourceTokens = new Set(tokenize(source));
  const expectedTokens = tokenize(expected, { removeBankWords: false });
  return expectedTokens.length > 0 && expectedTokens.every((token) => sourceTokens.has(token));
}

