import type { TemplateContext, TemplateEntityRef } from "../../enterprise/template-context";

export type EntityTemplateData = Pick<TemplateContext, "recipient" | "company">;

/**
 * Port: loads the data a template is rendered against.
 * Implementations MUST apply the same access rule as the entity's own
 * endpoints (owner, shared with the requester, or admin) and return null
 * when the entity does not exist or the requester cannot see it.
 */
export abstract class TemplateContextRepository {
  abstract loadEntity(
    ref: TemplateEntityRef,
    requesterId: string,
    requesterRole: string,
  ): Promise<EntityTemplateData | null>;

  abstract loadSender(userId: string): Promise<TemplateContext["sender"]>;
}
