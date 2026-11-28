import type { TemplateChannel, TemplateContext } from "./template-context";
import { findVariable, isAvailableIn, normalizeKey } from "./template-variables.catalog";

const PLACEHOLDER = /\{\{\s*([^{}]+?)\s*\}\}/g;

export interface RenderOptions {
  /**
   * What to do with a known variable that has no value:
   * - "keep" (default): leave "{{key}}" in the text so a human notices it.
   * - "empty": replace with "" (unattended sends, e.g. campaigns).
   */
  onMissing?: "keep" | "empty";
  /** Values used only when the context does not resolve the variable. */
  fallback?: Record<string, string | null | undefined>;
  /** HTML-escape every substituted value (for HTML bodies — record data is untrusted). */
  escapeHtml?: boolean;
  /** When set, variables not available in this channel are treated as unknown. */
  channel?: TemplateChannel;
}

export interface RenderResult {
  text: string;
  /** Known variables that had no value (canonical keys). */
  missing: string[];
  /** Keys that are not in the catalog nor in ctx.custom. */
  unknown: string[];
}

const HTML_ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => HTML_ESCAPES[c]);
}

function normalizedRecord(values?: Record<string, string | null | undefined>): Map<string, string> {
  const map = new Map<string, string>();
  for (const [k, v] of Object.entries(values ?? {})) {
    if (v != null) map.set(normalizeKey(k), v);
  }
  return map;
}

/** Replaces every {{key}} in `text` using the variable catalog. Pure. */
export function renderTemplate(text: string, ctx: TemplateContext, opts: RenderOptions = {}): RenderResult {
  const onMissing = opts.onMissing ?? "keep";
  const custom = normalizedRecord(ctx.custom);
  const fallback = normalizedRecord(opts.fallback);
  const missing = new Set<string>();
  const unknown = new Set<string>();

  const emit = (value: string) => (opts.escapeHtml ? escapeHtml(value) : value);

  const out = text.replace(PLACEHOLDER, (match, rawKey: string) => {
    const key = normalizeKey(rawKey);
    if (custom.has(key)) return emit(custom.get(key)!);

    const found = findVariable(key);
    const variable = found && (!opts.channel || isAvailableIn(found, opts.channel)) ? found : undefined;
    if (!variable) {
      if (fallback.has(key)) return emit(fallback.get(key)!);
      unknown.add(key);
      return match;
    }

    const value = variable.resolve(ctx)?.trim() || fallback.get(normalizeKey(variable.key))?.trim() || fallback.get(key)?.trim();
    if (value) return emit(value);

    missing.add(variable.key);
    return onMissing === "empty" ? "" : `{{${variable.key}}}`;
  });

  return { text: out, missing: [...missing], unknown: [...unknown] };
}

/** Normalized keys of every {{placeholder}} in the text, in order, without repeats. */
export function findPlaceholders(text: string): string[] {
  const keys = new Set<string>();
  for (const m of text.matchAll(PLACEHOLDER)) keys.add(normalizeKey(m[1]));
  return [...keys];
}
