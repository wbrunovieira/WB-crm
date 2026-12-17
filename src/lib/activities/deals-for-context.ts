export interface DealOption {
  id: string;
  title: string;
  leadId?: string | null;
  organizationId?: string | null;
  contactId?: string | null;
}

export interface DealContext {
  leadId?: string | null;
  organizationId?: string | null;
  contactIds?: string[];
  /** Deal already chosen — always kept in the list so editing never loses it. */
  selectedDealId?: string | null;
}

/**
 * Deals worth offering for an activity: only those tied to the lead, organization or contacts
 * already picked on the form. With no context picked yet, every deal is offered (the rep may
 * start from the deal). The currently selected deal is always kept.
 */
export function dealsForContext(deals: DealOption[], ctx: DealContext): DealOption[] {
  const contactIds = new Set(ctx.contactIds ?? []);
  const hasContext = !!ctx.leadId || !!ctx.organizationId || contactIds.size > 0;
  if (!hasContext) return deals;

  return deals.filter(
    (d) =>
      d.id === ctx.selectedDealId ||
      (!!ctx.leadId && d.leadId === ctx.leadId) ||
      (!!ctx.organizationId && d.organizationId === ctx.organizationId) ||
      (!!d.contactId && contactIds.has(d.contactId)),
  );
}
