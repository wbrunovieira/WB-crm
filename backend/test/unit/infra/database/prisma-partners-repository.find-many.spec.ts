import { describe, it, expect, vi } from "vitest";
import { PrismaPartnersRepository } from "@/infra/database/prisma/repositories/partners/prisma-partners.repository";

function makePrisma(sharedIds: string[] = []) {
  return {
    partner: { findMany: vi.fn().mockResolvedValue([]) },
    sharedEntity: { findMany: vi.fn().mockResolvedValue(sharedIds.map((entityId) => ({ entityId }))) },
  } as any;
}

const whereOf = (prisma: any) => prisma.partner.findMany.mock.calls[0][0].where;

describe("PrismaPartnersRepository.findMany — isolamento de dados", () => {
  it.each([
    ["sem filtros", {}],
    ["com busca", { search: "agência" }],
    ["com busca e status", { search: "agência", status: "active" }],
  ])("não-admin com parceiro compartilhado mantém o filtro de dono (%s)", async (_name, filters) => {
    // Arrange
    const prisma = makePrisma(["shared-1"]);

    // Act
    await new PrismaPartnersRepository(prisma).findMany("sdr-1", "sdr", filters);

    // Assert
    expect(whereOf(prisma).AND).toContainEqual({ OR: [{ ownerId: "sdr-1" }, { id: { in: ["shared-1"] } }] });
    expect(whereOf(prisma)).not.toHaveProperty("OR");
  });

  it("não-admin sem compartilhados vê só os próprios ao buscar", async () => {
    // Arrange
    const prisma = makePrisma();

    // Act
    await new PrismaPartnersRepository(prisma).findMany("sdr-1", "sdr", { search: "x" });

    // Assert
    expect(whereOf(prisma).AND).toContainEqual({ ownerId: "sdr-1" });
  });

  it("a busca continua cobrindo nome, tipo, especialidade e e-mail", async () => {
    // Arrange
    const prisma = makePrisma();

    // Act
    await new PrismaPartnersRepository(prisma).findMany("u", "admin", { search: "x" });

    // Assert
    const search = whereOf(prisma).AND.find((c: any) => c.OR);
    expect(search.OR.map((c: object) => Object.keys(c)[0])).toEqual(["name", "partnerType", "expertise", "email"]);
  });
});
