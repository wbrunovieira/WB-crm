import {
  ActivitiesRepository,
  type ActivityFilters,
  type ActivityWithNames,
} from "@/domain/activities/application/repositories/activities.repository";
import type { Activity } from "@/domain/activities/enterprise/entities/activity";
import type { ActivitySummary, ActivityDetail } from "@/domain/activities/enterprise/read-models/activity-read-models";

export class InMemoryActivitiesRepository extends ActivitiesRepository {
  public items: Activity[] = [];
  public whatsAppDriveIds: Map<string, string[]> = new Map();

  async findMany(requesterId: string, requesterRole: string, filters: ActivityFilters = {}): Promise<ActivitySummary[]> {
    let results = this.items;

    if (requesterRole !== "admin") {
      results = results.filter((a) => a.ownerId === requesterId);
    }

    if (filters.type) results = results.filter((a) => a.type === filters.type);
    if (filters.completed !== undefined) results = results.filter((a) => a.completed === filters.completed);
    if (filters.dealId) results = results.filter((a) => a.dealId === filters.dealId || (a.additionalDealIds ?? "").includes(filters.dealId!));
    if (filters.contactId) results = results.filter((a) => a.contactId === filters.contactId);
    if (filters.leadId) results = results.filter((a) => a.leadId === filters.leadId);
    if (filters.outcome === "failed") results = results.filter((a) => !!a.failedAt);
    if (filters.outcome === "skipped") results = results.filter((a) => !!a.skippedAt);

    return results.map((a) => ({
      id: a.id.toString(),
      ownerId: a.ownerId,
      type: a.type,
      subject: a.subject,
      description: a.description ?? null,
      dueDate: a.dueDate ?? null,
      remindAt: a.remindAt ?? null,
      remindedAt: a.remindedAt ?? null,
      scheduledSendAt: a.scheduledSendAt ?? null,
      completed: a.completed,
      completedAt: a.completedAt ?? null,
      failedAt: a.failedAt ?? null,
      failReason: a.failReason ?? null,
      skippedAt: a.skippedAt ?? null,
      skipReason: a.skipReason ?? null,
      dealId: a.dealId ?? null,
      additionalDealIds: a.additionalDealIds ?? null,
      contactId: a.contactId ?? null,
      contactIds: a.contactIds ?? null,
      leadContactIds: a.leadContactIds ?? null,
      leadId: a.leadId ?? null,
      partnerId: a.partnerId ?? null,
      callContactType: a.callContactType ?? null,
      meetingNoShow: a.meetingNoShow,
      visitOrigin: a.visitOrigin ?? null,
      photoKey: a.photoKey ?? null,
      gotoCallId: null,
      gotoCallOutcome: null,
      gotoDuration: null,
      gotoTranscriptText: null,
      emailThreadId: null,
      emailSubject: null,
      emailFromAddress: null,
      emailFromName: null,
      emailReplied: a.emailReplied,
      emailOpenCount: a.emailOpenCount,
      emailOpenedAt: null,
      emailLinkClickCount: a.emailLinkClickCount,
      emailLinkClickedAt: null,
      createdAt: a.createdAt,
      updatedAt: a.updatedAt,
      owner: null,
      deal: null,
      contact: null,
      lead: null,
      partner: null,
      organization: null,
      cadenceActivity: null,
    }));
  }

  async findById(id: string, requesterId: string, requesterRole: string): Promise<ActivityDetail | null> {
    const activity = this.items.find((a) => a.id.toString() === id);
    if (!activity) return null;
    if (requesterRole !== "admin" && activity.ownerId !== requesterId) return null;

    return {
      id: activity.id.toString(),
      ownerId: activity.ownerId,
      type: activity.type,
      subject: activity.subject,
      description: activity.description ?? null,
      dueDate: activity.dueDate ?? null,
      remindAt: activity.remindAt ?? null,
      remindedAt: activity.remindedAt ?? null,
      scheduledSendAt: activity.scheduledSendAt ?? null,
      completed: activity.completed,
      completedAt: activity.completedAt ?? null,
      failedAt: activity.failedAt ?? null,
      failReason: activity.failReason ?? null,
      skippedAt: activity.skippedAt ?? null,
      skipReason: activity.skipReason ?? null,
      dealId: activity.dealId ?? null,
      additionalDealIds: activity.additionalDealIds ?? null,
      contactId: activity.contactId ?? null,
      contactIds: activity.contactIds ?? null,
      leadContactIds: activity.leadContactIds ?? null,
      leadId: activity.leadId ?? null,
      partnerId: activity.partnerId ?? null,
      callContactType: activity.callContactType ?? null,
      meetingNoShow: activity.meetingNoShow,
      visitOrigin: activity.visitOrigin ?? null,
      photoKey: activity.photoKey ?? null,
      gotoCallId: null,
      gotoRecordingId: null,
      gotoRecordingDriveId: null,
      gotoRecordingUrl: null,
      gotoRecordingUrl2: null,
      gotoTranscriptionJobId: null,
      gotoTranscriptionJobId2: null,
      gotoTranscriptText: null,
      gotoCallOutcome: null,
      gotoDuration: null,
      emailMessageId: null,
      emailThreadId: null,
      emailSubject: null,
      emailFromAddress: null,
      emailFromName: null,
      emailReplied: activity.emailReplied,
      emailTrackingToken: null,
      emailOpenCount: activity.emailOpenCount,
      emailOpenedAt: null,
      emailLastOpenedAt: null,
      emailLinkClickCount: activity.emailLinkClickCount,
      emailLinkClickedAt: null,
      emailLastLinkClickedAt: null,
      createdAt: activity.createdAt,
      updatedAt: activity.updatedAt,
      owner: null,
      deal: null,
      contact: null,
      lead: null,
      partner: null,
      organization: null,
      cadenceActivity: null,
      contacts: [],
      whatsappMessages: [],
    };
  }

  async findByIdRaw(id: string): Promise<Activity | null> {
    return this.items.find((a) => a.id.toString() === id) ?? null;
  }

  async findFirst(where: { gotoCallId?: string }): Promise<Activity | null> {
    if (where.gotoCallId) {
      return this.items.find((a) => a.gotoCallId === where.gotoCallId) ?? null;
    }
    return null;
  }

  async findDueReminders(now: Date): Promise<Activity[]> {
    return this.items.filter(
      (a) => a.remindAt != null && a.remindAt <= now && a.remindedAt == null && !a.completed,
    );
  }

  async markAsReminded(activityId: string, remindedAt: Date): Promise<void> {
    const activity = this.items.find((a) => a.id.toString() === activityId);
    if (activity) activity.update({ remindedAt });
  }

  async save(activity: Activity): Promise<void> {
    const idx = this.items.findIndex((a) => a.id.equals(activity.id));
    if (idx >= 0) this.items[idx] = activity;
    else this.items.push(activity);
  }

  async delete(id: string): Promise<void> {
    this.items = this.items.filter((a) => a.id.toString() !== id);
  }

  async markThreadReplied(_threadId: string): Promise<void> {}

  async findByIdForTranscription(id: string): Promise<ActivityWithNames | null> {
    const activity = this.items.find((a) => a.id.toString() === id);
    if (!activity) return null;
    return { activity, ownerName: "Agente", clientName: "Cliente" };
  }

  async findByTranscriptionJobId(jobId: string): Promise<Activity | null> {
    return this.items.find((a) => a.gotoTranscriptionJobId === jobId || a.gotoTranscriptionJobId2 === jobId) ?? null;
  }

  async findWhatsAppDriveIds(activityId: string): Promise<string[]> {
    return this.whatsAppDriveIds.get(activityId) ?? [];
  }

  async updateEmailOpenStats(trackingToken: string, openedAt: Date): Promise<void> {
    for (const a of this.items) {
      if (a.emailTrackingToken === trackingToken) {
        a.update({
          emailOpenCount: a.emailOpenCount + 1,
          emailOpenedAt: a.emailOpenedAt ?? openedAt,
        });
      }
    }
  }

  async updateEmailClickStats(trackingToken: string, clickedAt: Date): Promise<void> {
    for (const a of this.items) {
      if (a.emailTrackingToken === trackingToken) {
        a.update({
          emailLinkClickCount: a.emailLinkClickCount + 1,
          emailLinkClickedAt: a.emailLinkClickedAt ?? clickedAt,
        });
      }
    }
  }

  async findAnsweredCallsMissingRecordingId(since: Date): Promise<Activity[]> {
    return this.items.filter(
      (a) => a.gotoCallId !== null && a.gotoRecordingId === null && a.completedAt !== null && a.completedAt! >= since,
    );
  }

  async findByCampaignSendId(sendId: string): Promise<Activity | null> {
    return this.items.find((a) => a.emailCampaignSendId === sendId) ?? null;
  }
  async findOutboundEmailByThreadId(threadId: string, ownerId: string): Promise<Activity[]> {
    return this.items.filter(
      (a) => a.type === "email" && a.emailThreadId === threadId && a.ownerId === ownerId && !a.emailFromAddress,
    );
  }
  async findAnalysisContext(): Promise<null> { return null; }
}
