import { BadRequestException, Controller, Get, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "@/infra/auth/guards/jwt-auth.guard";
import { CurrentUser } from "@/infra/auth/decorators/current-user.decorator";
import type { AuthenticatedUser } from "@/infra/auth/jwt.types";
import { GetProductivityUseCase } from "../../application/use-cases/get-productivity.use-case";

@ApiTags("productivity")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("productivity")
export class ProductivityController {
  constructor(private readonly getProductivity: GetProductivityUseCase) {}

  @Get()
  @ApiOperation({ summary: "Produtividade por dia (America/Sao_Paulo): esforço e resultado" })
  @ApiQuery({ name: "from", required: true, description: "YYYY-MM-DD" })
  @ApiQuery({ name: "to", required: true, description: "YYYY-MM-DD (inclusive)" })
  @ApiQuery({ name: "owner", required: false, description: "Admin: id de outro usuário" })
  async get(
    @CurrentUser() user: AuthenticatedUser,
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("owner") owner?: string,
  ) {
    const result = await this.getProductivity.execute({
      from: from ?? "", to: to ?? "", ownerId: owner, requesterId: user.id, requesterRole: user.role ?? "sdr",
    });
    if (result.isLeft()) throw new BadRequestException(result.value.message);
    return result.value;
  }
}
