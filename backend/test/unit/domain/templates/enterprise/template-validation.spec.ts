import { describe, it, expect } from "vitest";
import { validateTemplateText, formatValidationErrors } from "@/domain/templates/enterprise/template-validation";

describe("validateTemplateText", () => {
  it("aceita template só com variáveis conhecidas", () => {
    const r = validateTemplateText("Bom dia, Dra. {{primeiro_nome}}, de {{cidade}}", "whatsapp");
    expect(r.valid).toBe(true);
  });

  it("aponta placeholders em colchetes que correspondem a variáveis, com sugestão", () => {
    const r = validateTemplateText("Bom dia, Dra. [Nome]. Em [Cidade] e [Primeiro nome]", "whatsapp");
    expect(r.valid).toBe(false);
    expect(r.bracketPlaceholders).toEqual([
      { found: "[Nome]", suggestion: "{{nome}}" },
      { found: "[Cidade]", suggestion: "{{cidade}}" },
      { found: "[Primeiro nome]", suggestion: "{{primeiro_nome}}" },
    ]);
  });

  it("ignora colchetes que não são variáveis", () => {
    const r = validateTemplateText("Veja [aqui] o exemplo [1]", "whatsapp");
    expect(r.valid).toBe(true);
  });

  it("não confunde texto comum que coincide com alias ([WhatsApp], [site], [email])", () => {
    const r = validateTemplateText('<a href="https://wa.me/55">[WhatsApp]</a> [website] [phone]', "email");
    expect(r.valid).toBe(true);
  });

  it("aponta chaves desconhecidas", () => {
    const r = validateTemplateText("Oi {{apelido}}", "whatsapp");
    expect(r.valid).toBe(false);
    expect(r.unknownKeys).toEqual(["apelido"]);
  });

  it("variável exclusiva de campanha é desconhecida no WhatsApp mas válida no e-mail de campanha", () => {
    expect(validateTemplateText("{{link_descadastro}}", "whatsapp").unknownKeys).toEqual(["link_descadastro"]);
    expect(validateTemplateText("{{link_descadastro}}", "campaign").valid).toBe(true);
  });

  it("formata uma mensagem legível com as correções", () => {
    const r = validateTemplateText("[Cidade] {{apelido}}", "whatsapp");
    const msg = formatValidationErrors(r);
    expect(msg).toContain('"[Cidade]" → use {{cidade}}');
    expect(msg).toContain("{{apelido}}");
  });
});
