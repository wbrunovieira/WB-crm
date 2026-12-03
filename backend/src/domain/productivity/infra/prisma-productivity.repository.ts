import { REPLY_SUBJECT_PREFIX } from "@/domain/cadences/enterprise/reply-subject";
import { Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { PrismaService } from "@/infra/database/prisma.service";
import { ProductivityRepository } from "../application/repositories/productivity.repository";
import { entityKey, type EntityRef, type ProductivityActivity, type ProductivityMessage } from "../enterprise/productivity-report";

/** GoTo writes the direction into the description (see create-call-activity). */
const INBOUND_CALL_MARK = "Direção: Entrada";

/** Types that mean "I reached out to this record". */
const CONTACT_TYPES = ["call", "whatsapp", "email", "linkedin", "instagram_dm", "physical_visit", "meeting"];

const ENTITY_SELECT = {
  lead: { select: { id: true, businessName: true } },
  organization: { select: { id: true, name: true } },
  partner: { select: { id: true, name: true } },
  contact: {
    select: {
      lead: { select: { id: true, businessName: true } },
      organization: { select: { id: true, name: true } },
      partner: { select: { id: true, name: true } },
    },
  },
} satisfies Prisma.ActivitySelect;

type EntityRow = Prisma.ActivityGetPayload<{ select: typeof ENTITY_SELECT }>;

function toEntity(row: EntityRow | null): EntityRef | null {
  if (!row) return null;
  const lead = row.lead ?? row.contact?.lead;
  if (lead) return { kind: "lead", id: lead.id, name: lead.businessName };
  const org = row.organization ?? row.contact?.organization;
  if (org) return { kind: "organization", id: org.id, name: org.name };
  const partner = row.partner ?? row.contact?.partner;
  return partner ? { kind: "partner", id: partner.id, name: partner.name } : null;
}

@Injectable()
export class PrismaProductivityRepository extends ProductivityRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async findActivities(ownerId: string, start: Date, end: Date): Promise<ProductivityActivity[]> {
    const range = { gte: start, lt: end };
    // A bare due date (midnight UTC) of the first day falls 3h before `start`.
    const dueRange = { gte: new Date(start.getTime() - 3 * 3_600_000), lt: end };
    const rows = await this.prisma.activity.findMany({
      where: {
        ownerId,
        type: { not: "campaign_email" },
        OR: [
          { completed: true, completedAt: range },
          { completed: true, completedAt: null, dueDate: dueRange },
          { completed: true, completedAt: null, dueDate: null, createdAt: range },
          { type: { in: ["meeting", "physical_visit"] }, createdAt: range },
        ],
      },
      select: {
        id: true, type: true, completed: true, completedAt: true, dueDate: true, createdAt: true,
        failedAt: true, skippedAt: true, gotoCallId: true, gotoCallOutcome: true, callContactType: true,
        visitOrigin: true, emailFromAddress: true, emailMessageId: true, description: true, meetingNoShow: true,
        subject: true, cadenceActivity: { select: { id: true } }, partnerCadenceActivity: { select: { id: true } },
        meeting: { select: { isPresential: true } },
        ...ENTITY_SELECT,
      },
    });
    return rows.map((r) => ({
      id: r.id, type: r.type, completed: r.completed, completedAt: r.completedAt, dueDate: r.dueDate,
      createdAt: r.createdAt, failedAt: r.failedAt, skippedAt: r.skippedAt, gotoCallId: r.gotoCallId,
      gotoCallOutcome: r.gotoCallOutcome, callContactType: r.callContactType, visitOrigin: r.visitOrigin,
      emailFromAddress: r.emailFromAddress, emailMessageId: r.emailMessageId, meetingNoShow: r.meetingNoShow,
      isClientReply: r.subject.startsWith(REPLY_SUBJECT_PREFIX), fromCadence: !!(r.cadenceActivity ?? r.partnerCadenceActivity),
      inbound: r.type === "call" && !!r.description?.includes(INBOUND_CALL_MARK), isPresential: r.meeting?.isPresential ?? false, entity: toEntity(r),
    }));
  }

  async findMessages(ownerId: string, start: Date, end: Date): Promise<ProductivityMessage[]> {
    const rows = await this.prisma.whatsAppMessage.findMany({
      where: { ownerId, timestamp: { gte: start, lt: end } },
      select: { fromMe: true, timestamp: true, activityId: true, activity: { select: ENTITY_SELECT } },
    });
    return rows.map((r) => ({ fromMe: r.fromMe, timestamp: r.timestamp, activityId: r.activityId, entity: toEntity(r.activity) }));
  }

  async findContactedBefore(ownerId: string, entities: EntityRef[], before: Date): Promise<string[]> {
    const ids = (kind: EntityRef["kind"]) => entities.filter((e) => e.kind === kind).map((e) => e.id);
    const leadIds = ids("lead");
    const organizationIds = ids("organization");
    const partnerIds = ids("partner");
    if (!entities.length) return [];

    const linkedTo = [{ leadId: { in: leadIds } }, { organizationId: { in: organizationIds } }, { partnerId: { in: partnerIds } }];
    // Only what I did counts: not received e-mails, inbound-only chats or calls I received.
    const rows = await this.prisma.activity.findMany({
      where: {
        ownerId,
        type: { in: CONTACT_TYPES },
        completed: true,
        skippedAt: null,
        failedAt: null,
        meetingNoShow: false,
        emailFromAddress: null,
        NOT: { subject: { startsWith: REPLY_SUBJECT_PREFIX } },
        AND: [
          { OR: [{ completedAt: { lt: before } }, { completedAt: null, dueDate: { lt: before } }, { completedAt: null, dueDate: null, createdAt: { lt: before } }] },
          { OR: [...linkedTo, { contact: { OR: linkedTo } }] },
          { OR: [{ type: { not: "whatsapp" } }, { whatsappMessages: { none: {} } }, { whatsappMessages: { some: { fromMe: true } } }] },
          { OR: [{ type: { not: "call" } }, { description: null }, { NOT: { description: { contains: INBOUND_CALL_MARK } } }] },
        ],
      },
      select: ENTITY_SELECT,
    });
    const found = new Set<string>();
    for (const r of rows) {
      const entity = toEntity(r);
      if (entity) found.add(entityKey(entity));
    }
    return [...found];
  }
}
