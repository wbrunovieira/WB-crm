import { Injectable } from "@nestjs/common";
import { PrismaService } from "@/infra/database/prisma.service";
import {
  MeetingsRepository,
  MeetingRecord,
  MeetingFilters,
  MeetingTranscriptionRecord,
  EndMeetingData,
  SaveRecordingData,
  SaveUploadedRecordingData,
  CreateMeetingData,
  UpdateMeetingData,
  MeetAnalysisContext,
} from "../application/repositories/meetings.repository";
import { UniqueEntityID } from "@/core/unique-entity-id";

@Injectable()
export class PrismaMeetingsRepository extends MeetingsRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async findScheduled(): Promise<MeetingRecord[]> {
    const rows = await this.prisma.meeting.findMany({
      where: { status: "scheduled" },
      select: {
        id: true, title: true, googleEventId: true, startAt: true, endAt: true,
        actualStartAt: true, actualEndAt: true, status: true, activityId: true,
        nativeTranscriptUrl: true, recordingDriveId: true, isPresential: true,
      },
    });
    return rows.map(this.toDomain);
  }

  async findScheduledWithRsvpData(): Promise<Array<{ id: string; googleEventId: string; attendeeEmails: string }>> {
    const rows = await this.prisma.meeting.findMany({
      where: { status: "scheduled", googleEventId: { not: null } },
      select: { id: true, googleEventId: true, attendeeEmails: true },
    });
    return rows.map((r) => ({ id: r.id, googleEventId: r.googleEventId!, attendeeEmails: r.attendeeEmails }));
  }

  async findEndedPendingRecording(since: Date): Promise<MeetingRecord[]> {
    const rows = await this.prisma.meeting.findMany({
      where: {
        status: "ended",
        recordingDriveId: null,
        googleEventId: { not: null },
        actualEndAt: { gt: since },
      },
      select: {
        id: true, title: true, googleEventId: true, startAt: true, endAt: true,
        actualStartAt: true, actualEndAt: true, status: true, activityId: true,
        nativeTranscriptUrl: true, recordingDriveId: true, isPresential: true,
      },
    });
    return rows.map(this.toDomain);
  }

  async findPendingTranscriptions(): Promise<MeetingTranscriptionRecord[]> {
    const rows = await this.prisma.meeting.findMany({
      where: { transcriptionJobId: { not: null }, transcriptText: null },
      select: { id: true, transcriptionJobId: true },
    });
    return rows.map((r) => ({ id: r.id, transcriptionJobId: r.transcriptionJobId! }));
  }

  async markAsEnded(id: string, data: EndMeetingData): Promise<void> {
    await this.prisma.meeting.update({
      where: { id },
      data: {
        status: "ended",
        actualEndAt: data.actualEndAt,
        ...(data.actualStartAt ? { actualStartAt: data.actualStartAt } : {}),
        ...(data.attendeeEmails ? { attendeeEmails: data.attendeeEmails } : {}),
      },
    });
  }

  async saveRecordingData(id: string, data: SaveRecordingData): Promise<void> {
    await this.prisma.meeting.update({
      where: { id },
      data: {
        ...(data.recordingDriveId !== undefined ? { recordingDriveId: data.recordingDriveId } : {}),
        ...(data.recordingUrl !== undefined ? { recordingUrl: data.recordingUrl } : {}),
        ...(data.recordingMovedAt !== undefined ? { recordingMovedAt: data.recordingMovedAt } : {}),
        ...(data.nativeTranscriptUrl !== undefined ? { nativeTranscriptUrl: data.nativeTranscriptUrl } : {}),
        ...(data.meetingSummary !== undefined ? { meetingSummary: data.meetingSummary } : {}),
        ...(data.transcriptText !== undefined ? { transcriptText: data.transcriptText } : {}),
        ...(data.transcribedAt !== undefined ? { transcribedAt: data.transcribedAt } : {}),
        ...(data.transcriptionJobId !== undefined ? { transcriptionJobId: data.transcriptionJobId } : {}),
      },
    });
  }

  async saveTranscription(id: string, text: string): Promise<void> {
    await this.prisma.meeting.update({
      where: { id },
      data: { transcriptText: text, transcribedAt: new Date(), transcriptionJobId: null },
    });
  }

  async clearTranscriptionJob(id: string): Promise<void> {
    await this.prisma.meeting.update({
      where: { id },
      data: { transcriptionJobId: null },
    });
  }

  async completeActivity(activityId: string, at: Date): Promise<void> {
    await this.prisma.activity.update({
      where: { id: activityId },
      data: { completed: true, completedAt: at },
    });
  }

  async skipActivity(activityId: string, reason: string): Promise<void> {
    await this.prisma.activity.update({
      where: { id: activityId },
      data: { skippedAt: new Date(), skipReason: reason },
    });
  }

  async updateActivitySchedule(activityId: string, data: { dueDate?: Date; subject?: string }): Promise<void> {
    const update: Record<string, unknown> = {};
    if (data.dueDate) update.dueDate = data.dueDate;
    if (data.subject) update.subject = data.subject;
    if (Object.keys(update).length > 0) {
      await this.prisma.activity.update({ where: { id: activityId }, data: update });
    }
  }

  async findById(id: string): Promise<MeetingRecord | null> {
    const row = await this.prisma.meeting.findUnique({ where: { id } });
    return row ? this.toDomain(row as any) : null;
  }

  async findByOwner(ownerId: string, filters: MeetingFilters = {}): Promise<MeetingRecord[]> {
    const rows = await this.prisma.meeting.findMany({
      where: {
        ownerId,
        ...(filters.leadId && { leadId: filters.leadId }),
        ...(filters.dealId && { dealId: filters.dealId }),
        ...(filters.organizationId && { organizationId: filters.organizationId }),
        ...(filters.contactId && { contactId: filters.contactId }),
        ...(filters.partnerId && { partnerId: filters.partnerId }),
      },
      include: {
        activity: { select: { id: true, completed: true, completedAt: true } },
      },
      orderBy: { startAt: "desc" },
    });
    return rows.map(r => this.toDomain(r as any));
  }

  async titleExistsByOwner(ownerId: string, title: string, excludeId?: string): Promise<boolean> {
    const count = await this.prisma.meeting.count({
      where: {
        ownerId,
        title: { equals: title, mode: "insensitive" },
        ...(excludeId && { id: { not: excludeId } }),
      },
    });
    return count > 0;
  }

  async updateSummary(id: string, summary: string | null): Promise<void> {
    await this.prisma.meeting.update({
      where: { id },
      data: { meetingSummary: summary },
    });
  }

  async create(data: CreateMeetingData): Promise<MeetingRecord> {
    const meetingId = new UniqueEntityID().toString();

    if (data.createActivity) {
      const activityId = new UniqueEntityID().toString();
      await this.prisma.$transaction(async (tx) => {
        await tx.activity.create({
          data: {
            id: activityId,
            type: "meeting",
            visitOrigin: data.visitOrigin,
            subject: `Reunião: ${data.title}`,
            description: data.description,
            dueDate: data.startAt,
            completed: false,
            emailReplied: false,
            emailOpenCount: 0,
            emailLinkClickCount: 0,
            meetingNoShow: false,
            leadId: data.leadId,
            organizationId: data.organizationId,
            contactId: data.contactId,
            dealId: data.dealId,
            partnerId: data.partnerId,
            ownerId: data.ownerId,
          },
        });
        await tx.meeting.create({
          data: {
            id: meetingId,
            title: data.title,
            startAt: data.startAt,
            endAt: data.endAt,
            attendeeEmails: JSON.stringify(data.attendeeEmails),
            organizerEmail: data.organizerEmail,
            googleEventId: data.googleEventId,
            meetLink: data.meetLink,
            leadId: data.leadId,
            contactId: data.contactId,
            organizationId: data.organizationId,
            dealId: data.dealId,
            partnerId: data.partnerId,
            ownerId: data.ownerId,
            activityId,
            isPresential: data.isPresential ?? false,
            location: data.location,
            confirmationMethod: data.confirmationMethod,
          },
        });
      });
      const row = await this.prisma.meeting.findUniqueOrThrow({ where: { id: meetingId } });
      return this.toDomain(row as any);
    }

    const row = await this.prisma.meeting.create({
      data: {
        id: meetingId,
        title: data.title,
        startAt: data.startAt,
        endAt: data.endAt,
        attendeeEmails: JSON.stringify(data.attendeeEmails),
        organizerEmail: data.organizerEmail,
        googleEventId: data.googleEventId,
        meetLink: data.meetLink,
        leadId: data.leadId,
        contactId: data.contactId,
        organizationId: data.organizationId,
        dealId: data.dealId,
        partnerId: data.partnerId,
        ownerId: data.ownerId,
        isPresential: data.isPresential ?? false,
        location: data.location,
        confirmationMethod: data.confirmationMethod,
      },
    });
    return this.toDomain(row as any);
  }

  async update(id: string, data: UpdateMeetingData): Promise<MeetingRecord> {
    const row = await this.prisma.meeting.update({
      where: { id },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.startAt !== undefined ? { startAt: data.startAt } : {}),
        ...(data.endAt !== undefined ? { endAt: data.endAt } : {}),
        ...(data.actualStartAt !== undefined ? { actualStartAt: data.actualStartAt } : {}),
        ...(data.actualEndAt !== undefined ? { actualEndAt: data.actualEndAt } : {}),
        ...(data.status !== undefined ? { status: data.status } : {}),
        ...(data.attendeeEmails !== undefined ? { attendeeEmails: JSON.stringify(data.attendeeEmails) } : {}),
      },
    });
    return this.toDomain(row as any);
  }

  async updateRsvp(id: string, attendees: Array<{ email: string; responseStatus: string }>): Promise<void> {
    await this.prisma.meeting.update({
      where: { id },
      data: { attendeeEmails: JSON.stringify(attendees) },
    });
  }

  async delete(id: string): Promise<void> {
    await this.prisma.meeting.delete({ where: { id } });
  }

  async deleteActivity(activityId: string): Promise<void> {
    await this.prisma.activity.delete({ where: { id: activityId } });
  }

  async saveUploadedRecording(id: string, data: SaveUploadedRecordingData): Promise<void> {
    await this.prisma.meeting.update({
      where: { id },
      data: {
        uploadedAudioKey: data.uploadedAudioKey,
        transcriptionJobId: data.transcriptionJobId,
      },
    });
  }

  async markConfirmationSent(id: string): Promise<void> {
    await this.prisma.meeting.update({
      where: { id },
      data: { confirmationSentAt: new Date() },
    });
  }

  async saveGoogleEventId(id: string, googleEventId: string): Promise<void> {
    await this.prisma.meeting.update({
      where: { id },
      data: { googleEventId },
    });
  }

  async findRelatedNames(meetingId: string): Promise<{ contactName?: string; companyName?: string }> {
    const row = await this.prisma.meeting.findUnique({
      where: { id: meetingId },
      include: {
        contact: { select: { name: true } },
        lead: { select: { businessName: true } },
        organization: { select: { name: true } },
        partner: { select: { name: true } },
      },
    });
    if (!row) return {};
    return {
      contactName: row.contact?.name ?? undefined,
      companyName: row.organization?.name ?? row.lead?.businessName ?? row.partner?.name ?? undefined,
    };
  }

  async findMeetAnalysisContext(activityId: string): Promise<MeetAnalysisContext | null> {
    const m = await this.prisma.meeting.findUnique({
      where: { activityId },
      include: {
        lead: { select: { id: true, businessName: true, description: true, segment: true, city: true } },
        contact: { select: { name: true, role: true } },
      },
    });
    if (!m) return null;
    const durationSeconds = m.actualStartAt && m.actualEndAt
      ? Math.round((m.actualEndAt.getTime() - m.actualStartAt.getTime()) / 1000)
      : null;
    return {
      title: m.title,
      transcriptText: m.transcriptText ?? null,
      durationSeconds,
      meetingDate: m.actualStartAt ?? m.startAt ?? null,
      lead: m.lead
        ? { id: m.lead.id, businessName: m.lead.businessName ?? null, description: m.lead.description ?? null, segment: m.lead.segment ?? null, city: m.lead.city ?? null }
        : null,
      contact: m.contact ? { name: m.contact.name, role: m.contact.role ?? null } : null,
    };
  }

  private toDomain(row: any): MeetingRecord {
    return {
      id: row.id, title: row.title, googleEventId: row.googleEventId ?? null,
      meetLink: row.meetLink ?? null, startAt: row.startAt, endAt: row.endAt ?? null,
      actualStartAt: row.actualStartAt ?? null, actualEndAt: row.actualEndAt ?? null,
      attendeeEmails: row.attendeeEmails ?? "[]",
      organizerEmail: row.organizerEmail ?? null,
      status: row.status,
      activityId: row.activityId ?? null, nativeTranscriptUrl: row.nativeTranscriptUrl ?? null,
      recordingDriveId: row.recordingDriveId ?? null,
      recordingUrl: row.recordingUrl ?? null,
      uploadedAudioKey: row.uploadedAudioKey ?? null,
      transcriptText: row.transcriptText ?? null,
      meetingSummary: row.meetingSummary ?? null,
      leadId: row.leadId ?? null, contactId: row.contactId ?? null,
      organizationId: row.organizationId ?? null, dealId: row.dealId ?? null,
      partnerId: row.partnerId ?? null,
      ownerId: row.ownerId,
      isPresential: row.isPresential ?? false,
      location: row.location ?? null,
      confirmationMethod: row.confirmationMethod ?? null,
      confirmationSentAt: row.confirmationSentAt ?? null,
      createdAt: row.createdAt, updatedAt: row.updatedAt,
      activity: row.activity ?? null,
    };
  }
}
