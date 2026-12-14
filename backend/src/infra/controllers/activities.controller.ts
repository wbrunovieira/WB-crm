import {
  BadRequestException, Body, Controller, Delete, ForbiddenException, Get, HttpCode, NotFoundException,
  Param, Patch, Post, Query, UnauthorizedException, UploadedFile, UseGuards, UseInterceptors,
} from "@nestjs/common";
import { normalizeActivityType } from "@/domain/activities/enterprise/value-objects/activity-type.vo";
import { FileInterceptor } from "@nestjs/platform-express";
import {
  ApiBearerAuth, ApiBody, ApiOperation, ApiParam, ApiQuery,
  ApiResponse, ApiTags, ApiProperty, ApiPropertyOptional,
} from "@nestjs/swagger";
import { JwtAuthGuard } from "@/infra/auth/guards/jwt-auth.guard";
import { CurrentUser } from "@/infra/auth/decorators/current-user.decorator";
import type { AuthenticatedUser } from "@/infra/auth/jwt.types";
import { Left } from "@/core/either";
import { GetActivitiesUseCase } from "@/domain/activities/application/use-cases/get-activities.use-case";
import { GetActivityByIdUseCase } from "@/domain/activities/application/use-cases/get-activity-by-id.use-case";
import { CreateActivityUseCase } from "@/domain/activities/application/use-cases/create-activity.use-case";
import { UpdateActivityUseCase } from "@/domain/activities/application/use-cases/update-activity.use-case";
import { DeleteActivityUseCase } from "@/domain/activities/application/use-cases/delete-activity.use-case";
import { PurgeActivityUseCase, ActivityNotFoundError, ActivityForbiddenError } from "@/domain/activities/application/use-cases/purge-activity.use-case";
import { UploadActivityPhotoUseCase } from "@/domain/activities/application/use-cases/upload-activity-photo.use-case";
import { ToggleActivityCompletedUseCase } from "@/domain/activities/application/use-cases/toggle-activity-completed.use-case";
import { MarkActivityFailedUseCase } from "@/domain/activities/application/use-cases/mark-activity-failed.use-case";
import { MarkActivitySkippedUseCase } from "@/domain/activities/application/use-cases/mark-activity-skipped.use-case";
import { RevertActivityOutcomeUseCase } from "@/domain/activities/application/use-cases/revert-activity-outcome.use-case";
import { LinkActivityToDealUseCase } from "@/domain/activities/application/use-cases/link-activity-to-deal.use-case";
import { UnlinkActivityFromDealUseCase } from "@/domain/activities/application/use-cases/unlink-activity-from-deal.use-case";
import { MarkThreadRepliedUseCase } from "@/domain/activities/application/use-cases/mark-thread-replied.use-case";
import type { Activity } from "@/domain/activities/enterprise/entities/activity";
import { parseInstant } from "@/core/date/parse-instant";

/* ─── DTOs ─────────────────────────────────────────────────────────────────── */

class CreateActivityDto {
  @ApiProperty({ example: "call" }) type!: string;
  @ApiProperty({ example: "Ligação com João" }) subject!: string;
  @ApiPropertyOptional() description?: string;
  @ApiPropertyOptional() dueDate?: string;
  @ApiPropertyOptional() dealId?: string;
  @ApiPropertyOptional({ type: [String] }) contactIds?: string[];
  @ApiPropertyOptional({ type: [String] }) leadContactIds?: string[];
  @ApiPropertyOptional() leadId?: string;
  @ApiPropertyOptional() organizationId?: string;
  @ApiPropertyOptional() partnerId?: string;
  @ApiPropertyOptional({ enum: ["gatekeeper", "decisor"] }) callContactType?: string;
  @ApiPropertyOptional() meetingNoShow?: boolean;
  @ApiPropertyOptional({ enum: ["door_to_door", "scheduled_by_me", "scheduled_by_client", "return_visit"] }) visitOrigin?: string;
  @ApiPropertyOptional() completed?: boolean;
  @ApiPropertyOptional() completedAt?: string;
  @ApiPropertyOptional({ description: "Data/hora ISO para o lembrete (notificar-me)" }) remindAt?: string;
  // Email-specific fields
  @ApiPropertyOptional() emailMessageId?: string;
  @ApiPropertyOptional() emailThreadId?: string;
  @ApiPropertyOptional() emailSubject?: string;
  @ApiPropertyOptional() emailTrackingToken?: string;
}

class UpdateActivityDto {
  @ApiPropertyOptional() type?: string;
  @ApiPropertyOptional() subject?: string;
  @ApiPropertyOptional() description?: string;
  @ApiPropertyOptional() dueDate?: string;
  @ApiPropertyOptional() dealId?: string;
  @ApiPropertyOptional({ type: [String] }) contactIds?: string[];
  @ApiPropertyOptional({ type: [String] }) leadContactIds?: string[];
  @ApiPropertyOptional() leadId?: string;
  @ApiPropertyOptional() organizationId?: string;
  @ApiPropertyOptional() partnerId?: string;
  @ApiPropertyOptional() callContactType?: string;
  @ApiPropertyOptional() meetingNoShow?: boolean;
  @ApiPropertyOptional() gotoCallOutcome?: string;
  @ApiPropertyOptional({ description: "Origem da visita; null limpa" }) visitOrigin?: string | null;
  @ApiPropertyOptional({ description: "Data/hora ISO para o lembrete (notificar-me); null limpa" }) remindAt?: string | null;
}

class OutcomeReasonDto {
  @ApiProperty({ example: "Não atendeu" }) reason!: string;
}

/* ─── Helpers ───────────────────────────────────────────────────────────────── */

function handleError(err: Left<Error, unknown>): never {
  const msg = err.value.message;
  if (msg.includes("não encontrada") || msg.includes("não encontrado")) throw new NotFoundException(msg);
  if (msg.includes("Não autorizado")) throw new UnauthorizedException(msg);
  // Input validation (e.g. unknown activity type, empty subject) is the caller's error, not a 500.
  if (/inválid[oa]|obrigatóri[oa]/.test(msg)) throw new BadRequestException(msg);
  throw new Error(msg);
}

function serializeActivity(a: Activity) {
  return {
    id: a.id.toString(),
    ownerId: a.ownerId,
    type: a.type,
    subject: a.subject,
    description: a.description ?? null,
    dueDate: a.dueDate ?? null,
    remindAt: a.remindAt ?? null,
    remindedAt: a.remindedAt ?? null,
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
    organizationId: a.organizationId ?? null,
    partnerId: a.partnerId ?? null,
    callContactType: a.callContactType ?? null,
    meetingNoShow: a.meetingNoShow,
    visitOrigin: a.visitOrigin ?? null,
    gotoCallId: a.gotoCallId ?? null,
    gotoCallOutcome: a.gotoCallOutcome ?? null,
    createdAt: a.createdAt,
    updatedAt: a.updatedAt,
  };
}

/* ─── Controller ────────────────────────────────────────────────────────────── */

@ApiTags("Activities")
@ApiBearerAuth("JWT")
@Controller("activities")
@UseGuards(JwtAuthGuard)
export class ActivitiesController {
  constructor(
    private readonly getActivities: GetActivitiesUseCase,
    private readonly getActivityById: GetActivityByIdUseCase,
    private readonly createActivity: CreateActivityUseCase,
    private readonly updateActivity: UpdateActivityUseCase,
    private readonly deleteActivity: DeleteActivityUseCase,
    private readonly toggleCompleted: ToggleActivityCompletedUseCase,
    private readonly markFailed: MarkActivityFailedUseCase,
    private readonly markSkipped: MarkActivitySkippedUseCase,
    private readonly revertOutcome: RevertActivityOutcomeUseCase,
    private readonly linkToDeal: LinkActivityToDealUseCase,
    private readonly unlinkFromDeal: UnlinkActivityFromDealUseCase,
    private readonly markThreadReplied: MarkThreadRepliedUseCase,
    private readonly purgeActivity: PurgeActivityUseCase,
    private readonly uploadActivityPhoto: UploadActivityPhotoUseCase,
  ) {}

  @Get()
  @ApiOperation({ summary: "Listar atividades" })
  @ApiQuery({ name: "type", required: false })
  @ApiQuery({ name: "completed", required: false, type: Boolean })
  @ApiQuery({ name: "dealId", required: false })
  @ApiQuery({ name: "contactId", required: false })
  @ApiQuery({ name: "leadId", required: false })
  @ApiQuery({ name: "organizationId", required: false })
  @ApiQuery({ name: "owner", required: false })
  @ApiQuery({ name: "dateFrom", required: false })
  @ApiQuery({ name: "dateTo", required: false })
  @ApiQuery({ name: "outcome", required: false, enum: ["failed", "skipped"] })
  @ApiQuery({ name: "includeArchivedLeads", required: false, type: Boolean })
  @ApiQuery({ name: "leadSearch", required: false, description: "Busca por nome do lead" })
  @ApiQuery({ name: "segment", required: false, description: "Segmento do lead (\"__none__\" = sem segmento)" })
  @ApiQuery({ name: "city", required: false, description: "Cidade do lead (contém, sem diferenciar maiúsculas)" })
  @ApiQuery({ name: "state", required: false, description: "UF do lead" })
  @ApiQuery({ name: "timeFrom", required: false, description: "Horário inicial HH:mm (São Paulo)" })
  @ApiQuery({ name: "timeTo", required: false, description: "Horário final HH:mm, exclusivo (São Paulo)" })
  @ApiQuery({ name: "sortBy", required: false })
  async list(
    @Query("type") type?: string,
    @Query("completed") completed?: string,
    @Query("dealId") dealId?: string,
    @Query("contactId") contactId?: string,
    @Query("leadId") leadId?: string,
    @Query("organizationId") organizationId?: string,
    @Query("owner") owner?: string,
    @Query("dateFrom") dateFrom?: string,
    @Query("dateTo") dateTo?: string,
    @Query("outcome") outcome?: string,
    @Query("includeArchivedLeads") includeArchivedLeads?: string,
    @Query("leadSearch") leadSearch?: string,
    @Query("sortBy") sortBy?: string,
    @Query("segment") segment?: string,
    @Query("city") city?: string,
    @Query("state") state?: string,
    @Query("timeFrom") timeFrom?: string,
    @Query("timeTo") timeTo?: string,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    const result = await this.getActivities.execute({
      requesterId: user!.id,
      requesterRole: user!.role ?? "sdr",
      filters: {
        // Old links/clients may still filter by "visit"/"instagram".
        type: type ? normalizeActivityType(type) : undefined,
        completed: completed !== undefined ? completed === "true" : undefined,
        dealId,
        contactId,
        leadId,
        organizationId,
        owner,
        dateFrom,
        dateTo,
        outcome,
        includeArchivedLeads: includeArchivedLeads === "true",
        leadSearch,
        sortBy,
        segment,
        city,
        state,
        timeFrom,
        timeTo,
      },
    });
    return result.unwrap().activities;
  }

  @Get(":id")
  @ApiOperation({ summary: "Buscar atividade por ID" })
  @ApiParam({ name: "id" })
  async get(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    const result = await this.getActivityById.execute({
      id, requesterId: user.id, requesterRole: user.role ?? "sdr",
    });
    if (result.isLeft()) handleError(result);
    return result.value.activity;
  }

  @Post()
  @HttpCode(201)
  @ApiOperation({ summary: "Criar atividade" })
  @ApiBody({ type: CreateActivityDto })
  async create(@Body() body: CreateActivityDto, @CurrentUser() user: AuthenticatedUser) {
    const result = await this.createActivity.execute({
      ...body,
      ownerId: user.id,
      dueDate: parseInstant(body.dueDate),
      completedAt: parseInstant(body.completedAt),
      remindAt: parseInstant(body.remindAt),
    });
    if (result.isLeft()) handleError(result);
    return serializeActivity(result.value.activity);
  }

  @Post(":id/upload-photo")
  @ApiOperation({ summary: "Anexar foto da fachada à atividade (visita)" })
  @UseInterceptors(FileInterceptor("file"))
  async uploadPhoto(
    @Param("id") id: string,
    @UploadedFile() file: { buffer: Buffer; originalname: string; mimetype: string },
    @CurrentUser() user: AuthenticatedUser,
  ) {
    if (!file) throw new BadRequestException("Arquivo obrigatório");
    const result = await this.uploadActivityPhoto.execute({
      activityId: id,
      buffer: file.buffer,
      filename: file.originalname,
      contentType: file.mimetype,
      requesterId: user.id,
      requesterRole: user.role ?? "sdr",
    });
    if (result.isLeft()) handleError(result);
    return result.value;
  }

  @Patch(":id")
  @HttpCode(200)
  @ApiOperation({ summary: "Atualizar atividade" })
  @ApiParam({ name: "id" })
  @ApiBody({ type: UpdateActivityDto })
  async update(
    @Param("id") id: string,
    @Body() body: UpdateActivityDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const result = await this.updateActivity.execute({
      ...body,
      id,
      requesterId: user.id,
      requesterRole: user.role ?? "sdr",
      dueDate: body.dueDate !== undefined
        ? body.dueDate ? parseInstant(body.dueDate) : null
        : undefined,
      remindAt: body.remindAt !== undefined
        ? body.remindAt ? parseInstant(body.remindAt) : null
        : undefined,
    });
    if (result.isLeft()) handleError(result);
    return serializeActivity(result.value.activity);
  }

  @Delete(":id/purge")
  @HttpCode(204)
  @ApiOperation({ summary: "Excluir atividade permanentemente (admin) — apaga S3/Drive/Gmail conforme tipo" })
  @ApiParam({ name: "id" })
  async purge(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    const result = await this.purgeActivity.execute({
      id, requesterId: user.id, isAdmin: user.role === "admin",
    });
    if (result.isLeft()) {
      if (result.value instanceof ActivityNotFoundError) throw new NotFoundException(result.value.message);
      if (result.value instanceof ActivityForbiddenError) throw new ForbiddenException(result.value.message);
      throw result.value;
    }
  }

  @Delete(":id")
  @HttpCode(204)
  @ApiOperation({ summary: "Deletar atividade" })
  @ApiParam({ name: "id" })
  async remove(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    const result = await this.deleteActivity.execute({
      id, requesterId: user.id, requesterRole: user.role ?? "sdr",
    });
    if (result.isLeft()) handleError(result);
  }

  @Patch(":id/toggle-completed")
  @HttpCode(200)
  @ApiOperation({ summary: "Alternar status de conclusão da atividade" })
  @ApiParam({ name: "id" })
  async toggleCompleted_(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    const result = await this.toggleCompleted.execute({
      id, requesterId: user.id, requesterRole: user.role ?? "sdr",
    });
    if (result.isLeft()) handleError(result);
    return serializeActivity(result.value.activity);
  }

  @Patch(":id/fail")
  @HttpCode(200)
  @ApiOperation({ summary: "Marcar atividade como falha" })
  @ApiParam({ name: "id" })
  @ApiBody({ type: OutcomeReasonDto })
  async fail(@Param("id") id: string, @Body() body: OutcomeReasonDto, @CurrentUser() user: AuthenticatedUser) {
    const result = await this.markFailed.execute({
      id, reason: body.reason, requesterId: user.id, requesterRole: user.role ?? "sdr",
    });
    if (result.isLeft()) handleError(result);
    return serializeActivity(result.value.activity);
  }

  @Patch(":id/skip")
  @HttpCode(200)
  @ApiOperation({ summary: "Marcar atividade como pulada" })
  @ApiParam({ name: "id" })
  @ApiBody({ type: OutcomeReasonDto })
  async skip(@Param("id") id: string, @Body() body: OutcomeReasonDto, @CurrentUser() user: AuthenticatedUser) {
    const result = await this.markSkipped.execute({
      id, reason: body.reason, requesterId: user.id, requesterRole: user.role ?? "sdr",
    });
    if (result.isLeft()) handleError(result);
    return serializeActivity(result.value.activity);
  }

  @Patch(":id/revert")
  @HttpCode(200)
  @ApiOperation({ summary: "Reverter outcome da atividade (desfazer falha/skip)" })
  @ApiParam({ name: "id" })
  async revert(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    const result = await this.revertOutcome.execute({
      id, requesterId: user.id, requesterRole: user.role ?? "sdr",
    });
    if (result.isLeft()) handleError(result);
    return serializeActivity(result.value.activity);
  }

  @Patch(":id/lead-contacts")
  @HttpCode(200)
  @ApiOperation({ summary: "Atribuir ou remover LeadContacts de uma atividade" })
  @ApiParam({ name: "id" })
  async assignLeadContacts(
    @Param("id") id: string,
    @Body() body: { leadContactIds?: string[] },
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const result = await this.updateActivity.execute({
      id,
      leadContactIds: body.leadContactIds ?? [],
      requesterId: user.id,
      requesterRole: user.role ?? "sdr",
    });
    if (result.isLeft()) handleError(result);
    return serializeActivity(result.value.activity);
  }

  @Post(":id/deals/:dealId")
  @HttpCode(200)
  @ApiOperation({ summary: "Vincular atividade a um deal secundário" })
  @ApiParam({ name: "id" })
  @ApiParam({ name: "dealId" })
  async addDeal(@Param("id") id: string, @Param("dealId") dealId: string, @CurrentUser() user: AuthenticatedUser) {
    const result = await this.linkToDeal.execute({
      id, dealId, requesterId: user.id, requesterRole: user.role ?? "sdr",
    });
    if (result.isLeft()) handleError(result);
    return serializeActivity(result.value.activity);
  }

  @Delete(":id/deals/:dealId")
  @HttpCode(200)
  @ApiOperation({ summary: "Desvincular atividade de um deal secundário" })
  @ApiParam({ name: "id" })
  @ApiParam({ name: "dealId" })
  async removeDeal(@Param("id") id: string, @Param("dealId") dealId: string, @CurrentUser() user: AuthenticatedUser) {
    const result = await this.unlinkFromDeal.execute({
      id, dealId, requesterId: user.id, requesterRole: user.role ?? "sdr",
    });
    if (result.isLeft()) handleError(result);
    return serializeActivity(result.value.activity);
  }

  @Patch("mark-thread-replied")
  @HttpCode(200)
  @ApiOperation({ summary: "Marcar atividades de uma thread de e-mail como respondidas" })
  async markEmailThreadReplied(@Body() body: { threadId: string }) {
    if (!body.threadId) throw new Error("threadId obrigatório");
    await this.markThreadReplied.execute(body.threadId);
    return { ok: true };
  }
}
