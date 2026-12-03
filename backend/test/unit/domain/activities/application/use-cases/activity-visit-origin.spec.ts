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
  const trigger = { execute: vi.fn().mockResolvedValue(right({ analysisId: "a" })) };
  update = new UpdateActivityUseCase(repo, trigger as unknown as TriggerCallAnalysisUseCase);
});

const base = { ownerId: "u1", subject: "Visita", leadId: "l1" };
const patch = (id: string, body: Record<string, unknown>) =>
  update.execute({ id, requesterId: "u1", requesterRole: "sdr", ...body } as never);

describe("Origem da visita", () => {
  it("grava a origem na criação de visita", async () => {
    const r = await create.execute({ ...base, type: "physical_visit", visitOrigin: "door_to_door" });
    expect(r.unwrap().activity.visitOrigin).toBe("door_to_door");
  });

  it("é opcional (clientes antigos continuam funcionando)", async () => {
    const r = await create.execute({ ...base, type: "physical_visit" });
    expect(r.unwrap().activity.visitOrigin).toBeUndefined();
  });

  it("recusa origem desconhecida", async () => {
    const r = await create.execute({ ...base, type: "physical_visit", visitOrigin: "x" });
    expect(r.isLeft()).toBe(true);
  });

  it("ignora origem em tipos que não são visita/reunião", async () => {
    const r = await create.execute({ ...base, type: "call", visitOrigin: "door_to_door" });
    expect(r.unwrap().activity.visitOrigin).toBeUndefined();
  });

  it("edita e limpa a origem", async () => {
    const a = (await create.execute({ ...base, type: "physical_visit", visitOrigin: "door_to_door" })).unwrap().activity;
    expect((await patch(a.id.toString(), { visitOrigin: "return_visit" })).unwrap().activity.visitOrigin).toBe("return_visit");
    expect((await patch(a.id.toString(), { visitOrigin: null })).unwrap().activity.visitOrigin).toBeUndefined();
  });

  it("limpa a origem quando o tipo deixa de ser visita", async () => {
    const a = (await create.execute({ ...base, type: "physical_visit", visitOrigin: "door_to_door" })).unwrap().activity;
    expect((await patch(a.id.toString(), { type: "call" })).unwrap().activity.visitOrigin).toBeUndefined();
  });

  it("visita retipada como reunião sem informar origem perde a origem antiga", async () => {
    const a = (await create.execute({ ...base, type: "physical_visit", visitOrigin: "door_to_door" })).unwrap().activity;
    expect((await patch(a.id.toString(), { type: "meeting" })).unwrap().activity.visitOrigin).toBeUndefined();
  });

  it('app antigo: "Visita porta a porta — X" sem origem vira door_to_door', async () => {
    const r = await create.execute({ ...base, type: "physical_visit", subject: "Visita porta a porta — Academia" });
    expect(r.unwrap().activity.visitOrigin).toBe("door_to_door");
  });
});
