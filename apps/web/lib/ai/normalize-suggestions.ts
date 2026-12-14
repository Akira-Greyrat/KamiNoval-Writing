import { AiResponseError } from "./errors";
import type { SuggestionValue } from "./types";

const MAX_SUGGESTIONS = 3;

function cleanLine(value: string): string {
  return value
    .trim()
    .replace(/^[-*•]\s*/u, "")
    .replace(/^\d+[\).\-\s]+/u, "")
    .replace(/^["'“”‘’]+|["'“”‘’]+$/gu, "")
    .trim();
}

function splitSuggestions(text: string): string[] {
  const numberedMatches = text.match(/(?:^|\n)\s*\d+[\).\-\s]+[^\n]+/gu);

  if (numberedMatches && numberedMatches.length > 0) {
    return numberedMatches.map((entry) => cleanLine(entry));
  }

  return text
    .split(/\n+/u)
    .map((entry) => cleanLine(entry))
    .filter(Boolean);
}

export function normalizeSuggestionText(text: string): SuggestionValue[] {
  const normalized = text.trim();

  if (!normalized) {
    throw new AiResponseError("Generated response was empty.");
  }

  const uniqueSuggestions = Array.from(
    new Set(splitSuggestions(normalized).filter((entry) => entry.length > 0)),
  ).slice(0, MAX_SUGGESTIONS);

  if (uniqueSuggestions.length === 0) {
    throw new AiResponseError("No valid suggestions were returned.");
  }

  return uniqueSuggestions.map((value) => ({ value }));
}
