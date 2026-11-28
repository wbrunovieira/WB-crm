import {
  Controller, Get, Post, Body, Query, HttpCode, UseGuards,
  BadRequestException, NotFoundException,
} from "@nestjs/common";
import { ApiTags, ApiBearerAuth, ApiOperation } from "@nestjs/swagger";
import { JwtAuthGuard } from "@/infra/auth/guards/jwt-auth.guard";
import { CurrentUser } from "@/infra/auth/decorators/current-user.decorator";
import type { AuthenticatedUser } from "@/infra/auth/jwt.types";
import {
  ListTemplateVariablesUseCase,
  RenderTemplateUseCase,
  ValidateTemplateUseCase,
} from "../../application/use-cases/templates.use-cases";
import type { TemplateChannel, TemplateEntityRef } from "../../enterprise/template-context";

const CHANNELS: TemplateChannel[] = ["whatsapp", "email", "campaign"];
const MAX_TEXTS = 10;
const MAX_TEXT_LENGTH = 100_000;

interface RenderBody {
  text?: string;
  texts?: string[];
  leadId?: string;
  leadContactId?: string;
  contactId?: string;
  organizationId?: string;
  partnerId?: string;
  sample?: boolean;
  fallback?: Record<string, string>;
  overrides?: Record<string, string>;
  recipientName?: string;
  channel?: string;
  format?: string;
}

interface ValidateBody {
  text?: string;
  texts?: string[];
  channel?: string;
}

function parseChannel(raw: string | undefined, required: boolean): TemplateChannel | undefined {
  if (!raw) {
    if (required) throw new BadRequestException(`channel é obrigatório (${CHANNELS.join(", ")})`);
    return undefined;
  }
  if (!CHANNELS.includes(raw as TemplateChannel)) {
    throw new BadRequestException(`channel inválido: use ${CHANNELS.join(", ")}`);
  }
  return raw as TemplateChannel;
}

function parseTexts(body: { text?: unknown; texts?: unknown }): string[] {
  const texts = body.texts ?? (body.text !== undefined ? [body.text] : undefined);
  if (!Array.isArray(texts) || texts.length === 0 || texts.length > MAX_TEXTS) {
    throw new BadRequestException(`Envie "text" ou "texts" (1 a ${MAX_TEXTS} textos)`);
  }
  if (texts.some((t) => typeof t !== "string" || t.length > MAX_TEXT_LENGTH)) {
    throw new BadRequestException("Cada texto deve ser uma string de até 100.000 caracteres");
  }
  return texts as string[];
}

// The most specific record wins: a person (contact / lead contact) over a company.
function parseEntity(body: RenderBody): TemplateEntityRef | undefined {
  if (body.contactId) return { type: "contact", id: body.contactId };
  if (body.leadId) return { type: "lead", id: body.leadId, leadContactId: body.leadContactId };
  if (body.organizationId) return { type: "organization", id: body.organizationId };
  if (body.partnerId) return { type: "partner", id: body.partnerId };
  return undefined;
}

function parseStringMap(raw: unknown, field: string): Record<string, string> | undefined {
  if (raw == null) return undefined;
  if (typeof raw !== "object" || Array.isArray(raw)) throw new BadRequestException(`${field} deve ser um objeto`);
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === "string") out[k] = v;
  }
  return out;
}

@ApiTags("templates")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("templates")
export class TemplatesController {
  constructor(
    private readonly listVariables: ListTemplateVariablesUseCase,
    private readonly renderTemplate: RenderTemplateUseCase,
    private readonly validateTemplate: ValidateTemplateUseCase,
  ) {}

  @Get("variables")
  @ApiOperation({ summary: "Catálogo de variáveis de template ({{chave}}). Filtro opcional: ?channel=whatsapp|email|campaign" })
  variables(@Query("channel") channel?: string) {
    return this.listVariables.execute(parseChannel(channel, false)).value.variables;
  }

  @Post("render")
  @HttpCode(200)
  @ApiOperation({
    summary: "Resolve as {{variáveis}} de um ou mais textos para um registro (lead/contato/organização/parceiro) ou com dados de exemplo (sample: true)",
  })
  async render(@Body() body: RenderBody, @CurrentUser() user: AuthenticatedUser) {
    const result = await this.renderTemplate.execute({
      texts: parseTexts(body),
      entity: parseEntity(body),
      sample: body.sample === true,
      fallback: parseStringMap(body.fallback, "fallback"),
      overrides: parseStringMap(body.overrides, "overrides"),
      recipientName: typeof body.recipientName === "string" ? body.recipientName : undefined,
      channel: parseChannel(body.channel, false),
      format: body.format === "html" ? "html" : "text",
      requesterId: user.id,
      requesterRole: user.role ?? "sdr",
    });
    if (result.isLeft()) throw new NotFoundException(result.value.message);
    return result.value;
  }

  @Post("validate")
  @HttpCode(200)
  @ApiOperation({ summary: "Valida um template: chaves desconhecidas e placeholders em [Colchetes]" })
  validate(@Body() body: ValidateBody) {
    return this.validateTemplate.execute(parseTexts(body), parseChannel(body.channel, true)!).value;
  }
}
