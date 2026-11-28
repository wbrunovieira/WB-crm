import { Injectable } from "@nestjs/common";
import { PrismaService } from "@/infra/database/prisma.service";
import {
  TemplateContextRepository,
  type EntityTemplateData,
} from "../application/repositories/template-context.repository";
import type { TemplateContext, TemplateEntityRef, TemplateEntityType } from "../enterprise/template-context";
import { displayName, looksLikeCompany } from "../enterprise/name-rules";

interface PersonRow {
  name: string;
  email: string | null;
  phone: string | null;
  whatsapp: string | null;
  role: string | null;
}

const PERSON_SELECT = { name: true, email: true, phone: true, whatsapp: true, role: true } as const;

function fromPerson(p: PersonRow): EntityTemplateData["recipient"] {
  return { name: p.name, email: p.email, phone: p.whatsapp ?? p.phone, role: p.role };
}

/**
 * When there is no contact person, the company name is used as the recipient
 * name ONLY if it reads like a person ("Bruna Oliveira | Advogada"). For
 * "Silva & Associados" the name stays empty, so {{nome}} is reported as
 * missing instead of producing "Olá, Dr. Silva & Associados".
 */
function personFromCompanyName(companyName: string): string | null {
  return looksLikeCompany(companyName) ? null : displayName(companyName) || null;
}

@Injectable()
export class PrismaTemplateContextRepository extends TemplateContextRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async loadSender(userId: string): Promise<TemplateContext["sender"]> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { name: true, email: true } });
    return { name: user?.name ?? null, email: user?.email ?? null };
  }

  async loadEntity(ref: TemplateEntityRef, requesterId: string, requesterRole: string): Promise<EntityTemplateData | null> {
    switch (ref.type) {
      case "lead":
        return this.loadLead(ref, requesterId, requesterRole);
      case "contact":
        return this.loadContact(ref.id, requesterId, requesterRole);
      case "organization":
        return this.loadOrganization(ref.id, requesterId, requesterRole);
      case "partner":
        return this.loadPartner(ref.id, requesterId, requesterRole);
      default:
        return null;
    }
  }

  // Same rule as the entities' own GET endpoints: admin, owner, or shared.
  private async canAccess(type: TemplateEntityType, id: string, ownerId: string, requesterId: string, role: string): Promise<boolean> {
    if (role === "admin" || ownerId === requesterId) return true;
    const shared = await this.prisma.sharedEntity.findFirst({
      where: { entityType: type, entityId: id, sharedWithUserId: requesterId },
      select: { id: true },
    });
    return !!shared;
  }

  private async loadLead(ref: TemplateEntityRef, requesterId: string, role: string): Promise<EntityTemplateData | null> {
    const lead = await this.prisma.lead.findUnique({
      where: { id: ref.id },
      select: {
        ownerId: true, businessName: true, email: true, phone: true, whatsapp: true,
        city: true, state: true, vicinity: true, address: true, segment: true, website: true,
        rating: true, userRatingsTotal: true,
        leadContacts: { select: { id: true, isPrimary: true, isActive: true, ...PERSON_SELECT } },
      },
    });
    if (!lead || !(await this.canAccess("lead", ref.id, lead.ownerId, requesterId, role))) return null;

    // Specific contact > primary active contact > the only active contact > the lead itself.
    // A requested contact that is not on this lead yields NO person data, so
    // {{nome}} shows as missing instead of silently greeting someone else.
    const active = lead.leadContacts.filter((c) => c.isActive);
    const person = ref.leadContactId
      ? lead.leadContacts.find((c) => c.id === ref.leadContactId)
      : active.find((c) => c.isPrimary) ?? (active.length === 1 ? active[0] : undefined);

    const recipient = person
      ? fromPerson(person)
      : ref.leadContactId
        ? {}
        : {
          name: personFromCompanyName(lead.businessName),
          email: lead.email,
          phone: lead.whatsapp ?? lead.phone,
          role: null,
        };

    return {
      recipient,
      company: {
        name: lead.businessName,
        city: lead.city,
        state: lead.state,
        neighborhood: lead.vicinity,
        address: lead.address,
        segment: lead.segment,
        website: lead.website,
        rating: lead.rating,
        reviewsCount: lead.userRatingsTotal,
      },
    };
  }

  private async loadContact(id: string, requesterId: string, role: string): Promise<EntityTemplateData | null> {
    const contact = await this.prisma.contact.findUnique({
      where: { id },
      select: {
        ownerId: true, ...PERSON_SELECT,
        organization: {
          select: {
            name: true, city: true, state: true, vicinity: true, streetAddress: true, segment: true,
            website: true, rating: true, userRatingsTotal: true,
          },
        },
        lead: {
          select: {
            businessName: true, city: true, state: true, vicinity: true, address: true, segment: true,
            website: true, rating: true, userRatingsTotal: true,
          },
        },
        partner: { select: { name: true, city: true, state: true, streetAddress: true, website: true } },
      },
    });
    if (!contact || !(await this.canAccess("contact", id, contact.ownerId, requesterId, role))) return null;

    const { organization: org, lead, partner } = contact;
    const company: EntityTemplateData["company"] = org
      ? {
          name: org.name, city: org.city, state: org.state, neighborhood: org.vicinity, address: org.streetAddress,
          segment: org.segment, website: org.website, rating: org.rating, reviewsCount: org.userRatingsTotal,
        }
      : lead
        ? {
            name: lead.businessName, city: lead.city, state: lead.state, neighborhood: lead.vicinity, address: lead.address,
            segment: lead.segment, website: lead.website, rating: lead.rating, reviewsCount: lead.userRatingsTotal,
          }
        : partner
          ? { name: partner.name, city: partner.city, state: partner.state, address: partner.streetAddress, website: partner.website }
          : {};

    return { recipient: fromPerson(contact), company };
  }

  private async loadOrganization(id: string, requesterId: string, role: string): Promise<EntityTemplateData | null> {
    const org = await this.prisma.organization.findUnique({
      where: { id },
      select: {
        ownerId: true, name: true, email: true, phone: true, whatsapp: true,
        city: true, state: true, vicinity: true, streetAddress: true, segment: true, website: true,
        rating: true, userRatingsTotal: true,
        contacts: { where: { isPrimary: true }, take: 1, select: PERSON_SELECT },
      },
    });
    if (!org || !(await this.canAccess("organization", id, org.ownerId, requesterId, role))) return null;

    const person = org.contacts[0];
    return {
      recipient: person
        ? fromPerson(person)
        : { name: personFromCompanyName(org.name), email: org.email, phone: org.whatsapp ?? org.phone, role: null },
      company: {
        name: org.name, city: org.city, state: org.state, neighborhood: org.vicinity, address: org.streetAddress,
        segment: org.segment, website: org.website, rating: org.rating, reviewsCount: org.userRatingsTotal,
      },
    };
  }

  private async loadPartner(id: string, requesterId: string, role: string): Promise<EntityTemplateData | null> {
    const partner = await this.prisma.partner.findUnique({
      where: { id },
      select: {
        ownerId: true, name: true, email: true, phone: true, whatsapp: true,
        city: true, state: true, streetAddress: true, website: true,
        contacts: { where: { isPrimary: true }, take: 1, select: PERSON_SELECT },
      },
    });
    if (!partner || !(await this.canAccess("partner", id, partner.ownerId, requesterId, role))) return null;

    const person = partner.contacts[0];
    return {
      recipient: person
        ? fromPerson(person)
        : { name: personFromCompanyName(partner.name), email: partner.email, phone: partner.whatsapp ?? partner.phone, role: null },
      company: { name: partner.name, city: partner.city, state: partner.state, address: partner.streetAddress, website: partner.website },
    };
  }
}
