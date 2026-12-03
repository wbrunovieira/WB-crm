import { describe, it, expect, beforeEach } from "vitest";
import { EndMeetingUseCase } from "@/domain/integrations/meet/application/use-cases/end-meeting.use-case";
import { FakeMeetingsRepository } from "../../fakes/fake-meetings.repository";
import { InMemoryScheduledEmailsRepository } from "../../fakes/in-memory-scheduled-emails.repository";
import { MeetingNotFoundError, MeetingForbiddenError } from "@/domain/integrations/meet/application/use-cases/meetings-crud.use-cases";

const OWNER = "user-001";
const OTHER = "user-002";

let repo: FakeMeetingsRepository;
let useCase: EndMeetingUseCase;
let reminders: InMemoryScheduledEmailsRepository;

const PAST_START = new Date("2026-05-11T14:00:00.000Z"); // scheduled start
const PAST_END   = new Date("2026-05-11T15:00:00.000Z"); // scheduled end (in the past)
const FUTURE_END = new Date(Date.now() + 2 * 60 * 60 * 1000); // end still in the future

beforeEach(() => {
  repo = new FakeMeetingsRepository();
  reminders = new InMemoryScheduledEmailsRepository();
  useCase = new EndMeetingUseCase(repo, reminders);
});

describe("EndMeetingUseCase", () => {
  describe("when meeting not found", () => {
    it("returns MeetingNotFoundError", async () => {
      const result = await useCase.execute({ id: "nonexistent", requesterId: OWNER });
      expect(result.isLeft()).toBe(true);
      expect(result.value).toBeInstanceOf(MeetingNotFoundError);
    });
  });

  describe("when requester is not the owner", () => {
    it("returns MeetingForbiddenError", async () => {
      repo.addMeeting({ id: "m1", title: "R", startAt: PAST_START, endAt: PAST_END, status: "scheduled", ownerId: OWNER });
      const result = await useCase.execute({ id: "m1", requesterId: OTHER });
      expect(result.isLeft()).toBe(true);
      expect(result.value).toBeInstanceOf(MeetingForbiddenError);
    });
  });

  describe("when scheduled endAt is in the past", () => {
    it("uses scheduled startAt as actualStartAt and scheduled endAt as actualEndAt", async () => {
      repo.addMeeting({ id: "m1", title: "R", startAt: PAST_START, endAt: PAST_END, status: "scheduled", ownerId: OWNER });

      const result = await useCase.execute({ id: "m1", requesterId: OWNER });

      expect(result.isRight()).toBe(true);
      const meeting = repo.items.find((m) => m.id === "m1")!;
      expect(meeting.status).toBe("ended");
      expect(meeting.actualStartAt).toEqual(PAST_START);
      expect(meeting.actualEndAt).toEqual(PAST_END);
    });
  });

  describe("when scheduled endAt is null", () => {
    it("uses startAt as actualStartAt and now as actualEndAt", async () => {
      const before = new Date();
      repo.addMeeting({ id: "m1", title: "R", startAt: PAST_START, endAt: null, status: "scheduled", ownerId: OWNER });

      const result = await useCase.execute({ id: "m1", requesterId: OWNER });
      const after = new Date();

      expect(result.isRight()).toBe(true);
      const meeting = repo.items.find((m) => m.id === "m1")!;
      expect(meeting.actualStartAt).toEqual(PAST_START);
      expect(meeting.actualEndAt!.getTime()).toBeGreaterThanOrEqual(before.getTime());
      expect(meeting.actualEndAt!.getTime()).toBeLessThanOrEqual(after.getTime());
    });
  });

  describe("when scheduled endAt is in the future (meeting still running)", () => {
    it("uses startAt as actualStartAt and now as actualEndAt", async () => {
      const before = new Date();
      repo.addMeeting({ id: "m1", title: "R", startAt: PAST_START, endAt: FUTURE_END, status: "scheduled", ownerId: OWNER });

      const result = await useCase.execute({ id: "m1", requesterId: OWNER });
      const after = new Date();

      expect(result.isRight()).toBe(true);
      const meeting = repo.items.find((m) => m.id === "m1")!;
      expect(meeting.actualStartAt).toEqual(PAST_START);
      expect(meeting.actualEndAt!.getTime()).toBeGreaterThanOrEqual(before.getTime());
      expect(meeting.actualEndAt!.getTime()).toBeLessThanOrEqual(after.getTime());
    });
  });
  describe("reunião presencial", () => {
    it("ao concluir, conclui também a atividade (o cron não faz mais isso)", async () => {
      repo.addMeeting({ id: "p1", title: "Visita", startAt: PAST_START, endAt: PAST_END, status: "scheduled", ownerId: OWNER, isPresential: true, activityId: "act-1" });
      await useCase.execute({ id: "p1", requesterId: OWNER });
      expect(repo.completedActivities).toEqual([{ activityId: "act-1", at: PAST_END }]);
    });

    it("reunião online não mexe na atividade aqui", async () => {
      repo.addMeeting({ id: "o1", title: "Call", startAt: PAST_START, endAt: PAST_END, status: "scheduled", ownerId: OWNER, activityId: "act-2" });
      await useCase.execute({ id: "o1", requesterId: OWNER });
      expect(repo.completedActivities).toHaveLength(0);
    });
  });

  describe("lembretes", () => {
    it("cancela os lembretes pendentes ao concluir", async () => {
      repo.addMeeting({ id: "r1", title: "V", startAt: PAST_START, endAt: PAST_END, status: "scheduled", ownerId: OWNER });
      reminders.items.push({ meetingId: "r1", status: "pending" } as never);
      await useCase.execute({ id: "r1", requesterId: OWNER });
      expect(reminders.items[0].status).toBe("cancelled");
    });
  });
});
