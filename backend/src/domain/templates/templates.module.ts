import { Module } from "@nestjs/common";
import { AuthModule } from "@/infra/auth/auth.module";
import { TemplateContextRepository } from "./application/repositories/template-context.repository";
import {
  ListTemplateVariablesUseCase,
  RenderTemplateUseCase,
  ValidateTemplateUseCase,
} from "./application/use-cases/templates.use-cases";
import { PrismaTemplateContextRepository } from "./infra/prisma-template-context.repository";
import { TemplatesController } from "./infra/controllers/templates.controller";

@Module({
  imports: [AuthModule],
  controllers: [TemplatesController],
  providers: [
    ListTemplateVariablesUseCase,
    RenderTemplateUseCase,
    ValidateTemplateUseCase,
    { provide: TemplateContextRepository, useClass: PrismaTemplateContextRepository },
  ],
  exports: [ValidateTemplateUseCase],
})
export class TemplatesModule {}
