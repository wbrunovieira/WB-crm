import { Injectable, Logger } from "@nestjs/common";
import { left, right, type Either } from "@/core/either";
import { ActivitiesRepository } from "../repositories/activities.repository";
import { TriggerCallAnalysisUseCase } from "@/domain/integrations/call-analysis/application/use-cases/trigger-call-analysis.use-case";
import type { Activity } from "../../enterprise/entities/activity";
import { ActivityType } from "../../enterprise/value-objects/activity-type.vo";
import { VisitOrigin, acceptsVisitOrigin } from "../../enterprise/value-objects/visit-origin.vo";

export interface UpdateActivityInput {
  id: string;
  requesterId: string;
  requesterRole: string;
  type?: string;
  subject?: string;
  description?: string;
  dueDate?: Date | null;
  dealId?: string | null;
  contactIds?: string[];
  leadContactIds?: string[];
  leadId?: string | null;
  organizationId?: string | null;
  partnerId?: string | null;
  callContactType?: string | null;
  meetingNoShow?: boolean;
  visitOrigin?: string | null;
  gotoCallOutcome?: string | null;
  remindAt?: Date | null;
  completed?: boolean;
  completedAt?: Date | null;
}

type Output = Either<Error, { activity: Activity }>;

@Injectable()
export class UpdateActivityUseCase {
  private readonly logger = new Logger(UpdateActivityUseCase.name);

  constructor(
    private readonly activities: ActivitiesRepository,
    private readonly triggerCallAnalysis: TriggerCallAnalysisUseCase,
  ) {}

  async execute(input: UpdateActivityInput): Promise<Output> {
    const activity = await this.activities.findByIdRaw(input.id);
    if (!activity) return left(new Error("Atividade não encontrada"));

    const isOwner = activity.ownerId === input.requesterId;
    const isAdmin = input.requesterRole === "admin";
    if (!isOwner && !isAdmin) return left(new Error("Não autorizado"));

    const updates: Parameters<typeof activity.update>[0] = {};

    if (input.type !== undefined) {
      const typeResult = ActivityType.create(input.type);
      if (typeResult.isLeft()) return left(typeResult.value);
      updates.type = typeResult.value.value;
    }
    const effectiveType = updates.type ?? activity.type;
    const typeChanged = effectiveType !== activity.type;
    if (!acceptsVisitOrigin(effectiveType) || (typeChanged && input.visitOrigin === undefined)) {
      // A different type makes the old origin meaningless (a visit retyped as an online meeting).
      if (activity.visitOrigin) updates.visitOrigin = undefined;
    } else if (input.visitOrigin !== undefined) {
      if (!input.visitOrigin) {
        updates.visitOrigin = undefined;
      } else {
        const originResult = VisitOrigin.create(input.visitOrigin);
        if (originResult.isLeft()) return left(originResult.value);
        updates.visitOrigin = originResult.value.value;
      }
    }
    if (input.subject !== undefined)     updates.subject = input.subject.trim();
    if (input.description !== undefined) updates.description = input.description;
    if (input.dueDate !== undefined)     updates.dueDate = input.dueDate ?? undefined;
    if (input.dealId !== undefined)      updates.dealId = input.dealId ?? undefined;
    if (input.leadId !== undefined)         updates.leadId = input.leadId ?? undefined;
    if (input.organizationId !== undefined) updates.organizationId = input.organizationId ?? undefined;
    if (input.partnerId !== undefined)      updates.partnerId = input.partnerId ?? undefined;
    if (input.callContactType !== undefined) updates.callContactType = input.callContactType ?? undefined;
    // Concluir/reabrir pelo PATCH. O DTO sempre anunciou estes dois campos, mas eles nunca
    // eram mapeados: a requisicao respondia 200, o updatedAt mudava e nada era gravado. Marcar
    // "feito" no celular so precisa de completed: true — o carimbo de hora e preenchido aqui
    // quando nao vem, e reabrir limpa a data para nao sobrar conclusao orfa.
    if (input.completed !== undefined) {
      updates.completed = input.completed;
      updates.completedAt = input.completed
        ? (input.completedAt ?? new Date())
        : undefined;
    } else if (input.completedAt !== undefined) {
      updates.completedAt = input.completedAt ?? undefined;
    }
    if (input.meetingNoShow !== undefined)   updates.meetingNoShow = input.meetingNoShow;
    if (input.gotoCallOutcome !== undefined) updates.gotoCallOutcome = input.gotoCallOutcome ?? undefined;
    if (input.remindAt !== undefined) {
      updates.remindAt = input.remindAt ?? undefined;
      // Changing/clearing the reminder re-arms it so it can fire at the new time.
      updates.remindedAt = undefined;
    }

    if (input.contactIds !== undefined) {
      const ids = input.contactIds ?? [];
      updates.contactId = ids[0] ?? undefined;
      updates.contactIds = ids.length > 0 ? JSON.stringify(ids) : undefined;
    }

    if (input.leadContactIds !== undefined) {
      const ids = input.leadContactIds ?? [];
      updates.leadContactIds = ids.length > 0 ? JSON.stringify(ids) : undefined;
    }

    activity.update(updates);
    await this.activities.save(activity);

    if (
      input.callContactType === "decisor" &&
      activity.gotoTranscriptText
    ) {
      const backendUrl = process.env.BACKEND_URL ?? "http://localhost:3010";
      const webhookUrl = `${backendUrl}/webhooks/call-analysis`;

      setImmediate(() => {
        this.triggerCallAnalysis
          .execute({
            activityId: activity.id.toString(),
            activitySubject: activity.subject,
            activityNotes: activity.description,
            transcript: activity.gotoTranscriptText!,
            callDurationSeconds: activity.gotoDuration ?? 0,
            callDate: activity.dueDate,
            leadId: activity.leadId,
            ownerId: activity.ownerId,
            webhookUrl,
          })
          .then((result) => {
            if (result.isLeft()) {
              this.logger.error(`Failed to trigger call analysis: ${result.value.message}`);
            } else {
              this.logger.log(`Call analysis triggered: ${result.value.analysisId}`);
            }
          })
          .catch((err: unknown) => {
            this.logger.error(`Exception triggering call analysis: ${String(err)}`);
          });
      });
    }

    return right({ activity });
  }
}
