import { describe, it, expect, vi } from "vitest";
import { PrismaDealsRepository } from "@/infra/database/prisma/repositories/deals/prisma-deals.repository";
import { DealSummaryMapper, NEXT_ACTIVITY_INCLUDE } from "@/infra/database/prisma/mappers/deals/deal-summary.mapper";

function makeRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "deal-1",
    ownerId: "user-1",
    title: "Site institucional",
    description: null,
    value: 1500,
    currency: "BRL",
    status: "open",
    closedAt: null,
    stageId: "stage-1",
    contactId: null,
    organizationId: null,
    leadId: null,
    partnerId: null,
    referredByPartnerId: null,
    expectedCloseDate: null,
    createdAt: new Date("2026-12-01T10:00:00Z"),
    updatedAt: new Date("2026-12-10T10:00:00Z"),
    owner: { id: "user-1", name: "Admin", email: "a@x.com" },
    stage: { id: "stage-1", name: "Proposta", probability: 30 },
    contact: null,
    organization: null,
    lead: null,
    partner: null,
    referredByPartner: null,
    _count: { activities: 2, dealProducts: 0 },
    activities: [],
    ...overrides,
  };
}

function makePrisma(rows: unknown[]) {
  return {
    deal: { findMany: vi.fn().mockResolvedValue(rows) },
    sharedEntity: { findMany: vi.fn().mockResolvedValue([]) },
  } as any;
}

describe("PrismaDealsRepository.findMany — next activity", () => {
  it("inclui só a próxima atividade pendente (não concluída, falhada ou pulada)", async () => {
    // Arrange
    const prisma = makePrisma([]);
    const repo = new PrismaDealsRepository(prisma);

    // Act
    await repo.findMany("user-1", "admin");

    // Assert
    const args = prisma.deal.findMany.mock.calls[0][0];
    expect(args.include.activities).toBe(NEXT_ACTIVITY_INCLUDE);
    expect(NEXT_ACTIVITY_INCLUDE.where).toEqual({ completed: false, failedAt: null, skippedAt: null });
    expect(NEXT_ACTIVITY_INCLUDE.take).toBe(1);
  });

  it("mapeia a primeira atividade para nextActivity e remove o array bruto", async () => {
    // Arrange
    const due = new Date("2026-12-30T14:00:00Z");
    const prisma = makePrisma([
      makeRow({ activities: [{ id: "act-1", subject: "Retorno", type: "call", dueDate: due }] }),
    ]);
    const repo = new PrismaDealsRepository(prisma);

    // Act
    const [deal] = await repo.findMany("user-1", "admin");

    // Assert
    expect(deal.nextActivity).toEqual({ id: "act-1", subject: "Retorno", type: "call", dueDate: due });
    expect(deal).not.toHaveProperty("activities");
  });

  it("retorna nextActivity null quando o negócio não tem atividade pendente", async () => {
    // Arrange
    const repo = new PrismaDealsRepository(makePrisma([makeRow({ activities: [] })]));

    // Act
    const [deal] = await repo.findMany("user-1", "admin");

    // Assert
    expect(deal.nextActivity).toBeNull();
  });

  it("ignora sortBy desconhecido em vez de deixar o Prisma lançar (lista vazia)", async () => {
    // Arrange
    const prisma = makePrisma([]);
    const repo = new PrismaDealsRepository(prisma);

    // Act
    await repo.findMany("user-1", "admin", { sortBy: "value-desc" });

    // Assert
    expect(prisma.deal.findMany.mock.calls[0][0].orderBy).toEqual([{ updatedAt: "desc" }]);
  });

  it("aceita sortBy válido com sortOrder", async () => {
    // Arrange
    const prisma = makePrisma([]);
    const repo = new PrismaDealsRepository(prisma);

    // Act
    await repo.findMany("user-1", "admin", { sortBy: "value", sortOrder: "desc" });

    // Assert
    expect(prisma.deal.findMany.mock.calls[0][0].orderBy).toEqual([{ value: "desc" }]);
  });
});

describe("PrismaDealsRepository.findMany — isolamento de dados", () => {
  const OWNERSHIP = { OR: [{ ownerId: "sdr-1" }, { id: { in: ["shared-1"] } }] };

  it.each([
    ["padrão", {}],
    ["com busca", { search: "site" }],
    ["com mês", { closedMonth: "2026-06" }],
    ["com status e busca", { status: "open", search: "site" }],
    ["com busca e mês", { search: "site", closedMonth: "2026-06" }],
  ])("não-admin com negócio compartilhado mantém o filtro de dono (%s)", async (_name, filters) => {
    // Arrange
    const prisma = makePrisma([]);
    prisma.sharedEntity.findMany.mockResolvedValue([{ entityId: "shared-1" }]);

    // Act
    await new PrismaDealsRepository(prisma).findMany("sdr-1", "sdr", filters);

    // Assert
    const { where } = prisma.deal.findMany.mock.calls[0][0];
    expect(where.AND).toContainEqual(OWNERSHIP);
    expect(where).not.toHaveProperty("OR");
  });

  it("a busca não descarta o filtro de mês", async () => {
    // Arrange
    const prisma = makePrisma([]);

    // Act
    await new PrismaDealsRepository(prisma).findMany("u", "admin", { search: "site", closedMonth: "2026-06" });

    // Assert
    const json = JSON.stringify(prisma.deal.findMany.mock.calls[0][0].where.AND);
    expect(json).toContain("closedAt");
    expect(json).toContain('"contains":"site"');
  });
});

describe("DealSummaryMapper.toNextActivity", () => {
  it("retorna null para undefined (include ausente)", () => {
    expect(DealSummaryMapper.toNextActivity(undefined)).toBeNull();
  });
});
