import type { TemplateChannel } from "./template-context";
import { findPlaceholders } from "./template-renderer";
import { TEMPLATE_VARIABLES, findVariable, isAvailableIn, normalizeKey, type TemplateVariable } from "./template-variables.catalog";

export interface TemplateValidationResult {
  valid: boolean;
  /** {{keys}} that do not exist in this channel. */
  unknownKeys: string[];
  /** "[Cidade]"-style placeholders that were clearly meant to be variables. */
  bracketPlaceholders: { found: string; suggestion: string }[];
}

const BRACKET = /\[([^[\]\n]{1,40})\]/g;

// Bracket text is matched only against canonical keys and labels ("[Cidade]",
// "[Primeiro nome]") — not aliases, so ordinary text like "[WhatsApp]" or
// "[site]" in a link label is not mistaken for a placeholder.
const BRACKET_NAMES = new Map<string, TemplateVariable>();
for (const v of TEMPLATE_VARIABLES) {
  BRACKET_NAMES.set(normalizeKey(v.key), v);
  BRACKET_NAMES.set(normalizeKey(v.label), v);
}

export function validateTemplateText(text: string, channel: TemplateChannel): TemplateValidationResult {
  const unknownKeys = findPlaceholders(text).filter((key) => {
    const variable = findVariable(key);
    return !variable || !isAvailableIn(variable, channel);
  });

  const bracketPlaceholders: TemplateValidationResult["bracketPlaceholders"] = [];
  for (const m of text.matchAll(BRACKET)) {
    const normalized = normalizeKey(m[1]);
    const variable = BRACKET_NAMES.get(normalized);
    if (variable && isAvailableIn(variable, channel)) {
      bracketPlaceholders.push({ found: m[0], suggestion: `{{${variable.key}}}` });
    }
  }

  return { valid: unknownKeys.length === 0 && bracketPlaceholders.length === 0, unknownKeys, bracketPlaceholders };
}

/** Human-readable (pt-BR) explanation, used as the API error message. */
export function formatValidationErrors(result: TemplateValidationResult): string {
  const parts: string[] = [];
  if (result.bracketPlaceholders.length) {
    parts.push(
      "Variáveis devem usar chaves duplas: " +
        result.bracketPlaceholders.map((b) => `"${b.found}" → use ${b.suggestion}`).join("; "),
    );
  }
  if (result.unknownKeys.length) {
    parts.push(
      "Variáveis desconhecidas: " +
        result.unknownKeys.map((k) => `{{${k}}}`).join(", ") +
        ". Veja a lista em GET /templates/variables",
    );
  }
  return parts.join(". ");
}
