import { describe, it, expect } from "vitest";
import { dealsForContext, type DealOption } from "@/lib/activities/deals-for-context";

const deals: DealOption[] = [
  { id: "d1", title: "Do lead A", leadId: "A" },
  { id: "d2", title: "Do lead B", leadId: "B" },
  { id: "d3", title: "Da org X", organizationId: "X" },
  { id: "d4", title: "Do contato C", contactId: "C" },
];

describe("dealsForContext", () => {
  it("sem lead/organização/contato escolhidos, lista todos", () => {
    expect(dealsForContext(deals, {})).toHaveLength(4);
  });

  it("com lead escolhido, lista só os negócios dele", () => {
    expect(dealsForContext(deals, { leadId: "A" }).map((d) => d.id)).toEqual(["d1"]);
  });

  it("combina lead, organização e contatos escolhidos", () => {
    const ids = dealsForContext(deals, { leadId: "A", organizationId: "X", contactIds: ["C"] }).map((d) => d.id);
    expect(ids).toEqual(["d1", "d3", "d4"]);
  });

  it("mantém o negócio já selecionado mesmo fora do contexto", () => {
    const ids = dealsForContext(deals, { leadId: "A", selectedDealId: "d2" }).map((d) => d.id);
    expect(ids).toEqual(["d1", "d2"]);
  });

  it("lead sem negócios devolve lista vazia", () => {
    expect(dealsForContext(deals, { leadId: "Z" })).toEqual([]);
  });
});
