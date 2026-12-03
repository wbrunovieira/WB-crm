import { Injectable } from "@nestjs/common";
import { PrismaService } from "@/infra/database/prisma.service";
import { OrganizationsRepository } from "@/domain/organizations/application/repositories/organizations.repository";
import type { Organization } from "@/domain/organizations/enterprise/entities/organization";
import type { OrganizationSummary, OrganizationDetail } from "@/domain/organizations/enterprise/read-models/organization-read-models";
import { OrganizationMapper } from "../../mappers/organizations/organization.mapper";
import type { Prisma } from "@prisma/client";

@Injectable()
export class PrismaOrganizationsRepository extends OrganizationsRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  private async getSharedIds(requesterId: string): Promise<string[]> {
    const rows = await this.prisma.sharedEntity.findMany({
      where: { entityType: "organization", sharedWithUserId: requesterId },
      select: { entityId: true },
    });
    return rows.map((r) => r.entityId);
  }

  private buildWhereClause(
    requesterId: string,
    requesterRole: string,
    filters: { search?: string; owner?: string; hasHosting?: boolean } = {},
    sharedIds: string[] = [],
  ): Prisma.OrganizationWhereInput {
    const where: Prisma.OrganizationWhereInput = {};

    // Owner scoping
    if (requesterRole !== "admin") {
      if (sharedIds.length > 0) {
        where.OR = [{ ownerId: requesterId }, { id: { in: sharedIds } }];
      } else {
        where.ownerId = requesterId;
      }
    } else if (filters.owner && filters.owner !== "all") {
      where.ownerId = filters.owner === "mine" ? requesterId : filters.owner;
    }

    // Search
    if (filters.search) {
      const existing = where.AND
        ? (Array.isArray(where.AND) ? where.AND : [where.AND])
        : [];
      where.AND = [
        ...existing,
        {
          OR: [
            { name: { contains: filters.search, mode: "insensitive" } },
            { legalName: { contains: filters.search, mode: "insensitive" } },
            { email: { contains: filters.search, mode: "insensitive" } },
            { phone: { contains: filters.search } },
            { taxId: { contains: filters.search } },
          ],
        },
      ];
    }

    // hasHosting filter
    if (filters.hasHosting !== undefined) {
      where.hasHosting = filters.hasHosting;
    }

    return where;
  }

  async findMany(
    requesterId: string,
    requesterRole: string,
    filters: { search?: string; owner?: string; hasHosting?: boolean } = {},
  ): Promise<OrganizationSummary[]> {
    const sharedIds = requesterRole !== "admin" ? await this.getSharedIds(requesterId) : [];
    const where = this.buildWhereClause(requesterId, requesterRole, filters, sharedIds);

    const rows = await this.prisma.organization.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        owner: { select: { id: true, name: true, email: true } },
        labels: { select: { id: true, name: true, color: true } },
        primaryCNAE: { select: { id: true, code: true, description: true } },
        _count: { select: { contacts: true, deals: true } },
      },
    });

    return rows.map((row) => ({
      id: row.id,
      ownerId: row.ownerId,
      name: row.name,
      legalName: row.legalName,
      email: row.email,
      phone: row.phone,
      whatsapp: row.whatsapp,
      city: row.city,
      state: row.state,
      country: row.country,
      industry: row.industry,
      companySize: row.companySize,
      hasHosting: row.hasHosting,
      hostingRenewalDate: row.hostingRenewalDate,
      activityOrder: row.activityOrder,
      agentResearchAt: row.agentResearchAt,
      agentSummary: row.agentSummary,
      agentUpdatedFields: row.agentUpdatedFields,
      businessStatus: row.businessStatus,
      categories: row.categories,
      category: row.category,
      emailVerificationReason: row.emailVerificationReason,
      emailVerificationStatus: row.emailVerificationStatus,
      emailVerified: row.emailVerified,
      emailVerifiedAt: row.emailVerifiedAt,
      equityCapital: row.equityCapital,
      fieldsFilled: row.fieldsFilled,
      googleAds: row.googleAds,
      googleId: row.googleId,
      googleMapsUrl: row.googleMapsUrl,
      isProspect: row.isProspect,
      latitude: row.latitude,
      longitude: row.longitude,
      metaAds: row.metaAds,
      notes: row.notes,
      openingHours: row.openingHours,
      permanentlyClosed: row.permanentlyClosed,
      phone2Type: row.phone2Type,
      phone2Valid: row.phone2Valid,
      phoneType: row.phoneType,
      phoneValid: row.phoneValid,
      priceLevel: row.priceLevel,
      quality: row.quality,
      radius: row.radius,
      rating: row.rating,
      searchTerm: row.searchTerm,
      socialMedia: row.socialMedia,
      source: row.source,
      starRating: row.starRating,
      status: row.status,
      types: row.types,
      userRatingsTotal: row.userRatingsTotal,
      vicinity: row.vicinity,
      whatsappPhoneType: row.whatsappPhoneType,
      whatsappPhoneValid: row.whatsappPhoneValid,
      whatsappVerified: row.whatsappVerified,
      whatsappVerifiedAt: row.whatsappVerifiedAt,
      whatsappVerifiedNumber: row.whatsappVerifiedNumber,
      sourceLeadId: row.sourceLeadId,
      convertedAt: row.convertedAt,
      driveFolderId: row.driveFolderId,
      inOperationsAt: row.inOperationsAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      owner: row.owner ? { id: row.owner.id, name: row.owner.name, email: row.owner.email } : null,
      primaryCNAE: row.primaryCNAE
        ? { id: row.primaryCNAE.id, code: row.primaryCNAE.code, description: row.primaryCNAE.description }
        : null,
      labels: row.labels.map((l) => ({ id: l.id, name: l.name, color: l.color })),
      _count: { contacts: row._count.contacts, deals: row._count.deals },
    }));
  }

  async findById(id: string, requesterId: string, requesterRole: string): Promise<OrganizationDetail | null> {
    const row = await this.prisma.organization.findUnique({
      where: { id },
      include: {
        owner: { select: { id: true, name: true, email: true } },
        labels: { select: { id: true, name: true, color: true } },
        primaryCNAE: { select: { id: true, code: true, description: true } },
        _count: { select: { contacts: true, deals: true } },
        contacts: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            whatsapp: true,
            role: true,
            isPrimary: true,
            status: true,
            // A página passava `languages` adiante e o badge nunca renderizava: o campo não
            // era selecionado aqui, e o tipo do front o declarava, escondendo o erro do TS.
            languages: true,
          },
        },
        deals: {
          select: {
            id: true,
            title: true,
            value: true,
            currency: true,
            status: true,
            createdAt: true,
            // A página já renderizava deal.stage?.name, mas o stage nunca era selecionado —
            // código morto que o TypeScript não pegava porque o tipo do front declarava o
            // campo como obrigatório.
            stage: { select: { id: true, name: true, pipeline: { select: { id: true, name: true } } } },
          },
          orderBy: { createdAt: "desc" },
          take: 50,
        },
        secondaryCNAEs: {
          include: {
            cnae: { select: { id: true, code: true, description: true } },
          },
        },
        sectors: {
          include: {
            sector: { select: { id: true, name: true } },
          },
        },
        icps: {
          include: {
            icp: { select: { id: true, name: true } },
          },
        },
        organizationLanguages: { include: { language: { select: { name: true } } } },
        organizationFrameworks: { include: { framework: { select: { name: true } } } },
        organizationHosting: { include: { hosting: { select: { name: true } } } },
        organizationDatabases: { include: { database: { select: { name: true } } } },
        organizationERPs: { include: { erp: { select: { name: true } } } },
        organizationCRMs: { include: { crm: { select: { name: true } } } },
        organizationEcommerces: { include: { ecommerce: { select: { name: true } } } },
        activities: {
          select: {
            id: true,
            type: true,
            subject: true,
            description: true,
            dueDate: true,
            completed: true,
            completedAt: true,
            failedAt: true,
            failReason: true,
            skippedAt: true,
            skipReason: true,
            emailOpenCount: true,
            emailOpenedAt: true,
            emailLinkClickCount: true,
            emailLinkClickedAt: true,
            emailCampaignSendId: true,
            emailCampaignId: true,
            createdAt: true,
            // Espelho do select do lead. A pagina da organizacao usa a mesma timeline rica, e
            // sem estes campos ela renderizava uma versao pobre: sem gravacao de ligacao, sem
            // transcricao, sem thread de e-mail, sem o contato vinculado. Era esse o "atividades
            // listadas diferentes" que o Bruno viu — dado que faltava, nao componente.
            contactId: true,
            leadContactIds: true,
            callContactType: true,
            visitOrigin: true,
            meeting: { select: { isPresential: true } },
            gotoCallId: true,
            gotoCallOutcome: true,
            gotoDuration: true,
            gotoRecordingUrl: true,
            gotoRecordingUrl2: true,
            gotoTranscriptText: true,
            emailThreadId: true,
            emailSubject: true,
            emailFromAddress: true,
            emailFromName: true,
            emailReplied: true,
            photoKey: true,
            deal: { select: { title: true } },
            contact: { select: { name: true } },
          },
          orderBy: { createdAt: "desc" },
          take: 100,
        },
      },
    });

    if (!row) return null;

    // Access check for non-admin
    if (requesterRole !== "admin" && row.ownerId !== requesterId) {
      const shared = await this.prisma.sharedEntity.findFirst({
        where: { entityType: "organization", entityId: id, sharedWithUserId: requesterId },
      });
      if (!shared) return null;
    }

    return {
      id: row.id,
      ownerId: row.ownerId,
      name: row.name,
      legalName: row.legalName,
      email: row.email,
      phone: row.phone,
      whatsapp: row.whatsapp,
      city: row.city,
      state: row.state,
      country: row.country,
      industry: row.industry,
      companySize: row.companySize,
      hasHosting: row.hasHosting,
      hostingRenewalDate: row.hostingRenewalDate,
      activityOrder: row.activityOrder,
      agentResearchAt: row.agentResearchAt,
      agentSummary: row.agentSummary,
      agentUpdatedFields: row.agentUpdatedFields,
      businessStatus: row.businessStatus,
      categories: row.categories,
      category: row.category,
      emailVerificationReason: row.emailVerificationReason,
      emailVerificationStatus: row.emailVerificationStatus,
      emailVerified: row.emailVerified,
      emailVerifiedAt: row.emailVerifiedAt,
      equityCapital: row.equityCapital,
      fieldsFilled: row.fieldsFilled,
      googleAds: row.googleAds,
      googleId: row.googleId,
      googleMapsUrl: row.googleMapsUrl,
      isProspect: row.isProspect,
      latitude: row.latitude,
      longitude: row.longitude,
      metaAds: row.metaAds,
      notes: row.notes,
      openingHours: row.openingHours,
      permanentlyClosed: row.permanentlyClosed,
      phone2Type: row.phone2Type,
      phone2Valid: row.phone2Valid,
      phoneType: row.phoneType,
      phoneValid: row.phoneValid,
      priceLevel: row.priceLevel,
      quality: row.quality,
      radius: row.radius,
      rating: row.rating,
      searchTerm: row.searchTerm,
      socialMedia: row.socialMedia,
      source: row.source,
      starRating: row.starRating,
      status: row.status,
      types: row.types,
      userRatingsTotal: row.userRatingsTotal,
      vicinity: row.vicinity,
      whatsappPhoneType: row.whatsappPhoneType,
      whatsappPhoneValid: row.whatsappPhoneValid,
      whatsappVerified: row.whatsappVerified,
      whatsappVerifiedAt: row.whatsappVerifiedAt,
      whatsappVerifiedNumber: row.whatsappVerifiedNumber,
      sourceLeadId: row.sourceLeadId,
      convertedAt: row.convertedAt,
      driveFolderId: row.driveFolderId,
      inOperationsAt: row.inOperationsAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,

      // Summary relations
      owner: row.owner ? { id: row.owner.id, name: row.owner.name, email: row.owner.email } : null,
      primaryCNAE: row.primaryCNAE
        ? { id: row.primaryCNAE.id, code: row.primaryCNAE.code, description: row.primaryCNAE.description }
        : null,
      labels: row.labels.map((l) => ({ id: l.id, name: l.name, color: l.color })),
      _count: { contacts: row._count.contacts, deals: row._count.deals },

      // Detail scalar fields
      foundationDate: row.foundationDate,
      website: row.website,
      zipCode: row.zipCode,
      streetAddress: row.streetAddress,
      employeeCount: row.employeeCount,
      segment: row.segment,
      legalNature: row.legalNature,
      branchType: row.branchType,
      simplesNacional: row.simplesNacional,
      isMei: row.isMei,
      revenueRange: row.revenueRange,
      phone2: row.phone2,
      sourceGroup: row.sourceGroup,
      referredByPartnerId: row.referredByPartnerId,
      annualRevenue: row.annualRevenue,
      taxId: row.taxId,
      description: row.description,
      companyOwner: row.companyOwner,
      languages: row.languages,
      internationalActivity: row.internationalActivity,
      instagram: row.instagram,
      linkedin: row.linkedin,
      facebook: row.facebook,
      twitter: row.twitter,
      tiktok: row.tiktok,
      externalProjectIds: row.externalProjectIds,
      hostingPlan: row.hostingPlan,
      hostingValue: row.hostingValue,
      hostingReminderDays: row.hostingReminderDays,
      hostingNotes: row.hostingNotes,

      // Detail relations
      contacts: row.contacts.map((c) => ({
        id: c.id,
        name: c.name,
        email: c.email,
        phone: c.phone,
        whatsapp: c.whatsapp,
        role: c.role,
        isPrimary: c.isPrimary,
        status: c.status ?? "active",
        languages: c.languages,
      })),
      deals: row.deals.map((d) => ({
        id: d.id,
        title: d.title,
        value: d.value,
        currency: d.currency,
        status: d.status,
        createdAt: d.createdAt,
        stage: d.stage
          ? { id: d.stage.id, name: d.stage.name, pipeline: d.stage.pipeline ?? null }
          : null,
      })),
      secondaryCNAEs: row.secondaryCNAEs.map((sc) => ({
        id: sc.cnae.id,
        code: sc.cnae.code,
        description: sc.cnae.description,
      })),
      sectors: row.sectors.map((os) => ({
        id: os.sector.id,
        name: os.sector.name,
      })),
      icps: row.icps.map((oi) => ({
        id: oi.icp.id,
        name: oi.icp.name,
      })),
      techProfile: {
        languages: row.organizationLanguages.map((ol) => ol.language.name),
        frameworks: row.organizationFrameworks.map((of) => of.framework.name),
        hosting: row.organizationHosting.map((oh) => oh.hosting.name),
        databases: row.organizationDatabases.map((od) => od.database.name),
        erps: row.organizationERPs.map((oe) => oe.erp.name),
        crms: row.organizationCRMs.map((oc) => oc.crm.name),
        ecommerces: row.organizationEcommerces.map((oe) => oe.ecommerce.name),
      },
      activities: row.activities.map((a) => ({
        id: a.id,
        type: a.type,
        subject: a.subject,
        description: a.description,
        dueDate: a.dueDate,
        completed: a.completed,
        completedAt: a.completedAt,
        failedAt: a.failedAt,
        failReason: a.failReason,
        skippedAt: a.skippedAt,
        skipReason: a.skipReason,
        emailOpenCount: a.emailOpenCount,
        emailOpenedAt: a.emailOpenedAt,
        emailLinkClickCount: a.emailLinkClickCount,
        emailLinkClickedAt: a.emailLinkClickedAt,
        emailCampaignSendId: a.emailCampaignSendId,
        emailCampaignId: a.emailCampaignId,
        createdAt: a.createdAt,
        // Terceiro lugar que enumera campo a campo: o select busca, o read model declara e o
        // mapper converte. Um campo esquecido AQUI some em silencio, com HTTP 200 e tudo.
        contactId: a.contactId,
        leadContactIds: a.leadContactIds,
        callContactType: a.callContactType,
        visitOrigin: a.visitOrigin,
        isPresential: a.meeting?.isPresential ?? false,
        gotoCallId: a.gotoCallId,
        gotoCallOutcome: a.gotoCallOutcome,
        gotoDuration: a.gotoDuration,
        gotoRecordingUrl: a.gotoRecordingUrl,
        gotoRecordingUrl2: a.gotoRecordingUrl2,
        gotoTranscriptText: a.gotoTranscriptText,
        emailThreadId: a.emailThreadId,
        emailSubject: a.emailSubject,
        emailFromAddress: a.emailFromAddress,
        emailFromName: a.emailFromName,
        emailReplied: a.emailReplied,
        photoKey: a.photoKey,
        deal: a.deal ?? null,
        contact: a.contact ?? null,
      })),
    };
  }

  async findByIdRaw(id: string): Promise<Organization | null> {
    const raw = await this.prisma.organization.findUnique({ where: { id } });
    return raw ? OrganizationMapper.toDomain(raw) : null;
  }

  async findIdByEmailForOwner(email: string, ownerId: string): Promise<string | null> {
    const row = await this.prisma.organization.findFirst({
      where: { email: { equals: email, mode: "insensitive" }, ownerId },
      select: { id: true },
    });
    return row?.id ?? null;
  }

  async save(organization: Organization): Promise<void> {
    const data = OrganizationMapper.toPrisma(organization);
    const { ...prismaData } = data as Record<string, unknown>;

    await this.prisma.organization.upsert({
      where: { id: prismaData["id"] as string },
      create: prismaData as Prisma.OrganizationUncheckedCreateInput,
      update: prismaData as Prisma.OrganizationUncheckedUpdateInput,
    });
  }

  async saveWithLabels(organization: Organization, labelIds: string[]): Promise<void> {
    const data = OrganizationMapper.toPrisma(organization);
    const { ...prismaData } = data as Record<string, unknown>;
    const orgId = prismaData["id"] as string;

    await this.prisma.$transaction(async (tx) => {
      await tx.organization.upsert({
        where: { id: orgId },
        create: prismaData as Prisma.OrganizationUncheckedCreateInput,
        update: prismaData as Prisma.OrganizationUncheckedUpdateInput,
      });
      await tx.organization.update({
        where: { id: orgId },
        data: { labels: { set: labelIds.map((id) => ({ id })) } },
      });
    });
  }

  async delete(id: string): Promise<void> {
    await this.prisma.organization.delete({ where: { id } });
  }

  async linkExternalProject(orgId: string, projectId: string): Promise<string[]> {
    const org = await this.prisma.organization.findUnique({ where: { id: orgId }, select: { externalProjectIds: true } });
    const ids: string[] = org?.externalProjectIds ? JSON.parse(org.externalProjectIds) : [];
    if (!ids.includes(projectId)) ids.push(projectId);
    await this.prisma.organization.update({ where: { id: orgId }, data: { externalProjectIds: JSON.stringify(ids) } });
    return ids;
  }

  async unlinkExternalProject(orgId: string, projectId: string): Promise<string[]> {
    const org = await this.prisma.organization.findUnique({ where: { id: orgId }, select: { externalProjectIds: true } });
    const ids: string[] = org?.externalProjectIds ? JSON.parse(org.externalProjectIds) : [];
    const updated = ids.filter((id) => id !== projectId);
    await this.prisma.organization.update({ where: { id: orgId }, data: { externalProjectIds: JSON.stringify(updated) } });
    return updated;
  }
}
