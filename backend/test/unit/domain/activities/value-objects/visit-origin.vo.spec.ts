import { describe, it, expect } from "vitest";
import { VisitOrigin, VISIT_ORIGINS, acceptsVisitOrigin } from "@/domain/activities/enterprise/value-objects/visit-origin.vo";

describe("VisitOrigin", () => {
  it("aceita as quatro origens oficiais", () => {
    for (const v of VISIT_ORIGINS) expect(VisitOrigin.create(v).unwrap().value).toBe(v);
    expect(VISIT_ORIGINS).toEqual(["door_to_door", "scheduled_by_me", "scheduled_by_client", "return_visit"]);
  });

  it("recusa valor desconhecido listando os válidos", () => {
    const r = VisitOrigin.create("qualquer");
    expect(r.isLeft()).toBe(true);
    expect((r.value as Error).message).toContain("Origem da visita inválida");
    expect((r.value as Error).message).toContain("door_to_door");
  });

  it("só visita presencial e reunião carregam origem", () => {
    expect(acceptsVisitOrigin("physical_visit")).toBe(true);
    expect(acceptsVisitOrigin("meeting")).toBe(true);
    expect(acceptsVisitOrigin("call")).toBe(false);
  });
});
