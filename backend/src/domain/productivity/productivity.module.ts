import { Module } from "@nestjs/common";
import { AuthModule } from "@/infra/auth/auth.module";
import { ProductivityRepository } from "./application/repositories/productivity.repository";
import { GetProductivityUseCase } from "./application/use-cases/get-productivity.use-case";
import { PrismaProductivityRepository } from "./infra/prisma-productivity.repository";
import { ProductivityController } from "./infra/controllers/productivity.controller";

@Module({
  imports: [AuthModule],
  controllers: [ProductivityController],
  providers: [GetProductivityUseCase, { provide: ProductivityRepository, useClass: PrismaProductivityRepository }],
})
export class ProductivityModule {}
