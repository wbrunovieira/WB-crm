import { Module } from "@nestjs/common";
import { AuthModule } from "@/infra/auth/auth.module";
import { LeadsRepository } from "./application/repositories/leads.repository";
import { LeadContactsRepository } from "./application/repositories/lead-contacts.repository";
import { GetLeadsUseCase } from "./application/use-cases/get-leads.use-case";
import { GetLeadByIdUseCase } from "./application/use-cases/get-lead-by-id.use-case";
import { CreateLeadUseCase } from "./application/use-cases/create-lead.use-case";
import { UpdateLeadUseCase } from "./application/use-cases/update-lead.use-case";
import { DeleteLeadUseCase } from "./application/use-cases/delete-lead.use-case";
import { ArchiveLeadUseCase } from "./application/use-cases/archive-lead.use-case";
import { UnarchiveLeadUseCase } from "./application/use-cases/unarchive-lead.use-case";
import { QualifyLeadUseCase } from "./application/use-cases/qualify-lead.use-case";
import { BulkArchiveLeadsUseCase } from "./application/use-cases/bulk-archive-leads.use-case";
import {
  GetLeadContactsUseCase,
  CreateLeadContactUseCase,
  UpdateLeadContactUseCase,
  DeleteLeadContactUseCase,
  ToggleLeadContactActiveUseCase,
} from "./application/use-cases/lead-contacts.use-cases";
import {
  UpdateLeadActivityOrderUseCase,
  ResetLeadActivityOrderUseCase,
} from "./application/use-cases/update-lead-activity-order.use-case";
import { GetLeadsForSelectUseCase } from "./application/use-cases/get-leads-for-select.use-case";
import { GetLeadSourceGroupsUseCase } from "./application/use-cases/get-lead-source-groups.use-case";
import { GetLeadSegmentsUseCase } from "./application/use-cases/get-lead-segments.use-case";
import {
  GetLeadDropdownOptionsUseCase,
  CreateLeadDropdownOptionUseCase,
} from "./application/use-cases/lead-dropdown-options.use-cases";
import { LeadDropdownOptionsRepository } from "./application/repositories/lead-dropdown-options.repository";
import { GooglePlacesSearchesRepository } from "./application/repositories/google-places-searches.repository";
import {
  FindOrCreateGooglePlacesSearchUseCase,
  UpdateGooglePlacesSearchUseCase,
  CheckLeadGoogleIdExistsUseCase,
} from "./application/use-cases/google-places-searches.use-cases";
import { PrismaLeadsRepository } from "@/infra/database/prisma/repositories/leads/prisma-leads.repository";
import { PrismaLeadContactsRepository } from "@/infra/database/prisma/repositories/leads/prisma-lead-contacts.repository";
import { PrismaLeadDropdownOptionsRepository } from "@/infra/database/prisma/repositories/leads/prisma-lead-dropdown-options.repository";
import { PrismaGooglePlacesSearchesRepository } from "@/infra/database/prisma/repositories/leads/prisma-google-places-searches.repository";
import { LeadsController } from "@/infra/controllers/leads.controller";
import { LeadGooglePhotoController } from "@/infra/controllers/lead-google-photo.controller";
import { GooglePlacesPort } from "./application/ports/google-places.port";
import { GooglePlacesClient } from "./infra/google-places.client";
import { GetLeadGooglePhotoUseCase } from "./application/use-cases/get-lead-google-photo.use-case";

@Module({
  imports: [AuthModule],
  controllers: [LeadsController, LeadGooglePhotoController],
  providers: [
    { provide: LeadsRepository, useClass: PrismaLeadsRepository },
    { provide: LeadContactsRepository, useClass: PrismaLeadContactsRepository },
    { provide: LeadDropdownOptionsRepository, useClass: PrismaLeadDropdownOptionsRepository },
    { provide: GooglePlacesSearchesRepository, useClass: PrismaGooglePlacesSearchesRepository },
    GetLeadsUseCase,
    GetLeadByIdUseCase,
    CreateLeadUseCase,
    UpdateLeadUseCase,
    DeleteLeadUseCase,
    ArchiveLeadUseCase,
    UnarchiveLeadUseCase,
    QualifyLeadUseCase,
    BulkArchiveLeadsUseCase,
    GetLeadContactsUseCase,
    CreateLeadContactUseCase,
    UpdateLeadContactUseCase,
    DeleteLeadContactUseCase,
    ToggleLeadContactActiveUseCase,
    UpdateLeadActivityOrderUseCase,
    ResetLeadActivityOrderUseCase,
    GetLeadsForSelectUseCase,
    GetLeadSourceGroupsUseCase,
    GetLeadSegmentsUseCase,
    GetLeadDropdownOptionsUseCase,
    CreateLeadDropdownOptionUseCase,
    FindOrCreateGooglePlacesSearchUseCase,
    UpdateGooglePlacesSearchUseCase,
    CheckLeadGoogleIdExistsUseCase,
    GetLeadGooglePhotoUseCase,
    { provide: GooglePlacesPort, useClass: GooglePlacesClient },
  ],
  exports: [LeadsRepository, LeadContactsRepository, GetLeadSourceGroupsUseCase],
})
export class LeadsModule {}
