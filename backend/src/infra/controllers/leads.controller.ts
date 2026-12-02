import {
  Body,
  Controller,
  BadRequestException,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
  ApiProperty,
  ApiPropertyOptional,
} from "@nestjs/swagger";
import { JwtAuthGuard } from "@/infra/auth/guards/jwt-auth.guard";
import { parsePatchDate } from "./shared/parse-patch-date";
import { CurrentUser } from "@/infra/auth/decorators/current-user.decorator";
import type { AuthenticatedUser } from "@/infra/auth/jwt.types";
import { Left } from "@/core/either";
import {
  FindOrCreateGooglePlacesSearchUseCase,
  UpdateGooglePlacesSearchUseCase,
  CheckLeadGoogleIdExistsUseCase,
} from "@/domain/leads/application/use-cases/google-places-searches.use-cases";
import { GooglePlacesPort, PlacesRateLimitError } from "@/domain/leads/application/ports/google-places.port";
import { GetLeadsUseCase } from "@/domain/leads/application/use-cases/get-leads.use-case";
import { GetLeadByIdUseCase } from "@/domain/leads/application/use-cases/get-lead-by-id.use-case";
import { CreateLeadUseCase, type CreateLeadInput } from "@/domain/leads/application/use-cases/create-lead.use-case";
import { UpdateLeadUseCase, type UpdateLeadInput } from "@/domain/leads/application/use-cases/update-lead.use-case";
import { DeleteLeadUseCase } from "@/domain/leads/application/use-cases/delete-lead.use-case";
import { ArchiveLeadUseCase } from "@/domain/leads/application/use-cases/archive-lead.use-case";
import { UnarchiveLeadUseCase } from "@/domain/leads/application/use-cases/unarchive-lead.use-case";
import { QualifyLeadUseCase } from "@/domain/leads/application/use-cases/qualify-lead.use-case";
import { BulkArchiveLeadsUseCase } from "@/domain/leads/application/use-cases/bulk-archive-leads.use-case";
import {
  GetLeadContactsUseCase,
  CreateLeadContactUseCase,
  UpdateLeadContactUseCase,
  DeleteLeadContactUseCase,
  ToggleLeadContactActiveUseCase,
} from "@/domain/leads/application/use-cases/lead-contacts.use-cases";
import {
  UpdateLeadActivityOrderUseCase,
  ResetLeadActivityOrderUseCase,
} from "@/domain/leads/application/use-cases/update-lead-activity-order.use-case";
import { GetLeadsForSelectUseCase } from "@/domain/leads/application/use-cases/get-leads-for-select.use-case";
import { GetLeadSourceGroupsUseCase } from "@/domain/leads/application/use-cases/get-lead-source-groups.use-case";
import { GetLeadSegmentsUseCase } from "@/domain/leads/application/use-cases/get-lead-segments.use-case";
import {
  GetLeadDropdownOptionsUseCase,
  CreateLeadDropdownOptionUseCase,
} from "@/domain/leads/application/use-cases/lead-dropdown-options.use-cases";
import type { Lead } from "@/domain/leads/enterprise/entities/lead";

/* ─── DTOs ──────────────────────────────────────────────────────────────── */

class CreateLeadDto {
  @ApiProperty({ example: "Empresa XPTO Ltda", description: "Nome fantasia da empresa" })
  businessName!: string;

  @ApiPropertyOptional({ example: "Empresa XPTO Comércio e Serviços Ltda" })
  registeredName?: string;

  @ApiPropertyOptional({ example: "2020-01-15", description: "Data de fundação (YYYY-MM-DD)" })
  foundationDate?: string;

  @ApiPropertyOptional({ example: "12.345.678/0001-99" })
  companyRegistrationID?: string;

  @ApiPropertyOptional({ example: "Rua das Flores, 123" })
  address?: string;

  @ApiPropertyOptional({ example: "São Paulo" })
  city?: string;

  @ApiPropertyOptional({ example: "SP" })
  state?: string;

  @ApiPropertyOptional({ example: "Brasil" })
  country?: string;

  @ApiPropertyOptional({ example: "01310-100" })
  zipCode?: string;

  @ApiPropertyOptional()
  vicinity?: string;

  @ApiPropertyOptional({ example: "+5511999999999" })
  phone?: string;

  @ApiPropertyOptional({ example: "+5511999999998", description: "Segundo telefone" })
  phone2?: string;

  @ApiPropertyOptional({ example: "+5511999999999" })
  whatsapp?: string;

  @ApiPropertyOptional({ example: "https://empresa.com.br" })
  website?: string;

  @ApiPropertyOptional({ example: "contato@empresa.com.br" })
  email?: string;

  @ApiPropertyOptional({ example: "@empresa" })
  instagram?: string;

  @ApiPropertyOptional({ example: "https://linkedin.com/company/empresa" })
  linkedin?: string;

  @ApiPropertyOptional()
  facebook?: string;

  @ApiPropertyOptional()
  twitter?: string;

  @ApiPropertyOptional()
  tiktok?: string;

  @ApiPropertyOptional()
  googleId?: string;

  @ApiPropertyOptional()
  categories?: string;

  @ApiPropertyOptional({ example: 4.5 })
  rating?: number;

  @ApiPropertyOptional()
  priceLevel?: number;

  @ApiPropertyOptional()
  userRatingsTotal?: number;

  @ApiPropertyOptional({ example: false })
  permanentlyClosed?: boolean;

  @ApiPropertyOptional()
  types?: string;

  @ApiPropertyOptional()
  companyOwner?: string;

  @ApiPropertyOptional({ example: "pequena" })
  companySize?: string;

  @ApiPropertyOptional()
  revenue?: number;

  @ApiPropertyOptional()
  employeesCount?: number;

  @ApiPropertyOptional()
  description?: string;

  @ApiPropertyOptional()
  equityCapital?: number;

  @ApiPropertyOptional()
  businessStatus?: string;

  @ApiPropertyOptional({ description: "JSON string or array of language objects" })
  languages?: string;

  @ApiPropertyOptional({ description: "Idioma de comunicação para campanhas: pt | en | es | it" })
  commLanguage?: string;

  @ApiPropertyOptional({ example: "cold", enum: ["cold", "warm", "hot"] })
  quality?: string;

  @ApiPropertyOptional()
  searchTerm?: string;

  @ApiPropertyOptional()
  fieldsFilled?: number;

  @ApiPropertyOptional()
  category?: string;

  @ApiPropertyOptional()
  radius?: number;

  @ApiPropertyOptional()
  socialMedia?: string;

  @ApiPropertyOptional()
  metaAds?: string;

  @ApiPropertyOptional()
  googleAds?: string;

  @ApiPropertyOptional({ example: 3 })
  starRating?: number;

  @ApiPropertyOptional()
  latitude?: number;

  @ApiPropertyOptional()
  longitude?: number;

  @ApiPropertyOptional()
  googleMapsUrl?: string;

  @ApiPropertyOptional({ description: "JSON string of opening hours array" })
  openingHours?: string;

  @ApiPropertyOptional()
  googlePlacesSearchId?: string;

  @ApiPropertyOptional({ example: "new", enum: ["new", "contacted", "qualified", "disqualified"] })
  status?: string;

  @ApiPropertyOptional({ example: false })
  isArchived?: boolean;

  @ApiPropertyOptional({ example: false })
  isProspect?: boolean;

  @ApiPropertyOptional()
  source?: string;

  @ApiPropertyOptional({ example: "Materiais de Construção", description: "Segmento comercial" })
  segment?: string;

  @ApiPropertyOptional({ example: "Sociedade Limitada", description: "Natureza jurídica" })
  legalNature?: string;

  @ApiPropertyOptional({ example: "Matriz", enum: ["Matriz", "Filial"], description: "Tipo de filial" })
  branchType?: string;

  @ApiPropertyOptional({ example: false, description: "Optante pelo Simples Nacional" })
  simplesNacional?: boolean;

  @ApiPropertyOptional({ example: false, description: "Microempreendedor Individual" })
  isMei?: boolean;

  @ApiPropertyOptional({ example: "R$ 360 mil a R$ 4,8 milhões", description: "Faixa de faturamento" })
  revenueRange?: string;

  @ApiPropertyOptional({ example: "MatConstrPetropolis270426", description: "Grupo/lote de importação" })
  sourceGroup?: string;

  @ApiPropertyOptional()
  referredByPartnerId?: string;

  @ApiPropertyOptional()
  primaryCNAEId?: string;

  @ApiPropertyOptional()
  internationalActivity?: string;

  @ApiPropertyOptional()
  driveFolderId?: string;

  @ApiPropertyOptional()
  inOperationsAt?: string;

  // Relations
  @ApiPropertyOptional({ type: [String], description: "IDs dos labels a conectar" })
  labelIds?: string[];

  @ApiPropertyOptional({ description: "ID do ICP a vincular" })
  icpId?: string;

  @ApiPropertyOptional({ description: "Contatos inline a criar junto com o lead" })
  contacts?: Array<{
    name: string;
    email?: string;
    phone?: string;
    whatsapp?: string;
    linkedin?: string;
    instagram?: string;
    role?: string;
    isPrimary?: boolean;
    languages?: string;
    commLanguage?: string;
  }>;
}

class UpdateLeadDto {
  @ApiPropertyOptional()
  businessName?: string;

  @ApiPropertyOptional()
  registeredName?: string;

  @ApiPropertyOptional()
  foundationDate?: string;

  @ApiPropertyOptional()
  companyRegistrationID?: string;

  @ApiPropertyOptional()
  address?: string;

  @ApiPropertyOptional()
  city?: string;

  @ApiPropertyOptional()
  state?: string;

  @ApiPropertyOptional()
  country?: string;

  @ApiPropertyOptional()
  zipCode?: string;

  @ApiPropertyOptional()
  vicinity?: string;

  @ApiPropertyOptional()
  phone?: string;

  @ApiPropertyOptional()
  phone2?: string;

  @ApiPropertyOptional()
  whatsapp?: string;

  @ApiPropertyOptional()
  website?: string;

  @ApiPropertyOptional()
  email?: string;

  @ApiPropertyOptional()
  instagram?: string;

  @ApiPropertyOptional()
  linkedin?: string;

  @ApiPropertyOptional()
  facebook?: string;

  @ApiPropertyOptional()
  twitter?: string;

  @ApiPropertyOptional()
  tiktok?: string;

  @ApiPropertyOptional()
  companyOwner?: string;

  @ApiPropertyOptional()
  companySize?: string;

  @ApiPropertyOptional()
  revenue?: number;

  @ApiPropertyOptional()
  employeesCount?: number;

  @ApiPropertyOptional()
  description?: string;

  @ApiPropertyOptional()
  equityCapital?: number;

  @ApiPropertyOptional()
  businessStatus?: string;

  @ApiPropertyOptional()
  languages?: string;

  @ApiPropertyOptional({ description: "Idioma de comunicação para campanhas: pt | en | es | it" })
  commLanguage?: string;

  @ApiPropertyOptional({ enum: ["cold", "warm", "hot"] })
  quality?: string;

  @ApiPropertyOptional()
  socialMedia?: string;

  @ApiPropertyOptional()
  metaAds?: string;

  @ApiPropertyOptional()
  googleAds?: string;

  @ApiPropertyOptional()
  starRating?: number;

  @ApiPropertyOptional()
  rating?: number;

  @ApiPropertyOptional()
  userRatingsTotal?: number;

  @ApiPropertyOptional()
  googleId?: string;

  @ApiPropertyOptional()
  categories?: string;

  @ApiPropertyOptional()
  types?: string;

  @ApiPropertyOptional()
  googleMapsUrl?: string;

  @ApiPropertyOptional()
  latitude?: number;

  @ApiPropertyOptional()
  longitude?: number;

  @ApiPropertyOptional()
  searchTerm?: string;

  @ApiPropertyOptional({ enum: ["new", "contacted", "qualified", "disqualified"] })
  status?: string;

  @ApiPropertyOptional()
  isArchived?: boolean;

  @ApiPropertyOptional()
  isProspect?: boolean;

  @ApiPropertyOptional()
  source?: string;

  @ApiPropertyOptional()
  segment?: string;

  @ApiPropertyOptional()
  legalNature?: string;

  @ApiPropertyOptional()
  branchType?: string;

  @ApiPropertyOptional()
  simplesNacional?: boolean;

  @ApiPropertyOptional()
  isMei?: boolean;

  @ApiPropertyOptional()
  revenueRange?: string;

  @ApiPropertyOptional()
  sourceGroup?: string;

  @ApiPropertyOptional()
  primaryCNAEId?: string;

  @ApiPropertyOptional()
  internationalActivity?: string;

  @ApiPropertyOptional()
  referredByPartnerId?: string;

  @ApiPropertyOptional()
  driveFolderId?: string;

  @ApiPropertyOptional()
  inOperationsAt?: string;

  @ApiPropertyOptional()
  activityOrder?: string;

  @ApiPropertyOptional({ nullable: true })
  notes?: string | null;

  @ApiPropertyOptional({ nullable: true })
  parentLeadId?: string | null;

  // Relations
  @ApiPropertyOptional({ type: [String], description: "IDs dos labels (substitui todos)" })
  labelIds?: string[];

  @ApiPropertyOptional({ nullable: true, description: "ID do ICP (null = remover)" })
  icpId?: string | null;
}

class ArchiveLeadDto {
  @ApiPropertyOptional({ example: "Sem potencial no momento", description: "Motivo do arquivamento" })
  reason?: string;
}

class BulkArchiveLeadsDto {
  @ApiProperty({ type: [String], description: "IDs dos leads a arquivar" })
  ids!: string[];

  @ApiPropertyOptional({ example: "Sem potencial no momento" })
  reason?: string;
}

class CreateLeadContactDto {
  @ApiProperty({ example: "Ana Silva" })
  name!: string;

  @ApiPropertyOptional({ example: "CEO" })
  role?: string;

  @ApiPropertyOptional({ example: "ana@empresa.com" })
  email?: string;

  @ApiPropertyOptional({ example: "+5511999990000" })
  phone?: string;

  @ApiPropertyOptional()
  whatsapp?: string;

  @ApiPropertyOptional()
  linkedin?: string;

  @ApiPropertyOptional()
  instagram?: string;

  @ApiPropertyOptional({ example: false })
  isPrimary?: boolean;

  @ApiPropertyOptional()
  languages?: string;

  @ApiPropertyOptional({ description: "Idioma de comunicação: pt | en | es | it" })
  commLanguage?: string;
}

class UpdateLeadContactDto {
  @ApiPropertyOptional()
  name?: string;

  @ApiPropertyOptional()
  role?: string;

  @ApiPropertyOptional()
  email?: string;

  @ApiPropertyOptional()
  phone?: string;

  @ApiPropertyOptional()
  whatsapp?: string;

  @ApiPropertyOptional()
  linkedin?: string;

  @ApiPropertyOptional()
  instagram?: string;

  @ApiPropertyOptional()
  isPrimary?: boolean;

  @ApiPropertyOptional()
  languages?: string;

  @ApiPropertyOptional({ description: "Idioma de comunicação: pt | en | es | it" })
  commLanguage?: string;
}

/* ─── Helpers ─────────────────────────────────────────────────────────────── */

function handleError(err: Left<Error, unknown>): never {
  const msg = err.value.message;
  const name = (err.value as { name?: string }).name ?? "";
  if (msg.includes("não encontrado") || name.includes("NotFound")) throw new NotFoundException(msg);
  if (msg.includes("Acesso negado") || name.includes("Forbidden")) throw new ForbiddenException(msg);
  if (msg.includes("Não autorizado")) throw new UnauthorizedException(msg);
  // Erros de validação de entrada (ex.: CNPJ inválido) → 400, não 500.
  if (name === "InvalidCnpjError" || msg.includes("CNPJ inválido")) throw new BadRequestException(msg);
  throw new Error(msg);
}

function serialize(lead: Lead) {
  return {
    id: lead.id.toString(),
    ownerId: lead.ownerId,
    businessName: lead.businessName,
    registeredName: lead.registeredName,
    foundationDate: lead.foundationDate,
    companyRegistrationID: lead.companyRegistrationID,
    address: lead.address,
    city: lead.city,
    state: lead.state,
    country: lead.country,
    zipCode: lead.zipCode,
    vicinity: lead.vicinity,
    phone: lead.phone,
    phone2: lead.phone2,
    whatsapp: lead.whatsapp,
    whatsappVerified: lead.whatsappVerified,
    whatsappVerifiedAt: lead.whatsappVerifiedAt,
    whatsappVerifiedNumber: lead.whatsappVerifiedNumber,
    phoneValid: lead.phoneValid,
    phoneType: lead.phoneType,
    phone2Valid: lead.phone2Valid,
    phone2Type: lead.phone2Type,
    whatsappPhoneValid: lead.whatsappPhoneValid,
    whatsappPhoneType: lead.whatsappPhoneType,
    emailVerified: lead.emailVerified,
    emailVerifiedAt: lead.emailVerifiedAt,
    emailVerificationStatus: lead.emailVerificationStatus,
    emailVerificationReason: lead.emailVerificationReason,
    website: lead.website,
    email: lead.email,
    instagram: lead.instagram,
    linkedin: lead.linkedin,
    facebook: lead.facebook,
    twitter: lead.twitter,
    tiktok: lead.tiktok,
    googleId: lead.googleId,
    categories: lead.categories,
    rating: lead.rating,
    priceLevel: lead.priceLevel,
    userRatingsTotal: lead.userRatingsTotal,
    permanentlyClosed: lead.permanentlyClosed,
    types: lead.types,
    companyOwner: lead.companyOwner,
    companySize: lead.companySize,
    revenue: lead.revenue,
    employeesCount: lead.employeesCount,
    description: lead.description,
    equityCapital: lead.equityCapital,
    businessStatus: lead.businessStatus,
    languages: lead.languages,
    commLanguage: lead.commLanguage,
    primaryActivity: lead.primaryActivity,
    secondaryActivities: lead.secondaryActivities,
    primaryCNAEId: lead.primaryCNAEId,
    internationalActivity: lead.internationalActivity,
    source: lead.source,
    segment: lead.segment,
    legalNature: lead.legalNature,
    branchType: lead.branchType,
    simplesNacional: lead.simplesNacional,
    isMei: lead.isMei,
    revenueRange: lead.revenueRange,
    sourceGroup: lead.sourceGroup,
    quality: lead.quality,
    searchTerm: lead.searchTerm,
    fieldsFilled: lead.fieldsFilled,
    category: lead.category,
    radius: lead.radius,
    socialMedia: lead.socialMedia,
    metaAds: lead.metaAds,
    googleAds: lead.googleAds,
    starRating: lead.starRating,
    latitude: lead.latitude,
    longitude: lead.longitude,
    googleMapsUrl: lead.googleMapsUrl,
    openingHours: lead.openingHours,
    googlePlacesSearchId: lead.googlePlacesSearchId,
    status: lead.status,
    isArchived: lead.isArchived,
    archivedAt: lead.archivedAt,
    archivedReason: lead.archivedReason,
    isProspect: lead.isProspect,
    convertedAt: lead.convertedAt,
    convertedToOrganizationId: lead.convertedToOrganizationId,
    referredByPartnerId: lead.referredByPartnerId,
    activityOrder: lead.activityOrder,
    driveFolderId: lead.driveFolderId,
    inOperationsAt: lead.inOperationsAt,
    agentSummary: lead.agentSummary,
    agentUpdatedFields: lead.agentUpdatedFields,
    agentResearchAt: lead.agentResearchAt,
    notes: lead.notes,
    parentLeadId: lead.parentLeadId,
    createdAt: lead.createdAt,
    updatedAt: lead.updatedAt,
  };
}

/* ─── Controller ─────────────────────────────────────────────────────────── */

@ApiTags("Leads")
@ApiBearerAuth("JWT")
@Controller("leads")
@UseGuards(JwtAuthGuard)
export class LeadsController {
  constructor(
    private readonly getLeads: GetLeadsUseCase,
    private readonly getLeadById: GetLeadByIdUseCase,
    private readonly createLead: CreateLeadUseCase,
    private readonly updateLead: UpdateLeadUseCase,
    private readonly deleteLead: DeleteLeadUseCase,
    private readonly archiveLead: ArchiveLeadUseCase,
    private readonly unarchiveLead: UnarchiveLeadUseCase,
    private readonly qualifyLead: QualifyLeadUseCase,
    private readonly bulkArchiveLeads: BulkArchiveLeadsUseCase,
    private readonly getLeadContacts: GetLeadContactsUseCase,
    private readonly createLeadContact: CreateLeadContactUseCase,
    private readonly updateLeadContact: UpdateLeadContactUseCase,
    private readonly deleteLeadContact: DeleteLeadContactUseCase,
    private readonly toggleLeadContact: ToggleLeadContactActiveUseCase,
    private readonly updateActivityOrder: UpdateLeadActivityOrderUseCase,
    private readonly resetActivityOrder: ResetLeadActivityOrderUseCase,
    private readonly getLeadsForSelect: GetLeadsForSelectUseCase,
    private readonly getLeadSourceGroups: GetLeadSourceGroupsUseCase,
    private readonly getLeadSegments: GetLeadSegmentsUseCase,
    private readonly getLeadDropdownOptions: GetLeadDropdownOptionsUseCase,
    private readonly createLeadDropdownOption: CreateLeadDropdownOptionUseCase,
    private readonly findOrCreateGoogleSearch: FindOrCreateGooglePlacesSearchUseCase,
    private readonly updateGoogleSearch: UpdateGooglePlacesSearchUseCase,
    private readonly checkGoogleId: CheckLeadGoogleIdExistsUseCase,
    private readonly googlePlaces: GooglePlacesPort,
  ) {}

  @Get("for-select")
  @ApiOperation({ summary: "Listar leads com contatos para seleção em formulários" })
  async listForSelect(@CurrentUser() user: AuthenticatedUser) {
    const result = await this.getLeadsForSelect.execute(user.id, user.role ?? "sdr");
    return result.value.leads;
  }

  @Get("dropdown-options")
  @ApiOperation({ summary: "Listar opções customizadas de dropdown por categoria" })
  @ApiQuery({ name: "category", required: true, description: "Categoria da opção (ex: website_platform)" })
  async listDropdownOptions(
    @Query("category") category: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const result = await this.getLeadDropdownOptions.execute(user.id, category);
    return result.value.options;
  }

  @Post("dropdown-options")
  @HttpCode(201)
  @ApiOperation({ summary: "Criar opção customizada de dropdown" })
  async addDropdownOption(
    @Body() body: { name: string; category: string },
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const result = await this.createLeadDropdownOption.execute({
      name: body.name,
      category: body.category,
      ownerId: user.id,
    });
    if (result.isLeft()) throw new Error(result.value.message);
    return result.value.option;
  }

  @Get()
  @ApiOperation({ summary: "Listar leads", description: "Retorna todos os leads acessíveis pelo usuário autenticado. Admin vê todos." })
  @ApiQuery({ name: "search", required: false, description: "Busca por nome, email ou telefone" })
  @ApiQuery({ name: "contactSearch", required: false, description: "Busca por nome ou email de contato vinculado ao lead" })
  @ApiQuery({ name: "status", required: false, enum: ["new", "contacted", "qualified", "disqualified"], description: "Filtrar por status" })
  @ApiQuery({ name: "quality", required: false, enum: ["cold", "warm", "hot"], description: "Filtrar por qualidade" })
  @ApiQuery({ name: "isArchived", required: false, description: "Filtrar arquivados (true/false)" })
  @ApiQuery({ name: "isProspect", required: false, description: "Filtrar prospects (true/false)" })
  @ApiQuery({ name: "owner", required: false, description: "Filtrar por dono (admin only: 'all', 'mine', ou userId)" })
  @ApiQuery({ name: "icpId", required: false, description: "Filtrar leads vinculados ao ICP informado" })
  @ApiQuery({ name: "hasCadence", required: false, enum: ["yes", "no"], description: "Filtrar leads com (yes) ou sem (no) cadência" })
  @ApiQuery({ name: "hasDeepResearch", required: false, enum: ["yes", "no"], description: "Filtrar leads com (yes) ou sem (no) pesquisa do agente IA" })
  @ApiQuery({ name: "sourceGroup", required: false, description: "Filtrar leads pelo grupo/lote de importação" })
  @ApiQuery({ name: "segment", required: false, description: "Filtrar pelo segmento (sem diferenciar maiúsculas); \"__none__\" = sem segmento" })
  @ApiQuery({ name: "dateFrom", required: false, description: "Filtrar leads capturados a partir desta data (YYYY-MM-DD ou ISO datetime)" })
  @ApiQuery({ name: "dateTo", required: false, description: "Filtrar leads capturados até esta data (YYYY-MM-DD ou ISO datetime)" })
  @ApiQuery({ name: "page", required: false, type: Number, description: "Página (default: 1)" })
  @ApiQuery({ name: "pageSize", required: false, type: Number, description: "Itens por página (default: 50, max: 200)" })
  @ApiQuery({ name: "sortBy", required: false, enum: ["businessName", "city", "quality", "status", "hasCadence", "starRating"], description: "Campo de ordenação" })
  @ApiQuery({ name: "sortDir", required: false, enum: ["asc", "desc"], description: "Direção da ordenação" })
  @ApiResponse({ status: 200, description: "Lista de leads com relações e paginação" })
  @ApiResponse({ status: 401, description: "Token inválido ou ausente" })
  async list(
    @Query("search") search?: string,
    @Query("contactSearch") contactSearch?: string,
    @Query("status") status?: string,
    @Query("quality") quality?: string,
    @Query("isArchived") isArchivedStr?: string,
    @Query("includeConverted") includeConvertedStr?: string,
    @Query("isProspect") isProspectStr?: string,
    @Query("owner") owner?: string,
    @Query("icpId") icpId?: string,
    @Query("hasCadence") hasCadence?: string,
    @Query("hasDeepResearch") hasDeepResearch?: string,
    @Query("sourceGroup") sourceGroup?: string,
    @Query("segment") segment?: string,
    @Query("dateFrom") dateFrom?: string,
    @Query("dateTo") dateTo?: string,
    @Query("page") pageStr?: string,
    @Query("pageSize") pageSizeStr?: string,
    @Query("sortBy") sortBy?: string,
    @Query("sortDir") sortDir?: string,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    const isArchived =
      isArchivedStr === "true" ? true : isArchivedStr === "false" ? false : undefined;
    const isProspect =
      isProspectStr === "true" ? true : isProspectStr === "false" ? false : undefined;
    const page = pageStr ? parseInt(pageStr, 10) : undefined;
    const pageSize = pageSizeStr ? parseInt(pageSizeStr, 10) : undefined;
    const hasCadenceFilter =
      hasCadence === "yes" ? "yes" : hasCadence === "no" ? "no" : undefined;
    const hasDeepResearchFilter =
      hasDeepResearch === "yes" ? "yes" : hasDeepResearch === "no" ? "no" : undefined;

    const result = await this.getLeads.execute({
      requesterId: user!.id,
      requesterRole: user!.role ?? "sdr",
      filters: {
        search,
        contactSearch,
        status,
        quality,
        isArchived,
        includeConverted: includeConvertedStr === "true",
        isProspect,
        ownerIdFilter: owner,
        icpId,
        hasCadence: hasCadenceFilter,
        hasDeepResearch: hasDeepResearchFilter,
        sourceGroup,
        segment,
        dateFrom,
        dateTo,
        page,
        pageSize,
        sortBy: (["businessName", "city", "quality", "status", "hasCadence", "starRating"].includes(sortBy ?? "") ? sortBy : undefined) as "businessName" | "city" | "quality" | "status" | "hasCadence" | "starRating" | undefined,
        sortDir: sortDir === "asc" ? "asc" : sortDir === "desc" ? "desc" : undefined,
      },
    });
    return result.unwrap();
  }

  @Get("source-groups")
  @ApiOperation({ summary: "Listar grupos de importação distintos", description: "Retorna os valores únicos de sourceGroup dos leads acessíveis pelo usuário." })
  @ApiResponse({ status: 200, description: "Array de strings com os grupos disponíveis" })
  async listSourceGroups(@CurrentUser() user: AuthenticatedUser) {
    return this.getLeadSourceGroups.execute(user.id, user.role ?? "sdr");
  }

  @Get("segments")
  @ApiOperation({ summary: "Listar segmentos distintos", description: "Valores únicos de segment dos leads acessíveis (sem repetir variações de maiúsculas), para o filtro da lista." })
  @ApiResponse({ status: 200, description: "Array de strings com os segmentos" })
  async listSegments(@CurrentUser() user: AuthenticatedUser) {
    return this.getLeadSegments.execute(user.id, user.role ?? "sdr");
  }

  @Get("check-google-id")
  @ApiOperation({ summary: "Verificar se já existe lead com este googleId" })
  @ApiQuery({ name: "googleId", required: true })
  async checkGoogleIdExists(@Query("googleId") googleId: string) {
    const result = await this.checkGoogleId.execute(googleId);
    return result.value;
  }

  @Get(":id")
  @ApiOperation({ summary: "Buscar lead por ID com relações completas" })
  @ApiParam({ name: "id", description: "ID do lead" })
  @ApiResponse({ status: 200, description: "Lead encontrado com contatos, atividades, perfil tech e CNAEs" })
  @ApiResponse({ status: 401, description: "Token inválido ou ausente" })
  @ApiResponse({ status: 404, description: "Lead não encontrado" })
  async get(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    const result = await this.getLeadById.execute({
      id,
      requesterId: user.id,
      requesterRole: user.role ?? "sdr",
    });
    if (result.isLeft()) handleError(result);
    return result.value.lead;
  }

  @Post()
  @HttpCode(201)
  @ApiOperation({ summary: "Criar lead" })
  @ApiBody({ type: CreateLeadDto })
  @ApiResponse({ status: 201, description: "Lead criado com sucesso" })
  @ApiResponse({ status: 401, description: "Token inválido ou ausente" })
  async create(@Body() body: CreateLeadDto, @CurrentUser() user: AuthenticatedUser) {
    const result = await this.createLead.execute({
      ...body,
      ownerId: user.id,
      foundationDate: body.foundationDate ? new Date(body.foundationDate) : undefined,
      inOperationsAt: body.inOperationsAt ? new Date(body.inOperationsAt) : undefined,
    });
    if (result.isLeft()) handleError(result);
    return serialize(result.value.lead);
  }

  @Patch("bulk-archive")
  @HttpCode(200)
  @ApiOperation({ summary: "Arquivar múltiplos leads" })
  @ApiBody({ type: BulkArchiveLeadsDto })
  @ApiResponse({ status: 200, description: "Resultado do arquivamento em lote" })
  async bulkArchive(@Body() body: BulkArchiveLeadsDto, @CurrentUser() user: AuthenticatedUser) {
    const result = await this.bulkArchiveLeads.execute({
      ids: body.ids,
      requesterId: user.id,
      requesterRole: user.role ?? "sdr",
      reason: body.reason,
    });
    return result.value;
  }

  @Patch(":id")
  @HttpCode(200)
  @ApiOperation({ summary: "Atualizar lead" })
  @ApiParam({ name: "id", description: "ID do lead" })
  @ApiBody({ type: UpdateLeadDto })
  @ApiResponse({ status: 200, description: "Lead atualizado" })
  @ApiResponse({ status: 401, description: "Token inválido ou ausente" })
  @ApiResponse({ status: 404, description: "Lead não encontrado" })
  async update(
    @Param("id") id: string,
    @Body() body: UpdateLeadDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const result = await this.updateLead.execute({
      ...body,
      id,
      requesterId: user.id,
      requesterRole: user.role ?? "sdr",
      foundationDate: parsePatchDate(body as Record<string, unknown>, "foundationDate"),
      inOperationsAt: parsePatchDate(body as Record<string, unknown>, "inOperationsAt"),
    });
    if (result.isLeft()) handleError(result);
    return serialize(result.value.lead);
  }

  @Delete(":id")
  @HttpCode(204)
  @ApiOperation({ summary: "Deletar lead" })
  @ApiParam({ name: "id", description: "ID do lead" })
  @ApiResponse({ status: 204, description: "Lead deletado com sucesso" })
  @ApiResponse({ status: 401, description: "Token inválido ou ausente" })
  @ApiResponse({ status: 404, description: "Lead não encontrado" })
  async remove(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    const result = await this.deleteLead.execute({
      id,
      requesterId: user.id,
      requesterRole: user.role ?? "sdr",
    });
    if (result.isLeft()) handleError(result);
  }

  @Patch(":id/archive")
  @HttpCode(200)
  @ApiOperation({ summary: "Arquivar lead" })
  @ApiParam({ name: "id", description: "ID do lead" })
  @ApiBody({ type: ArchiveLeadDto, required: false })
  @ApiResponse({ status: 200, description: "Lead arquivado" })
  @ApiResponse({ status: 401, description: "Token inválido ou ausente" })
  @ApiResponse({ status: 404, description: "Lead não encontrado" })
  async archive(
    @Param("id") id: string,
    @Body() body: { reason?: string },
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const result = await this.archiveLead.execute({
      id,
      requesterId: user.id,
      requesterRole: user.role ?? "sdr",
      reason: body?.reason,
    });
    if (result.isLeft()) handleError(result);
    return serialize(result.value.lead);
  }

  @Patch(":id/unarchive")
  @HttpCode(200)
  @ApiOperation({ summary: "Desarquivar lead" })
  @ApiParam({ name: "id", description: "ID do lead" })
  @ApiResponse({ status: 200, description: "Lead desarquivado" })
  @ApiResponse({ status: 401, description: "Token inválido ou ausente" })
  @ApiResponse({ status: 404, description: "Lead não encontrado" })
  async unarchive(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    const result = await this.unarchiveLead.execute({
      id,
      requesterId: user.id,
      requesterRole: user.role ?? "sdr",
    });
    if (result.isLeft()) handleError(result);
    return serialize(result.value.lead);
  }

  @Patch(":id/qualify")
  @HttpCode(200)
  @ApiOperation({ summary: "Qualificar lead" })
  @ApiParam({ name: "id", description: "ID do lead" })
  @ApiResponse({ status: 200, description: "Lead qualificado" })
  @ApiResponse({ status: 403, description: "Sem permissão" })
  @ApiResponse({ status: 404, description: "Lead não encontrado" })
  async qualify(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    const result = await this.qualifyLead.execute({
      id,
      requesterId: user.id,
      requesterRole: user.role ?? "sdr",
    });
    if (result.isLeft()) handleError(result);
  }

  /* ─── Activity Order ─────────────────────────────────────────────────────── */

  @Patch(":id/activity-order")
  @HttpCode(204)
  @ApiOperation({ summary: "Definir ordem das atividades do lead" })
  @ApiParam({ name: "id", description: "ID do lead" })
  @ApiBody({ schema: { properties: { activityIds: { type: "array", items: { type: "string" } } } } })
  async setActivityOrder(
    @Param("id") id: string,
    @Body("activityIds") activityIds: string[],
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const result = await this.updateActivityOrder.execute({
      leadId: id,
      activityIds,
      requesterId: user.id,
      requesterRole: user.role ?? "sdr",
    });
    if (result.isLeft()) handleError(result);
  }

  @Delete(":id/activity-order")
  @HttpCode(204)
  @ApiOperation({ summary: "Resetar ordem das atividades do lead" })
  @ApiParam({ name: "id", description: "ID do lead" })
  async resetActivityOrderRoute(
    @Param("id") id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const result = await this.resetActivityOrder.execute({
      leadId: id,
      requesterId: user.id,
      requesterRole: user.role ?? "sdr",
    });
    if (result.isLeft()) handleError(result);
  }

  /* ─── Lead Contacts ──────────────────────────────────────────────────────── */

  @Get(":id/contacts")
  @ApiOperation({ summary: "Listar contatos do lead" })
  @ApiParam({ name: "id", description: "ID do lead" })
  async listContacts(@Param("id") id: string) {
    const result = await this.getLeadContacts.execute({ leadId: id });
    return result.value;
  }

  @Post(":id/contacts")
  @HttpCode(201)
  @ApiOperation({ summary: "Criar contato no lead" })
  @ApiParam({ name: "id", description: "ID do lead" })
  @ApiBody({ type: CreateLeadContactDto })
  async addContact(@Param("id") id: string, @Body() body: CreateLeadContactDto) {
    const languages = Array.isArray(body.languages)
      ? JSON.stringify(body.languages)
      : body.languages;
    const result = await this.createLeadContact.execute({ leadId: id, ...body, languages });
    if (result.isLeft()) handleError(result);
    return result.value;
  }

  @Patch(":id/contacts/:contactId")
  @HttpCode(200)
  @ApiOperation({ summary: "Atualizar contato do lead" })
  @ApiParam({ name: "id", description: "ID do lead" })
  @ApiParam({ name: "contactId", description: "ID do contato" })
  @ApiBody({ type: UpdateLeadContactDto })
  async updateContact(
    @Param("contactId") contactId: string,
    @Body() body: UpdateLeadContactDto,
  ) {
    const languages = Array.isArray(body.languages)
      ? JSON.stringify(body.languages)
      : body.languages;
    const result = await this.updateLeadContact.execute({ id: contactId, ...body, languages });
    if (result.isLeft()) handleError(result);
    return result.value;
  }

  @Delete(":id/contacts/:contactId")
  @HttpCode(204)
  @ApiOperation({ summary: "Deletar contato do lead" })
  @ApiParam({ name: "id", description: "ID do lead" })
  @ApiParam({ name: "contactId", description: "ID do contato" })
  async removeContact(@Param("contactId") contactId: string) {
    const result = await this.deleteLeadContact.execute({ id: contactId });
    if (result.isLeft()) handleError(result);
  }

  @Patch(":id/contacts/:contactId/toggle")
  @HttpCode(200)
  @ApiOperation({ summary: "Ativar/desativar contato do lead" })
  @ApiParam({ name: "id", description: "ID do lead" })
  @ApiParam({ name: "contactId", description: "ID do contato" })
  async toggleContact(@Param("contactId") contactId: string) {
    const result = await this.toggleLeadContact.execute({ id: contactId });
    if (result.isLeft()) handleError(result);
    return result.value;
  }

  @Post("google-places-searches/find-or-create")
  @ApiBearerAuth("JWT")
  @UseGuards(JwtAuthGuard)
  @HttpCode(200)
  @ApiOperation({ summary: "Encontrar ou criar perfil de busca Google Places" })
  async findOrCreateSearch(
    @Body() body: { ownerId?: string; country: string; city?: string; zipCode?: string; typeKeyword: string; searchQuery: string },
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const result = await this.findOrCreateGoogleSearch.execute({ ...body, ownerId: user.id });
    return result.value.profile;
  }

  @Patch("google-places-searches/:id")
  @HttpCode(204)
  @ApiOperation({ summary: "Atualizar perfil de busca Google Places" })
  async updateSearch(
    @Param("id") id: string,
    @Body() body: { fetchedPlaceIds: string; newlySeenCount: number; importedCount: number },
  ) {
    await this.updateGoogleSearch.execute({ id, ...body });
  }

  @Post("google-places/search")
  @HttpCode(200)
  @ApiOperation({ summary: "Buscar empresas no Google Places" })
  async searchGooglePlaces(
    @Body() body: { textQuery: string; pageToken?: string; languageCode?: string },
  ) {
    // O tipo acima é do TypeScript e some em runtime: sem esta checagem um corpo errado
    // seguia até o Google, que respondia "Empty text_query", e o erro cru virava 500
    // "Internal server error". Um agente externo chamou com `query` em vez de `textQuery`
    // e ficou sem saber o que corrigir — 500 diz que o servidor quebrou, quando quem
    // errou foi o chamador. Nomear o campo que falta é o que torna o erro acionável.
    if (typeof body?.textQuery !== "string" || body.textQuery.trim() === "") {
      throw new BadRequestException(
        "textQuery é obrigatório e deve ser um texto não vazio (ex.: { \"textQuery\": \"padaria em Petrópolis RJ\" })",
      );
    }

    try {
      return await this.googlePlaces.search({
        textQuery: body.textQuery,
        pageToken: body.pageToken,
        languageCode: body.languageCode,
      });
    } catch (err) {
      if (err instanceof PlacesRateLimitError) {
        const { HttpException, HttpStatus } = await import("@nestjs/common");
        throw new HttpException(
          { message: "Rate limit exceeded", retryAfterSeconds: err.retryAfterSeconds },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      throw err;
    }
  }
}
