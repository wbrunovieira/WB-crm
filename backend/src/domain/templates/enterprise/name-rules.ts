/**
 * Rules for turning stored names into something you can write after "Olá,".
 *
 * Google Business names often carry a tagline ("Bruna Oliveira | Advogada
 * Criminalista"), and people's names may carry an honorific ("Dra. Bruna").
 */

// Separators that start a tagline: "|" anywhere, or a dash surrounded by spaces
// (so "Ana-Maria" is preserved).
const TAGLINE_SEPARATOR = /\s*\|\s*|\s+[-–—]\s+/;

const HONORIFIC = /^(dr|dra|dr\(a\)|sr|sra|srta|prof|profa|eng|enga|arq|adv)\.?$/i;

// Words that indicate the name is a company/office, not a person.
const COMPANY_WORDS = new Set([
  "advocacia", "advogados", "associados", "escritorio", "sociedade", "ltda",
  "eireli", "epp", "s/a", "s.a", "s.a.", "clinica", "consultoria", "servicos",
  "comercio", "industria", "grupo", "agencia", "loja", "studio", "estudio",
  "instituto", "empresa", "assessoria", "juridico", "juridica", "contabilidade",
  "imobiliaria", "construtora", "distribuidora", "restaurante",
]);

function stripAccents(value: string): string {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "");
}

/** Name without the tagline: "Bruna Oliveira | Advogada" → "Bruna Oliveira". */
export function displayName(raw: string | null | undefined): string {
  if (!raw) return "";
  return raw.split(TAGLINE_SEPARATOR)[0].trim();
}

/** First name without honorifics: "Dra. Bruna Oliveira" → "Bruna". */
export function firstName(raw: string | null | undefined): string {
  const tokens = displayName(raw).split(/\s+/).filter(Boolean);
  const first = tokens.find((t) => !HONORIFIC.test(t));
  return first ?? "";
}

/** True when the name reads like a company ("Silva & Associados"), not a person. */
export function looksLikeCompany(raw: string | null | undefined): boolean {
  const name = displayName(raw);
  if (!name) return false;
  if (name.includes("&")) return true;
  return stripAccents(name.toLowerCase())
    .split(/\s+/)
    .some((token) => COMPANY_WORDS.has(token));
}
