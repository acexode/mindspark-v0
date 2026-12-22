/**
 * What an online model costs, in US dollars per million tokens, from each provider's public price list.
 * Used only to estimate spend for limits and the operator's usage report: the provider's own bill is the truth.
 * Update a row when a price changes; a model not listed is priced at UNKNOWN_PRICE, deliberately on the high side,
 * so a new model can only make the limits stricter, never looser.
 */
export interface ModelPrice {
  inputPerMillion: number;
  outputPerMillion: number;
}

export const MODEL_PRICES: Readonly<Record<string, ModelPrice>> = {
  // OpenAI (checked December 2026)
  "gpt-4o-mini": { inputPerMillion: 0.15, outputPerMillion: 0.6 },
  "gpt-4.1-mini": { inputPerMillion: 0.4, outputPerMillion: 1.6 },
  "gpt-4.1-nano": { inputPerMillion: 0.1, outputPerMillion: 0.4 },
  "gpt-5.6-luna": { inputPerMillion: 0.2, outputPerMillion: 1.2 },
  "gpt-5.6-terra": { inputPerMillion: 2, outputPerMillion: 12 },
  "gpt-4o": { inputPerMillion: 2.5, outputPerMillion: 10 },
  // The OpenAI-compatible "cloud" provider's usual models
  "llama-3.3-70b-versatile": { inputPerMillion: 0.59, outputPerMillion: 0.79 },
  "llama-3.1-8b-instant": { inputPerMillion: 0.05, outputPerMillion: 0.08 },
  "gemini-2.0-flash": { inputPerMillion: 0.1, outputPerMillion: 0.4 },
};

export const UNKNOWN_PRICE: ModelPrice = { inputPerMillion: 1, outputPerMillion: 3 };

/** A dated variant ("gpt-4o-mini-2024-07-18") or a vendor prefix ("openai/gpt-4o-mini") uses its base model's price. */
export function priceFor(modelId: string): ModelPrice {
  const id = modelId.trim().toLowerCase().replace(/^.*\//, "");
  if (MODEL_PRICES[id]) return MODEL_PRICES[id];
  const base = Object.keys(MODEL_PRICES)
    .filter((name) => id.startsWith(`${name}-`))
    .sort((a, b) => b.length - a.length)[0];
  return base ? MODEL_PRICES[base] : UNKNOWN_PRICE;
}

/** Estimated cost in millionths of a dollar (whole numbers add up without rounding drift). */
export function costMicros(modelId: string, inputTokens: number, outputTokens: number): number {
  const price = priceFor(modelId);
  return Math.round(safe(inputTokens) * price.inputPerMillion + safe(outputTokens) * price.outputPerMillion);
}

const safe = (n: number) => (Number.isFinite(n) && n > 0 ? n : 0);

export const microsToUsd = (micros: number) => micros / 1_000_000;
export const usdToMicros = (usd: number) => Math.round(usd * 1_000_000);

/** "$0.0123" for small sums, "$12.40" for large ones. */
export function formatUsd(micros: number): string {
  const usd = microsToUsd(micros);
  return `$${usd >= 1 ? usd.toFixed(2) : usd.toFixed(4)}`;
}

/**
 * Rough tokens for text a provider did not count (some OpenAI-compatible servers send no usage when streaming):
 * about four characters a token for English.
 */
export const estimateTokens = (chars: number) => Math.ceil(safe(chars) / 4);
