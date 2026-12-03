export interface MeetingRecord {
  id: string;
  title: string;
  googleEventId: string | null;
  meetLink: string | null;
  startAt: Date;
  endAt: Date | null;
  actualStartAt: Date | null;
  actualEndAt: Date | null;
  attendeeEmails: string;
  organizerEmail: string | null;
  status: string;
  activityId: string | null;
  nativeTranscriptUrl: string | null;
  recordingDriveId: string | null;
  recordingUrl: string | null;
  uploadedAudioKey: string | null;
  transcriptText: string | null;
  meetingSummary: string | null;
  leadId: string | null;
  contactId: string | null;
  organizationId: string | null;
  dealId: string | null;
  partnerId: string | null;
  ownerId: string;
  // Presential
  isPresential: boolean;
  location: string | null;
  confirmationMethod: string | null;
  confirmationSentAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  activity?: { id: string; completed: boolean; completedAt: Date | null } | null;
}

export interface MeetingFilters {
  leadId?: string;
  dealId?: string;
  organizationId?: string;
  contactId?: string;
  partnerId?: string;
}

export interface CreateMeetingData {
  title: string;
  startAt: Date;
  endAt?: Date;
  attendeeEmails: string[];
  organizerEmail?: string;
  googleEventId?: string;
  meetLink?: string;
  leadId?: string;
  contactId?: string;
  organizationId?: string;
  dealId?: string;
  partnerId?: string;
  ownerId: string;
  description?: string;
  createActivity?: boolean;
  /** Saved on the linked activity (presential meetings only). */
  visitOrigin?: string;
  // Presential
  isPresential?: boolean;
  location?: string;
  confirmationMethod?: string;
}

export interface UpdateMeetingData {
  title?: string;
  startAt?: Date;
  endAt?: Date;
  actualStartAt?: Date;
  actualEndAt?: Date;
  status?: string;
  attendeeEmails?: string[];
}

export interface MeetingTranscriptionRecord {
  id: string;
  transcriptionJobId: string;
}

export interface EndMeetingData {
  actualStartAt?: Date;
  actualEndAt: Date;
  attendeeEmails?: string;
}

export interface SaveRecordingData {
  recordingDriveId?: string;
  recordingUrl?: string;
  recordingMovedAt?: Date;
  nativeTranscriptUrl?: string;
  meetingSummary?: string;
  transcriptText?: string;
  transcribedAt?: Date;
  transcriptionJobId?: string;
}

export interface SaveUploadedRecordingData {
  uploadedAudioKey: string;
  transcriptionJobId: string;
}

export abstract class MeetingsRepository {
  abstract findScheduled(): Promise<MeetingRecord[]>;
  abstract findScheduledWithRsvpData(): Promise<Array<{ id: string; googleEventId: string; attendeeEmails: string }>>;
  abstract findEndedPendingRecording(since: Date): Promise<MeetingRecord[]>;
  abstract findPendingTranscriptions(): Promise<MeetingTranscriptionRecord[]>;
  abstract markAsEnded(id: string, data: EndMeetingData): Promise<void>;
  abstract saveRecordingData(id: string, data: SaveRecordingData): Promise<void>;
  abstract saveTranscription(id: string, text: string): Promise<void>;
  abstract clearTranscriptionJob(id: string): Promise<void>;
  abstract completeActivity(activityId: string, at: Date): Promise<void>;
  abstract skipActivity(activityId: string, reason: string): Promise<void>;
  abstract updateActivitySchedule(activityId: string, data: { dueDate?: Date; subject?: string }): Promise<void>;
  // CRUD methods
  abstract findById(id: string): Promise<MeetingRecord | null>;
  abstract findByOwner(ownerId: string, filters?: MeetingFilters): Promise<MeetingRecord[]>;
  abstract titleExistsByOwner(ownerId: string, title: string, excludeId?: string): Promise<boolean>;
  abstract updateSummary(id: string, summary: string | null): Promise<void>;
  abstract create(data: CreateMeetingData): Promise<MeetingRecord>;
  abstract update(id: string, data: UpdateMeetingData): Promise<MeetingRecord>;
  abstract updateRsvp(id: string, attendees: Array<{ email: string; responseStatus: string }>): Promise<void>;
  abstract delete(id: string): Promise<void>;
  abstract deleteActivity(activityId: string): Promise<void>;
  // Presential
  abstract saveUploadedRecording(id: string, data: SaveUploadedRecordingData): Promise<void>;
  abstract markConfirmationSent(id: string): Promise<void>;
  abstract saveGoogleEventId(id: string, googleEventId: string): Promise<void>;
  abstract findRelatedNames(meetingId: string): Promise<{ contactName?: string; companyName?: string }>;
  /** Read-model for the meet (DIAG) analysis trigger — meeting + lead + contact by activityId. */
  abstract findMeetAnalysisContext(activityId: string): Promise<MeetAnalysisContext | null>;
}

export interface MeetAnalysisContext {
  title: string;
  transcriptText: string | null;
  durationSeconds: number | null;
  meetingDate: Date | null;
  lead: { id: string; businessName: string | null; description: string | null; segment: string | null; city: string | null } | null;
  contact: { name: string; role: string | null } | null;
}
