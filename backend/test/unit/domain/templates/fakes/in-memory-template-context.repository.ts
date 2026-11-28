import { TemplateContextRepository, type EntityTemplateData } from "@/domain/templates/application/repositories/template-context.repository";
import type { TemplateContext, TemplateEntityRef } from "@/domain/templates/enterprise/template-context";

interface StoredEntity {
  ref: TemplateEntityRef;
  ownerId: string;
  data: EntityTemplateData;
}

export class InMemoryTemplateContextRepository extends TemplateContextRepository {
  entities: StoredEntity[] = [];
  senders = new Map<string, TemplateContext["sender"]>();

  async loadEntity(ref: TemplateEntityRef, requesterId: string, requesterRole: string): Promise<EntityTemplateData | null> {
    const found = this.entities.find((e) => e.ref.type === ref.type && e.ref.id === ref.id);
    if (!found) return null;
    if (requesterRole !== "admin" && found.ownerId !== requesterId) return null;
    return found.data;
  }

  async loadSender(userId: string): Promise<TemplateContext["sender"]> {
    return this.senders.get(userId) ?? {};
  }
}
