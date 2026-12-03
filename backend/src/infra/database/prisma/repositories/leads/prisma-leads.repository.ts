import { Injectable } from "@nestjs/common";
import { PrismaService } from "@/infra/database/prisma.service";
import { computeLastContactAt } from "@/infra/shared/timeline/last-contact";
import { LeadsRepository, type LeadFilters, type LeadRelations, type PaginatedLeads } from "@/domain/leads/application/repositories/leads.repository";
import type { Lead } from "@/domain/leads/enterprise/entities/lead";
import type { LeadSummary, LeadDetail } from "@/domain/leads/enterprise/read-models/lead-read-models";
import { LeadMapper } from "../../mappers/leads/lead.mapper";
import type { Prisma } from "@prisma/client";

@Injectable()
export class PrismaLeadsRepository extends LeadsRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  private async getSharedIds(requesterId: string): Promise<string[]> {
    const rows = await this.prisma.sharedEntity.findMany({
      where: { entityType: "lead", sharedWithUserId: requesterId },
      select: { entityId: true },
    });
    return rows.map((r) => r.entityId);
  }

  private buildWhereClause(
    requesterId: string,
    requesterRole: string,
    filters: LeadFilters = {},
    sharedIds: string[] = [],
    segmentVariants: string[] = [],
  ): Prisma.LeadWhereInput {
    const where: Prisma.LeadWhereInput = {};

    // Owner scoping
    if (requesterRole !== "admin") {
      if (sharedIds.length > 0) {
        where.OR = [{ ownerId: requesterId }, { id: { in: sharedIds } }];
      } else {
        where.ownerId = requesterId;
      }
    } else if (filters.ownerIdFilter && filters.ownerIdFilter !== "all") {
      where.ownerId = filters.ownerIdFilter === "mine" ? requesterId : filters.ownerIdFilter;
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
            { businessName: { contains: filters.search, mode: "insensitive" } },
            { email: { contains: filters.search, mode: "insensitive" } },
            { phone: { contains: filters.search } },
            { whatsapp: { contains: filters.search } },
          ],
        },
      ];
    }

    // Status
    if (filters.status !== undefined) where.status = filters.status;

    // Quality
    if (filters.quality !== undefined) where.quality = filters.quality;

    // isArchived
    if (filters.isArchived !== undefined) where.isArchived = filters.isArchived;

    // Converted leads stopped being prospecting work — they are the customer's own record now,
    // reachable through the organization. Hidden unless explicitly requested.
    if (!filters.includeConverted) where.convertedToOrganizationId = null;

    // isProspect
    if (filters.isProspect !== undefined) where.isProspect = filters.isProspect;

    // contactSearch — match leads where any contact name/email contains the search term
    if (filters.contactSearch) {
      const existing = where.AND
        ? (Array.isArray(where.AND) ? where.AND : [where.AND])
        : [];
      where.AND = [
        ...existing,
        {
          leadContacts: {
            some: {
              OR: [
                { name: { contains: filters.contactSearch, mode: "insensitive" } },
                { email: { contains: filters.contactSearch, mode: "insensitive" } },
              ],
            },
          },
        },
      ];
    }

    // icpId — leads linked to the given ICP
    if (filters.icpId) {
      where.icps = { some: { icpId: filters.icpId } };
    }

    // hasCadence — leads with/without any lead cadence record
    if (filters.hasCadence === "yes") {
      where.leadCadences = { some: {} };
    } else if (filters.hasCadence === "no") {
      where.leadCadences = { none: {} };
    }

    // hasDeepResearch — leads with/without agent deep research
    if (filters.hasDeepResearch === "yes") {
      where.agentResearchAt = { not: null };
    } else if (filters.hasDeepResearch === "no") {
      where.agentResearchAt = null;
    }

    // sourceGroup — leads from the given import batch; "__none__" matches leads with no group
    if (filters.sourceGroup === "__none__") {
      where.sourceGroup = null;
    } else if (filters.sourceGroup) {
      where.sourceGroup = filters.sourceGroup;
    }

    // segment — free text. The filter option stands for every stored spelling that trims and
    // lowercases to it ("Academia", "academia ", " ACADEMIA"), resolved in findMany; "__none__"
    // matches leads with no segment (null, or variants that are blank).
    if (filters.segment === "__none__") {
      const existing = where.AND ? (Array.isArray(where.AND) ? where.AND : [where.AND]) : [];
      where.AND = [...existing, { OR: [{ segment: null }, { segment: { in: segmentVariants } }] }];
    } else if (filters.segment) {
      where.segment = { in: segmentVariants };
    }

    // dateFrom/dateTo — filters by createdAt (when the lead was captured). Accepts either a bare
    // "YYYY-MM-DD" (end-of-day inclusive, e.g. a web date-range picker) or a full ISO datetime
    // (e.g. a local-midnight range) — same shape as activities' dateFrom/dateTo.
    if (filters.dateFrom || filters.dateTo) {
      where.createdAt = {
        ...(filters.dateFrom && { gte: new Date(filters.dateFrom) }),
        ...(filters.dateTo && {
          lte: filters.dateTo.includes("T") ? new Date(filters.dateTo) : new Date(`${filters.dateTo}T23:59:59.999Z`),
        }),
      };
    }

    return where;
  }

  async findMany(requesterId: string, requesterRole: string, filters: LeadFilters = {}): Promise<PaginatedLeads> {
    const sharedIds = requesterRole !== "admin" ? await this.getSharedIds(requesterId) : [];
    const segmentVariants = filters.segment ? await this.segmentVariants(filters.segment) : [];
    const where = this.buildWhereClause(requesterId, requesterRole, filters, sharedIds, segmentVariants);

    const page = filters.page && filters.page > 0 ? filters.page : 1;
    const pageSize = filters.pageSize && filters.pageSize > 0 ? Math.min(filters.pageSize, 200) : 50;
    const skip = (page - 1) * pageSize;

    const dir = filters.sortDir === "asc" ? "asc" : "desc";
    const orderBy: object =
      filters.sortBy === "businessName" ? { businessName: dir } :
      filters.sortBy === "city"         ? [{ city: dir }, { state: dir }] :
      filters.sortBy === "quality"      ? { quality: dir } :
      filters.sortBy === "status"       ? { status: dir } :
      filters.sortBy === "hasCadence"   ? { leadCadences: { _count: dir } } :
      filters.sortBy === "starRating"   ? [{ starRating: { sort: dir, nulls: "last" } }] :
      { createdAt: "desc" };

    const [total, rows] = await Promise.all([
      this.prisma.lead.count({ where }),
      this.prisma.lead.findMany({
        where,
        orderBy,
        skip,
        take: pageSize,
        include: {
          owner: { select: { id: true, name: true, email: true } },
          referredByPartner: { select: { id: true, name: true } },
          labels: { select: { id: true, name: true, color: true } },
          primaryCNAE: { select: { id: true, code: true, description: true } },
          _count: { select: { leadCadences: true, leadContacts: true } },
        },
      }),
    ]);

    const leads: LeadSummary[] = rows.map((row) => ({
      id: row.id,
      ownerId: row.ownerId,
      businessName: row.businessName,
      email: row.email,
      phone: row.phone,
      whatsapp: row.whatsapp,
      status: row.status,
      quality: row.quality,
      isArchived: row.isArchived,
      isProspect: row.isProspect,
      city: row.city,
      state: row.state,
      country: row.country,
      latitude: row.latitude,
      longitude: row.longitude,
      starRating: row.starRating,
      fieldsFilled: row.fieldsFilled,
      convertedToOrganizationId: row.convertedToOrganizationId,
      convertedAt: row.convertedAt,
      referredByPartnerId: row.referredByPartnerId,
      driveFolderId: row.driveFolderId,
      inOperationsAt: row.inOperationsAt,
      sourceGroup: row.sourceGroup,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      agentResearchAt: row.agentResearchAt,
      owner: row.owner ? { id: row.owner.id, name: row.owner.name, email: row.owner.email } : null,
      referredByPartner: row.referredByPartner ? { id: row.referredByPartner.id, name: row.referredByPartner.name } : null,
      labels: row.labels.map((l) => ({ id: l.id, name: l.name, color: l.color })),
      primaryCNAE: row.primaryCNAE ? { id: row.primaryCNAE.id, code: row.primaryCNAE.code, description: row.primaryCNAE.description } : null,
      _count: { leadCadences: row._count.leadCadences, leadContacts: row._count.leadContacts },
    }));

    return { leads, total, page, pageSize };
  }

  async findById(id: string, requesterId: string, requesterRole: string): Promise<LeadDetail | null> {
    const row = await this.prisma.lead.findUnique({
      where: { id },
      include: {
        owner: { select: { id: true, name: true, email: true } },
        referredByPartner: { select: { id: true, name: true } },
        labels: { select: { id: true, name: true, color: true } },
        primaryCNAE: { select: { id: true, code: true, description: true } },
        leadContacts: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            whatsapp: true,
            role: true,
            isPrimary: true,
            isActive: true,
            linkedin: true,
            instagram: true,
            convertedToContactId: true,
            languages: true,
            whatsappVerified: true,
            whatsappVerifiedAt: true,
            whatsappVerifiedNumber: true,
            emailVerified: true,
            emailVerifiedAt: true,
            emailVerificationStatus: true,
            emailVerificationReason: true,
            phoneValid: true,
            phoneType: true,
          },
        },
        activities: {
          select: {
            id: true,
            type: true,
            subject: true,
            completed: true,
            completedAt: true,
            dueDate: true,
            createdAt: true,
            description: true,
            failedAt: true,
            failReason: true,
            skippedAt: true,
            skipReason: true,
            contactId: true,
            leadContactIds: true,
            callContactType: true,
            visitOrigin: true,
            meeting: { select: { id: true, isPresential: true } },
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
            emailOpenCount: true,
            emailOpenedAt: true,
            emailLinkClickCount: true,
            emailLinkClickedAt: true,
            emailCampaignSendId: true,
            photoKey: true,
          },
          orderBy: { createdAt: "desc" },
          take: 200,
        },
        secondaryCNAEs: {
          include: {
            cnae: { select: { id: true, code: true, description: true } },
          },
        },
        leadLanguages: { include: { language: { select: { name: true } } } },
        leadFrameworks: { include: { framework: { select: { name: true } } } },
        leadHosting: { include: { hosting: { select: { name: true } } } },
        leadDatabases: { include: { database: { select: { name: true } } } },
        leadERPs: { include: { erp: { select: { name: true } } } },
        leadCRMs: { include: { crm: { select: { name: true } } } },
        leadEcommerces: { include: { ecommerce: { select: { name: true } } } },
        parentLead: { select: { id: true, businessName: true } },
        childLeads: { select: { id: true, businessName: true, isArchived: true } },
        _count: { select: { leadCadences: true, leadContacts: true } },
      },
    });

    if (!row) return null;

    // Access check for non-admin
    if (requesterRole !== "admin" && row.ownerId !== requesterId) {
      const shared = await this.prisma.sharedEntity.findFirst({
        where: { entityType: "lead", entityId: id, sharedWithUserId: requesterId },
      });
      if (!shared) return null;
    }

    // Fetch clickData for campaign activities in one extra query
    const campaignSendIds = row.activities
      .map((a) => (a as unknown as { emailCampaignSendId?: string | null }).emailCampaignSendId)
      .filter((sid): sid is string => !!sid);

    const clickDataMap = new Map<string, Record<string, number>>();
    const recipientEmailMap = new Map<string, string>();
    if (campaignSendIds.length > 0) {
      const sends = await this.prisma.emailCampaignSend.findMany({
        where: { id: { in: campaignSendIds } },
        select: {
          id: true,
          clickData: true,
          recipient: { select: { email: true } },
        },
      });
      for (const send of sends) {
        if (send.clickData) {
          try { clickDataMap.set(send.id, JSON.parse(send.clickData)); } catch { /* ignore */ }
        }
        if (send.recipient?.email) {
          recipientEmailMap.set(send.id, send.recipient.email);
        }
      }
    }

    return {
      id: row.id,
      ownerId: row.ownerId,
      businessName: row.businessName,
      email: row.email,
      phone: row.phone,
      whatsapp: row.whatsapp,
      status: row.status,
      quality: row.quality,
      isArchived: row.isArchived,
      isProspect: row.isProspect,
      city: row.city,
      state: row.state,
      country: row.country,
      starRating: row.starRating,
      fieldsFilled: row.fieldsFilled,
      convertedToOrganizationId: row.convertedToOrganizationId,
      convertedAt: row.convertedAt,
      referredByPartnerId: row.referredByPartnerId,
      driveFolderId: row.driveFolderId,
      inOperationsAt: row.inOperationsAt,
      sourceGroup: row.sourceGroup,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,

      // LeadSummary relations
      owner: row.owner ? { id: row.owner.id, name: row.owner.name, email: row.owner.email } : null,
      referredByPartner: row.referredByPartner ? { id: row.referredByPartner.id, name: row.referredByPartner.name } : null,
      labels: row.labels.map((l) => ({ id: l.id, name: l.name, color: l.color })),
      primaryCNAE: row.primaryCNAE ? { id: row.primaryCNAE.id, code: row.primaryCNAE.code, description: row.primaryCNAE.description } : null,

      // LeadDetail extra scalar fields
      registeredName: row.registeredName,
      foundationDate: row.foundationDate,
      companyRegistrationID: row.companyRegistrationID,
      address: row.address,
      zipCode: row.zipCode,
      vicinity: row.vicinity,
      whatsappVerified: row.whatsappVerified,
      whatsappVerifiedAt: row.whatsappVerifiedAt,
      whatsappVerifiedNumber: row.whatsappVerifiedNumber,
      emailVerified: row.emailVerified,
      emailVerifiedAt: row.emailVerifiedAt,
      emailVerificationStatus: row.emailVerificationStatus,
      emailVerificationReason: row.emailVerificationReason,
      phoneValid: row.phoneValid,
      phoneType: row.phoneType,
      phone2Valid: row.phone2Valid,
      phone2Type: row.phone2Type,
      whatsappPhoneValid: row.whatsappPhoneValid,
      whatsappPhoneType: row.whatsappPhoneType,
      website: row.website,
      instagram: row.instagram,
      linkedin: row.linkedin,
      facebook: row.facebook,
      twitter: row.twitter,
      tiktok: row.tiktok,
      googleId: row.googleId,
      categories: row.categories,
      rating: row.rating,
      priceLevel: row.priceLevel,
      userRatingsTotal: row.userRatingsTotal,
      permanentlyClosed: row.permanentlyClosed,
      types: row.types,
      companyOwner: row.companyOwner,
      companySize: row.companySize,
      revenue: row.revenue,
      employeesCount: row.employeesCount,
      description: row.description,
      equityCapital: row.equityCapital,
      businessStatus: row.businessStatus,
      languages: row.languages,
      primaryActivity: row.primaryActivity,
      secondaryActivities: row.secondaryActivities,
      internationalActivity: row.internationalActivity,
      source: row.source,
      searchTerm: row.searchTerm,
      category: row.category,
      radius: row.radius,
      revenueRange: row.revenueRange,
      segment: row.segment,
      legalNature: row.legalNature,
      branchType: row.branchType,
      simplesNacional: row.simplesNacional,
      isMei: row.isMei,
      phone2: row.phone2,
      socialMedia: row.socialMedia,
      metaAds: row.metaAds,
      googleAds: row.googleAds,
      latitude: row.latitude,
      longitude: row.longitude,
      googleMapsUrl: row.googleMapsUrl,
      openingHours: row.openingHours,
      googlePlacesSearchId: row.googlePlacesSearchId,
      archivedAt: row.archivedAt,
      archivedReason: row.archivedReason,
      activityOrder: row.activityOrder,
      agentSummary: row.agentSummary,
      agentUpdatedFields: row.agentUpdatedFields,
      agentResearchAt: row.agentResearchAt,
      notes: (row as unknown as { notes?: string | null }).notes ?? null,
      parentLeadId: (row as unknown as { parentLeadId?: string | null }).parentLeadId ?? null,

      // LeadDetail relations
      leadContacts: row.leadContacts.map((lc) => ({
        id: lc.id,
        name: lc.name,
        email: lc.email,
        phone: lc.phone,
        whatsapp: lc.whatsapp,
        role: lc.role,
        isPrimary: lc.isPrimary,
        isActive: lc.isActive,
        linkedin: lc.linkedin,
        instagram: lc.instagram,
        convertedToContactId: lc.convertedToContactId,
        languages: lc.languages,
        whatsappVerified: lc.whatsappVerified,
        whatsappVerifiedAt: lc.whatsappVerifiedAt,
        whatsappVerifiedNumber: lc.whatsappVerifiedNumber,
        emailVerified: lc.emailVerified,
        emailVerifiedAt: lc.emailVerifiedAt,
        emailVerificationStatus: lc.emailVerificationStatus,
        emailVerificationReason: lc.emailVerificationReason,
        phoneValid: lc.phoneValid,
        phoneType: lc.phoneType,
      })),
      lastContactAt: computeLastContactAt(row.activities),
      activities: row.activities.map((a) => {
        const sendId = (a as unknown as { emailCampaignSendId?: string | null }).emailCampaignSendId;
        const rawClickData = sendId ? (clickDataMap.get(sendId) ?? {}) : {};
        const clickUrls = Object.entries(rawClickData)
          .map(([url, count]) => ({ url, count }))
          .sort((x, y) => y.count - x.count);
        const emailToAddress = sendId ? (recipientEmailMap.get(sendId) ?? null) : null;
        return {
          id: a.id,
          type: a.type,
          subject: a.subject,
          description: a.description,
          completed: a.completed,
          completedAt: a.completedAt,
          dueDate: a.dueDate,
          createdAt: a.createdAt,
          failedAt: a.failedAt,
          failReason: a.failReason,
          skippedAt: a.skippedAt,
          skipReason: a.skipReason,
          contactId: a.contactId,
          leadContactIds: a.leadContactIds,
          callContactType: a.callContactType,
          visitOrigin: a.visitOrigin,
          isPresential: a.meeting?.isPresential ?? false,
          meetingId: a.meeting?.id ?? null,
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
          emailOpenCount: a.emailOpenCount,
          emailOpenedAt: a.emailOpenedAt,
          emailLinkClickCount: a.emailLinkClickCount,
          emailLinkClickedAt: a.emailLinkClickedAt,
          emailToAddress,
          clickUrls,
          photoKey: (a as unknown as { photoKey?: string | null }).photoKey ?? null,
        };
      }),
      secondaryCNAEs: row.secondaryCNAEs.map((sc) => ({
        id: sc.cnae.id,
        code: sc.cnae.code,
        description: sc.cnae.description,
      })),
      techProfile: {
        languages: row.leadLanguages.map((ll) => ll.language.name),
        frameworks: row.leadFrameworks.map((lf) => lf.framework.name),
        hosting: row.leadHosting.map((lh) => lh.hosting.name),
        databases: row.leadDatabases.map((ld) => ld.database.name),
        erps: row.leadERPs.map((le) => le.erp.name),
        crms: row.leadCRMs.map((lc) => lc.crm.name),
        ecommerces: row.leadEcommerces.map((le) => le.ecommerce.name),
      },
      parentLead: (row as unknown as { parentLead?: { id: string; businessName: string } | null }).parentLead ?? null,
      childLeads: ((row as unknown as { childLeads?: Array<{ id: string; businessName: string; isArchived: boolean }> }).childLeads ?? []),
      _count: { leadCadences: row._count.leadCadences, leadContacts: row._count.leadContacts },
    };
  }

  async findByIdRaw(id: string): Promise<Lead | null> {
    const raw = await this.prisma.lead.findUnique({ where: { id } });
    return raw ? LeadMapper.toDomain(raw) : null;
  }

  async save(lead: Lead): Promise<void> {
    const data = LeadMapper.toPrisma(lead);
    const { ...prismaData } = data as Record<string, unknown>;

    await this.prisma.lead.upsert({
      where: { id: prismaData["id"] as string },
      create: prismaData as Prisma.LeadUncheckedCreateInput,
      update: prismaData as Prisma.LeadUncheckedUpdateInput,
    });
  }

  async saveWithRelations(lead: Lead, relations: LeadRelations): Promise<void> {
    const data = LeadMapper.toPrisma(lead);
    const { ...prismaData } = data as Record<string, unknown>;
    const leadId = prismaData["id"] as string;

    await this.prisma.$transaction(async (tx) => {
      // 1. Upsert lead scalar fields
      await tx.lead.upsert({
        where: { id: leadId },
        create: prismaData as Prisma.LeadUncheckedCreateInput,
        update: prismaData as Prisma.LeadUncheckedUpdateInput,
      });

      // 2. Sync labels (replace all)
      if (relations.labelIds !== undefined) {
        await tx.lead.update({
          where: { id: leadId },
          data: { labels: { set: relations.labelIds.map((id) => ({ id })) } },
        });
      }

      // 3. Sync ICP (null = remove, string = replace)
      if (relations.icpId !== undefined) {
        await tx.leadICP.deleteMany({ where: { leadId } });
        if (relations.icpId !== null) {
          await tx.leadICP.create({ data: { leadId, icpId: relations.icpId } });
        }
      }

      // 4. Create contacts inline (only on new leads — skip if they already exist)
      if (relations.contacts && relations.contacts.length > 0) {
        const existing = await tx.leadContact.count({ where: { leadId } });
        if (existing === 0) {
          for (const c of relations.contacts) {
            await tx.leadContact.create({
              data: {
                leadId,
                name: c.name,
                email: c.email,
                phone: c.phone,
                whatsapp: c.whatsapp,
                linkedin: c.linkedin,
                instagram: c.instagram,
                role: c.role,
                isPrimary: c.isPrimary ?? false,
                languages: c.languages,
                ...(c.commLanguage !== undefined && { commLanguage: c.commLanguage }),
              },
            });
          }
        }
      }
    });
  }

  async delete(id: string): Promise<void> {
    await this.prisma.lead.delete({ where: { id } });
  }

  async findForSelect(requesterId: string, requesterRole: string): Promise<import("@/domain/leads/application/repositories/leads.repository").LeadSelectItem[]> {
    const sharedIds = requesterRole !== "admin" ? await this.getSharedIds(requesterId) : [];
    const ownerFilter = requesterRole === "admin"
      ? {}
      : { OR: [{ ownerId: requesterId }, { id: { in: sharedIds } }] };

    const rows = await this.prisma.lead.findMany({
      where: { ...ownerFilter, convertedAt: null, isArchived: false, status: { not: "disqualified" } },
      orderBy: { businessName: "asc" },
      select: {
        id: true,
        businessName: true,
        leadContacts: {
          where: { isActive: true },
          select: { id: true, name: true, email: true, role: true, isPrimary: true },
          orderBy: [{ isPrimary: "desc" }, { name: "asc" }],
        },
      },
    });

    return rows;
  }

  async findDistinctSourceGroups(requesterId: string, requesterRole: string): Promise<string[]> {
    const ownerFilter = requesterRole === "admin" ? {} : { ownerId: requesterId };
    const rows = await this.prisma.lead.findMany({
      where: { ...ownerFilter, sourceGroup: { not: null } },
      select: { sourceGroup: true },
      distinct: ["sourceGroup"],
      orderBy: { sourceGroup: "asc" },
    });
    return rows.map(r => r.sourceGroup!).filter(Boolean);
  }

  /** Stored spellings of a segment option: same value once trimmed and lowercased.
   *  For "__none__", the spellings that are blank. */
  private async segmentVariants(option: string): Promise<string[]> {
    const target = option === "__none__" ? "" : option.trim().toLocaleLowerCase("pt-BR");
    const rows = await this.prisma.lead.findMany({
      where: { segment: { not: null } },
      select: { segment: true },
      distinct: ["segment"],
    });
    return rows
      .map((r) => r.segment!)
      .filter((v) => v.trim().toLocaleLowerCase("pt-BR") === target);
  }

  async findDistinctSegments(requesterId: string, requesterRole: string): Promise<string[]> {
    const ownerFilter = requesterRole === "admin" ? {} : { ownerId: requesterId };
    const rows = await this.prisma.lead.findMany({
      where: { ...ownerFilter, segment: { not: null } },
      select: { segment: true },
      distinct: ["segment"],
    });
    return rows.map((r) => r.segment!).filter(Boolean);
  }

  async findBySourceGroup(sourceGroup: string): Promise<Lead[]> {
    const rows = await this.prisma.lead.findMany({
      where: { sourceGroup },
      orderBy: { businessName: "asc" },
    });
    return rows.map(LeadMapper.toDomain);
  }

  async saveWhatsAppVerification(
    leadId: string,
    data: { whatsappVerified: boolean; whatsappVerifiedAt: Date; whatsappVerifiedNumber: string },
  ): Promise<void> {
    await this.prisma.lead.update({
      where: { id: leadId },
      data: {
        whatsappVerified: data.whatsappVerified,
        whatsappVerifiedAt: data.whatsappVerifiedAt,
        whatsappVerifiedNumber: data.whatsappVerifiedNumber,
      },
    });
  }

  async saveEmailVerification(
    leadId: string,
    data: { emailVerified: boolean; emailVerifiedAt: Date; emailVerificationStatus: string; emailVerificationReason: string },
  ): Promise<void> {
    await this.prisma.lead.update({
      where: { id: leadId },
      data: {
        emailVerified: data.emailVerified,
        emailVerifiedAt: data.emailVerifiedAt,
        emailVerificationStatus: data.emailVerificationStatus,
        emailVerificationReason: data.emailVerificationReason,
      },
    });
  }

  async savePhoneVerification(
    leadId: string,
    data: { phoneValid?: boolean; phoneType?: string; phone2Valid?: boolean; phone2Type?: string; whatsappPhoneValid?: boolean; whatsappPhoneType?: string; whatsapp?: string },
  ): Promise<void> {
    await this.prisma.lead.update({
      where: { id: leadId },
      data: {
        ...(data.phoneValid !== undefined && { phoneValid: data.phoneValid }),
        ...(data.phoneType !== undefined && { phoneType: data.phoneType }),
        ...(data.phone2Valid !== undefined && { phone2Valid: data.phone2Valid }),
        ...(data.phone2Type !== undefined && { phone2Type: data.phone2Type }),
        ...(data.whatsappPhoneValid !== undefined && { whatsappPhoneValid: data.whatsappPhoneValid }),
        ...(data.whatsappPhoneType !== undefined && { whatsappPhoneType: data.whatsappPhoneType }),
        ...(data.whatsapp !== undefined && { whatsapp: data.whatsapp }),
      },
    });
  }

  async saveMetaAds(leadId: string, metaAdsJson: string): Promise<void> {
    await this.prisma.lead.update({
      where: { id: leadId },
      data: { metaAds: metaAdsJson },
    });
  }

  async findDriveFolder(leadId: string): Promise<{ driveFolderId: string | null; businessName: string | null } | null> {
    const lead = await this.prisma.lead.findUnique({
      where: { id: leadId },
      select: { driveFolderId: true, businessName: true },
    });
    if (!lead) return null;
    return { driveFolderId: lead.driveFolderId ?? null, businessName: lead.businessName ?? null };
  }

  async setDriveFolder(leadId: string, driveFolderId: string): Promise<void> {
    await this.prisma.lead.update({ where: { id: leadId }, data: { driveFolderId } });
  }
}
