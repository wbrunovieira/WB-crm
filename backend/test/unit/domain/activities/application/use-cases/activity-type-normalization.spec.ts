/**
 * Um conceito, um código. O formulário web gravava visita como "visit" e o app só reconhece
 * "physical_visit": a visita registrada no desktop sumia de "Visitas do dia" (01/12/2026).
 * Criar e editar passam pelo value object ActivityType, que normaliza apelidos e recusa
 * tipos desconhecidos.
 */
import { describe, it, expect, beforeEach, vi } from "vitest";
import { right } from "@/core/either";
import { InMemoryActivitiesRepository } from "../../repositories/in-memory-activities.repository";
import { CreateActivityUseCase } from "@/domain/activities/application/use-cases/create-activity.use-case";
import { UpdateActivityUseCase } from "@/domain/activities/application/use-cases/update-activity.use-case";
import type { TriggerCallAnalysisUseCase } from "@/domain/integrations/call-analysis/application/use-cases/trigger-call-analysis.use-case";

let repo: InMemoryActivitiesRepository;
let create: CreateActivityUseCase;
let update: UpdateActivityUseCase;

beforeEach(() => {
  repo = new InMemoryActivitiesRepository();
  create = new CreateActivityUseCase(repo);
  const trigger = { execute: vi.fn().mockResolvedValue(right({ analysisId: "a-1" })) };
  update = new UpdateActivityUseCase(repo, trigger as unknown as TriggerCallAnalysisUseCase);
});

describe("Tipo de atividade — criação", () => {
  it('grava "visit" como "physical_visit"', async () => {
    const r = await create.execute({ ownerId: "u1", type: "visit", subject: "Visita", leadId: "l1" });
    expect(r.unwrap().activity.type).toBe("physical_visit");
  });

  it('grava "instagram" como "instagram_dm"', async () => {
    const r = await create.execute({ ownerId: "u1", type: "instagram", subject: "DM" });
    expect(r.unwrap().activity.type).toBe("instagram_dm");
  });

  it("recusa tipo desconhecido", async () => {
    const r = await create.execute({ ownerId: "u1", type: "telepatia", subject: "?" });
    expect(r.isLeft()).toBe(true);
    expect((r.value as Error).message).toContain("Tipo de atividade inválido");
  });
});

describe("Tipo de atividade — edição", () => {
  it('troca para "visit" grava "physical_visit"', async () => {
    const created = (await create.execute({ ownerId: "u1", type: "call", subject: "Ligar" })).unwrap().activity;
    const r = await update.execute({ id: created.id.toString(), requesterId: "u1", requesterRole: "sdr", type: "visit" });
    expect(r.unwrap().activity.type).toBe("physical_visit");
  });

  it("recusa troca para tipo desconhecido e não altera o registro", async () => {
    const created = (await create.execute({ ownerId: "u1", type: "call", subject: "Ligar" })).unwrap().activity;
    const r = await update.execute({ id: created.id.toString(), requesterId: "u1", requesterRole: "sdr", type: "xyz" });
    expect(r.isLeft()).toBe(true);
    expect((await repo.findByIdRaw(created.id.toString()))?.type).toBe("call");
  });
});
