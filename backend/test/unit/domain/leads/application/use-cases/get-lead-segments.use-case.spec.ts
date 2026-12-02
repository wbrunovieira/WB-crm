import { describe, it, expect, beforeEach } from "vitest";
import { GetLeadSegmentsUseCase } from "@/domain/leads/application/use-cases/get-lead-segments.use-case";
import { InMemoryLeadsRepository } from "../../repositories/in-memory-leads.repository";
import { Lead } from "@/domain/leads/enterprise/entities/lead";
import { UniqueEntityID } from "@/core/unique-entity-id";

function makeLead(id: string, segment?: string): Lead {
  const lead = Lead.create(
    { ownerId: "user-1", businessName: "Empresa" } as Parameters<typeof Lead.create>[0],
    new UniqueEntityID(id),
  );
  if (segment !== undefined) lead.update({ segment });
  return lead;
}

describe("GetLeadSegmentsUseCase", () => {
  let repo: InMemoryLeadsRepository;
  let sut: GetLeadSegmentsUseCase;

  beforeEach(() => {
    repo = new InMemoryLeadsRepository();
    sut = new GetLeadSegmentsUseCase(repo);
  });

  it("retorna lista vazia quando nenhum lead tem segmento", async () => {
    repo.items = [makeLead("l1"), makeLead("l2", "   ")];
    expect(await sut.execute("user-1", "sdr")).toEqual([]);
  });

  it("retorna segmentos distintos em ordem alfabética (pt-BR, ignorando acento)", async () => {
    repo.items = [makeLead("l1", "Escola de Lutas"), makeLead("l2", "Academia"), makeLead("l3", "Ótica"), makeLead("l4", "Escola de Lutas")];
    expect(await sut.execute("user-1", "sdr")).toEqual(["Academia", "Escola de Lutas", "Ótica"]);
  });

  it("junta variações de maiúscula/espaço numa opção só", async () => {
    repo.items = [makeLead("l1", "Academia"), makeLead("l2", "academia "), makeLead("l3", " ACADEMIA")];
    expect(await sut.execute("user-1", "sdr")).toEqual(["Academia"]);
  });
});
