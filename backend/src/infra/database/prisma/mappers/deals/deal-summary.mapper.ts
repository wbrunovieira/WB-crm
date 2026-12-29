import type { Prisma } from "@prisma/client";
import type { DealNextActivity, DealSummary } from "@/domain/deals/enterprise/read-models/deal-read-models";

/**
 * Prisma include that loads only the next pending activity of each deal
 * (earliest due date first, undated ones last). "Pending" means not completed,
 * not failed and not skipped, the same rule the activities page uses.
 */
export const NEXT_ACTIVITY_INCLUDE: Prisma.Deal$activitiesArgs = {
  where: { completed: false, failedAt: null, skippedAt: null },
  orderBy: [{ dueDate: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }],
  take: 1,
  select: { id: true, subject: true, type: true, dueDate: true },
};

type NextActivityRow = { id: string; subject: string; type: string; dueDate: Date | null };

/** Row shape returned by `deal.findMany` with the list include. */
export interface DealSummaryRow extends Omit<DealSummary, "nextActivity"> {
  activities?: NextActivityRow[];
}

export class DealSummaryMapper {
  static toNextActivity(rows: NextActivityRow[] | undefined): DealNextActivity | null {
    const a = rows?.[0];
    return a ? { id: a.id, subject: a.subject, type: a.type, dueDate: a.dueDate } : null;
  }

  static toSummary(r: DealSummaryRow): DealSummary {
    return {
      id: r.id,
      ownerId: r.ownerId,
      title: r.title,
      description: r.description,
      value: r.value,
      currency: r.currency,
      status: r.status,
      closedAt: r.closedAt,
      stageId: r.stageId,
      contactId: r.contactId,
      organizationId: r.organizationId,
      leadId: r.leadId,
      partnerId: r.partnerId,
      referredByPartnerId: r.referredByPartnerId,
      expectedCloseDate: r.expectedCloseDate,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      owner: r.owner,
      stage: r.stage,
      contact: r.contact,
      organization: r.organization,
      lead: r.lead,
      partner: r.partner,
      referredByPartner: r.referredByPartner,
      _count: r._count,
      nextActivity: DealSummaryMapper.toNextActivity(r.activities),
    };
  }
}
