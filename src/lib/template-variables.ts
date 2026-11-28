import { apiFetch } from "@/lib/api-client";

/**
 * Client side of the template variable system. The catalog and the rendering
 * live in the backend (domain/templates) — this file only calls it, so there is
 * a single source of truth for which {{variables}} exist.
 */

export type TemplateChannel = "whatsapp" | "email" | "campaign";

export interface TemplateVariableInfo {
  key: string;
  placeholder: string;
  aliases: string[];
  label: string;
  description: string;
  group: string;
  example: string;
}

export interface RenderedTemplate {
  text: string;
  /** Known variables the record has no value for (still shown as {{key}}). */
  missing: string[];
  /** Keys that do not exist in the catalog. */
  unknown: string[];
}

/** Which record the template is rendered against. The most specific id wins. */
export interface TemplateTarget {
  leadId?: string;
  leadContactId?: string;
  contactId?: string;
  organizationId?: string;
  partnerId?: string;
}

const PLACEHOLDER = /\{\{\s*([^{}]+?)\s*\}\}/g;

/** {{placeholders}} still present in a text (as written, without repeats). */
export function findUnresolvedPlaceholders(text: string): string[] {
  const found: string[] = [];
  const re = new RegExp(PLACEHOLDER.source, "g");
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const placeholder = `{{${m[1].trim()}}}`;
    if (!found.includes(placeholder)) found.push(placeholder);
  }
  return found;
}

export function hasTarget(target: TemplateTarget): boolean {
  return !!(target.leadId || target.contactId || target.organizationId || target.partnerId);
}

export function fetchTemplateVariables(token: string, channel?: TemplateChannel) {
  const qs = channel ? `?channel=${channel}` : "";
  return apiFetch<TemplateVariableInfo[]>(`/templates/variables${qs}`, token);
}

export interface RenderOptions extends TemplateTarget {
  sample?: boolean;
  /** Restrict to this channel's variables (others are reported as unknown). */
  channel?: TemplateChannel;
  /** "html" escapes the substituted values — use for HTML e-mail bodies. */
  format?: "text" | "html";
  /** Used only when the record has no value. */
  fallback?: Record<string, string | undefined>;
  /** Always win over the record (e.g. the real "to" address). */
  overrides?: Record<string, string>;
  /** The person actually addressed, when the caller knows better than the record (e-mail replies). */
  recipientName?: string;
}

export async function renderTemplates(token: string, texts: string[], options: RenderOptions = {}): Promise<RenderedTemplate[]> {
  const { results } = await apiFetch<{ results: RenderedTemplate[] }>("/templates/render", token, {
    method: "POST",
    body: JSON.stringify({ texts, ...options }),
  });
  return results;
}
