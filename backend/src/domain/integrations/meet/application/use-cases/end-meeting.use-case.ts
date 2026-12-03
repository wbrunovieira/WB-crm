import { Injectable } from "@nestjs/common";
import { Either, left, right } from "@/core/either";
import { MeetingsRepository } from "../repositories/meetings.repository";
import { ScheduledEmailsRepository } from "../repositories/scheduled-emails.repository";
import { MeetingNotFoundError, MeetingForbiddenError } from "./meetings-crud.use-cases";

export interface EndMeetingInput {
  id: string;
  requesterId: string;
}

@Injectable()
export class EndMeetingUseCase {
  constructor(
    private readonly repo: MeetingsRepository,
    private readonly reminders: ScheduledEmailsRepository,
  ) {}

  async execute(input: EndMeetingInput): Promise<Either<MeetingNotFoundError | MeetingForbiddenError, void>> {
    const meeting = await this.repo.findById(input.id);
    if (!meeting) return left(new MeetingNotFoundError("Reunião não encontrada"));
    if (meeting.ownerId !== input.requesterId) return left(new MeetingForbiddenError("Acesso negado"));

    const now = new Date();
    // Use scheduled end if it already passed; otherwise fallback to now
    const actualEndAt = meeting.endAt && meeting.endAt <= now ? meeting.endAt : now;
    const actualStartAt = meeting.startAt;

    await this.repo.markAsEnded(input.id, { actualStartAt, actualEndAt });
    // A visit concluded early must not still send "see you in 1 hour" to the client.
    await this.reminders.cancelByMeetingId(input.id);
    // A presential meeting is no longer completed by the Meet cron, so concluding it here is
    // what marks its activity as done (keeps the meeting and its activity in step).
    if (meeting.isPresential && meeting.activityId) {
      await this.repo.completeActivity(meeting.activityId, actualEndAt);
    }
    return right(undefined);
  }
}
