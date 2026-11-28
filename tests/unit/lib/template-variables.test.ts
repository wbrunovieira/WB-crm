import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/api-client", () => ({ apiFetch: vi.fn() }));

import { apiFetch } from "@/lib/api-client";
import {
  findUnresolvedPlaceholders,
  hasTarget,
  fetchTemplateVariables,
  renderTemplates,
} from "@/lib/template-variables";

describe("findUnresolvedPlaceholders", () => {
  it("lista placeholders restantes sem repetição", () => {
    expect(findUnresolvedPlaceholders("Oi {{cidade}}, {{ site }} e {{cidade}}")).toEqual(["{{cidade}}", "{{site}}"]);
  });

  it("retorna vazio quando tudo foi resolvido", () => {
    expect(findUnresolvedPlaceholders("Bom dia, Dra. Bruna")).toEqual([]);
  });

  it("ignora chaves simples e colchetes", () => {
    expect(findUnresolvedPlaceholders("{nome} [Cidade]")).toEqual([]);
  });
});

describe("hasTarget", () => {
  it("é verdadeiro com qualquer id de registro", () => {
    expect(hasTarget({ leadId: "l1" })).toBe(true);
    expect(hasTarget({ partnerId: "p1" })).toBe(true);
    expect(hasTarget({})).toBe(false);
  });
});

describe("chamadas à API", () => {
  beforeEach(() => vi.mocked(apiFetch).mockReset());

  it("busca variáveis filtrando por canal", async () => {
    vi.mocked(apiFetch).mockResolvedValue([]);
    await fetchTemplateVariables("tok", "whatsapp");
    expect(apiFetch).toHaveBeenCalledWith("/templates/variables?channel=whatsapp", "tok");
  });

  it("renderiza textos para o registro informado", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ results: [{ text: "Oi Bruna", missing: [], unknown: [] }] });
    const results = await renderTemplates("tok", ["Oi {{primeiro_nome}}"], { leadId: "l1" });
    expect(results[0].text).toBe("Oi Bruna");
    expect(apiFetch).toHaveBeenCalledWith("/templates/render", "tok", {
      method: "POST",
      body: JSON.stringify({ texts: ["Oi {{primeiro_nome}}"], leadId: "l1" }),
    });
  });
});
