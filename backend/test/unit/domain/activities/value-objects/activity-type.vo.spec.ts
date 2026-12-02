import { describe, it, expect } from "vitest";
import { ActivityType, ACTIVITY_TYPES, normalizeActivityType } from "@/domain/activities/enterprise/value-objects/activity-type.vo";

describe("ActivityType", () => {
  it("aceita todos os tipos oficiais", () => {
    for (const t of ACTIVITY_TYPES) {
      expect(ActivityType.create(t).unwrap().value).toBe(t);
    }
  });

  it("converte o código antigo de visita do desktop para physical_visit", () => {
    expect(ActivityType.create("visit").unwrap().value).toBe("physical_visit");
  });

  it("converte instagram para instagram_dm", () => {
    expect(ActivityType.create("instagram").unwrap().value).toBe("instagram_dm");
  });

  it("ignora maiúsculas, espaços e hífen", () => {
    expect(ActivityType.create("  Physical-Visit ").unwrap().value).toBe("physical_visit");
    expect(ActivityType.create("WHATSAPP").unwrap().value).toBe("whatsapp");
  });

  it("aceita apelidos em português", () => {
    expect(ActivityType.create("visita").unwrap().value).toBe("physical_visit");
    expect(ActivityType.create("visita presencial").unwrap().value).toBe("physical_visit");
    expect(ActivityType.create("reuniao").unwrap().value).toBe("meeting");
    expect(ActivityType.create("ligacao").unwrap().value).toBe("call");
  });

  it("recusa tipo desconhecido listando os válidos", () => {
    const r = ActivityType.create("telepatia");
    expect(r.isLeft()).toBe(true);
    expect((r.value as Error).message).toContain("physical_visit");
  });

  it("recusa vazio", () => {
    expect(ActivityType.create("").isLeft()).toBe(true);
    expect(ActivityType.create(undefined).isLeft()).toBe(true);
  });
});

describe("normalizeActivityType", () => {
  it("normaliza apelidos e devolve o valor original quando desconhecido (uso interno, sem falhar)", () => {
    expect(normalizeActivityType("visit")).toBe("physical_visit");
    expect(normalizeActivityType("instagram")).toBe("instagram_dm");
    expect(normalizeActivityType("call")).toBe("call");
    expect(normalizeActivityType("algo_novo")).toBe("algo_novo");
  });
});
