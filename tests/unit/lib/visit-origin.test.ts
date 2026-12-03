import { describe, it, expect } from "vitest";
import { withVisitNumbers, visitOriginLabel } from "@/lib/visit-origin";

const v = (id: string, extra: Record<string, unknown> = {}) => ({
  id, type: "physical_visit", completed: true, completedAt: `2026-12-0${id}T12:00:00Z`, ...extra,
});

describe("withVisitNumbers", () => {
  it("numera as visitas feitas da mais antiga para a mais nova", () => {
    const r = withVisitNumbers([v("3"), v("1"), v("2")]);
    expect(r.map((a) => [a.id, a.visitNumber])).toEqual([["3", 3], ["1", 1], ["2", 2]]);
  });

  it("não conta pendente, pulada, ligação nem reunião online", () => {
    const r = withVisitNumbers([
      v("1", { completed: false }),
      v("2", { skippedAt: "2026-12-02T12:00:00Z" }),
      v("3", { type: "call" }),
      v("4", { type: "meeting" }),
      v("5", { type: "meeting", isPresential: true }),
    ]);
    expect(r.map((a) => a.visitNumber)).toEqual([undefined, undefined, undefined, undefined, 1]);
  });
});

describe("visitOriginLabel", () => {
  it("traduz e devolve null quando não há origem", () => {
    expect(visitOriginLabel("door_to_door")).toBe("Porta a porta");
    expect(visitOriginLabel(null)).toBeNull();
  });
});
