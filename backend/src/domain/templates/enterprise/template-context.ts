/**
 * Normalized data a template is rendered against.
 *
 * Every source (lead, lead contact, contact, organization, partner, campaign
 * recipient) is mapped into this one shape, so the variable catalog never has
 * to know where a value came from. Adding a new source = one new mapper.
 */
export interface TemplateContext {
  /** The person the message is addressed to. */
  recipient: {
    name?: string | null;
    email?: string | null;
    phone?: string | null;
    role?: string | null;
  };
  /** The company/office the recipient belongs to. */
  company: {
    name?: string | null;
    city?: string | null;
    state?: string | null;
    neighborhood?: string | null;
    address?: string | null;
    segment?: string | null;
    website?: string | null;
    rating?: number | null;
    reviewsCount?: number | null;
  };
  /** The CRM user sending the message. */
  sender: {
    name?: string | null;
    email?: string | null;
  };
  /** Links only some channels provide (e.g. campaign unsubscribe link). */
  links?: {
    unsubscribe?: string | null;
  };
  /** "Now", injected so rendering is deterministic in tests. */
  now: Date;
  /** Free-form values that override the catalog (e.g. campaign customVars). */
  custom?: Record<string, string>;
}

export type TemplateChannel = "whatsapp" | "email" | "campaign";

export type TemplateEntityType = "lead" | "contact" | "organization" | "partner";

export interface TemplateEntityRef {
  type: TemplateEntityType;
  id: string;
  /** Only for type "lead": address a specific LeadContact instead of the primary one. */
  leadContactId?: string;
}
