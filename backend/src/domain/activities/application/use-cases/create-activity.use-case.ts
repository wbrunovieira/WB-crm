import { Injectable } from "@nestjs/common";
import { left, right, type Either } from "@/core/either";
import { ActivitiesRepository } from "../repositories/activities.repository";
import { Activity } from "../../enterprise/entities/activity";
import { ActivitySubject } from "../../enterprise/value-objects/activity-subject.vo";
import { ActivityType } from "../../enterprise/value-objects/activity-type.vo";
import { VisitOrigin, acceptsVisitOrigin } from "../../enterprise/value-objects/visit-origin.vo";

export interface CreateActivityInput {
  ownerId: string;
  type: string;
  subject: string;
  description?: string;
  dueDate?: Date;
  completed?: boolean;
  completedAt?: Date;
  dealId?: string;
  contactIds?: string[]; // array — converted to JSON + primary
  leadContactIds?: string[]; // array — converted to JSON
  leadId?: string;
  organizationId?: string;
  partnerId?: string;
  callContactType?: string;
  meetingNoShow?: boolean;
  visitOrigin?: string | null;
  remindAt?: Date;
  scheduledSendAt?: Date;
  // Campaign email fields
  emailCampaignSendId?: string;
  emailCampaignId?: string;
  // Email-specific fields
  emailMessageId?: string;
  emailThreadId?: string;
  emailSubject?: string;
  emailTrackingToken?: string;
}

type Output = Either<Error, { activity: Activity }>;

@Injectable()
export class CreateActivityUseCase {
  constructor(private readonly activities: ActivitiesRepository) {}

  async execute(input: CreateActivityInput): Promise<Output> {
    // Normalizes legacy codes ("visit" → "physical_visit") and rejects unknown types, so
    // every screen that filters by type sees the record.
    const typeResult = ActivityType.create(input.type);
    if (typeResult.isLeft()) return left(typeResult.value);
    const subjectResult = ActivitySubject.create(input.subject);
    if (subjectResult.isLeft()) return left(subjectResult.value);

    // App builds from before the origin field still register spot visits with this subject.
    const spotVisit = typeResult.value.value === "physical_visit" && input.subject?.startsWith("Visita porta a porta");
    let visitOrigin: string | undefined = !input.visitOrigin && spotVisit ? "door_to_door" : undefined;
    if (input.visitOrigin && acceptsVisitOrigin(typeResult.value.value)) {
      const originResult = VisitOrigin.create(input.visitOrigin);
      if (originResult.isLeft()) return left(originResult.value);
      visitOrigin = originResult.value.value;
    }

    const contactIds = input.contactIds && input.contactIds.length > 0
      ? input.contactIds
      : [];

    const activity = Activity.create({
      ownerId: input.ownerId,
      type: typeResult.value.value,
      subject: subjectResult.value.value,
      description: input.description,
      dueDate: input.dueDate,
      completed: input.completed ?? false,
      completedAt: input.completedAt,
      remindAt: input.remindAt,
      scheduledSendAt: input.scheduledSendAt,
      meetingNoShow: input.meetingNoShow ?? false,
      visitOrigin,
      emailReplied: false,
      emailOpenCount: 0,
      emailLinkClickCount: 0,
      dealId: input.dealId,
      contactId: contactIds[0] ?? undefined, // primary contact
      contactIds: contactIds.length > 0 ? JSON.stringify(contactIds) : undefined,
      leadContactIds: input.leadContactIds && input.leadContactIds.length > 0
        ? JSON.stringify(input.leadContactIds)
        : undefined,
      leadId: input.leadId,
      organizationId: input.organizationId,
      partnerId: input.partnerId,
      callContactType: input.callContactType,
      emailCampaignSendId: input.emailCampaignSendId,
      emailCampaignId: input.emailCampaignId,
      emailMessageId: input.emailMessageId,
      emailThreadId: input.emailThreadId,
      emailSubject: input.emailSubject,
      emailTrackingToken: input.emailTrackingToken,
    });

    await this.activities.save(activity);
    return right({ activity });
  }
}
