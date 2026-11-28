import { describe, it, expect } from "vitest";
import { renderTemplate, findPlaceholders } from "@/domain/templates/enterprise/template-renderer";
import type { TemplateContext } from "@/domain/templates/enterprise/template-context";

// 2026-11-28 11:00 in São Paulo (UTC-3) → morning
const NOW = new Date("2026-11-28T14:00:00.000Z");

function ctx(overrides: Partial<TemplateContext> = {}): TemplateContext {
  return {
    recipient: { name: "Bruna Oliveira", email: "bruna@adv.com", phone: "+5575988342729", role: "Sócia" },
    company: {
      name: "Bruna Oliveira | Advogada Criminalista",
      city: "Muritiba",
      state: "Bahia",
      neighborhood: "Centro",
      address: "R. Geraldino Almeida",
      segment: "Advocacia criminal",
      website: null,
      rating: 4.9,
      reviewsCount: 33,
    },
    sender: { name: "Bruno Vieira", email: "bruno@wb.com" },
    now: NOW,
    ...overrides,
  };
}

describe("renderTemplate", () => {
  it("substitui nome, primeiro nome e cidade", () => {
    const r = renderTemplate("Bom dia, Dra. {{primeiro_nome}}! Advogado em {{cidade}} — {{nome}}", ctx());
    expect(r.text).toBe("Bom dia, Dra. Bruna! Advogado em Muritiba — Bruna Oliveira");
    expect(r.missing).toEqual([]);
    expect(r.unknown).toEqual([]);
  });

  it("aceita variações de escrita da chave (maiúsculas, hífen, espaços, acento)", () => {
    const r = renderTemplate("{{ Primeiro-Nome }} {{CIDADE}} {{primeiro nome}} {{avaliações}}", ctx());
    expect(r.text).toBe("Bruna Muritiba Bruna 33");
  });

  it("aceita aliases em inglês", () => {
    const r = renderTemplate("{{first-name}} {{company}} {{role}}", ctx());
    expect(r.text).toBe("Bruna Bruna Oliveira | Advogada Criminalista Sócia");
  });

  it("formata nota do Google no padrão brasileiro", () => {
    expect(renderTemplate("{{nota_google}}", ctx()).text).toBe("4,9");
    expect(renderTemplate("{{nota_google}}", ctx({ company: { rating: 5 } })).text).toBe("5,0");
  });

  it("gera data e cumprimento no fuso de São Paulo", () => {
    expect(renderTemplate("{{data}}", ctx()).text).toBe("28/11/2026");
    expect(renderTemplate("{{cumprimento}}", ctx()).text).toBe("Bom dia");
    expect(renderTemplate("{{cumprimento}}", ctx({ now: new Date("2026-11-28T17:00:00.000Z") })).text).toBe("Boa tarde");
    expect(renderTemplate("{{cumprimento}}", ctx({ now: new Date("2026-11-28T23:30:00.000Z") })).text).toBe("Boa noite");
  });

  it("mantém {{chave}} visível e lista como faltando quando não há valor (modo padrão)", () => {
    const r = renderTemplate("Em {{cidade}} e {{site}}", ctx({ company: { city: "" } }));
    expect(r.text).toBe("Em {{cidade}} e {{site}}");
    expect(r.missing).toEqual(["cidade", "site"]);
  });

  it("no modo empty troca variável sem valor por string vazia", () => {
    const r = renderTemplate("Site: {{site}}.", ctx(), { onMissing: "empty" });
    expect(r.text).toBe("Site: .");
    expect(r.missing).toEqual(["site"]);
  });

  it("mantém chave desconhecida intacta e lista em unknown", () => {
    const r = renderTemplate("Oi {{apelido}}", ctx());
    expect(r.text).toBe("Oi {{apelido}}");
    expect(r.unknown).toEqual(["apelido"]);
  });

  it("variáveis custom têm prioridade sobre o catálogo e aceitam chaves novas", () => {
    const r = renderTemplate("{{cidade}} {{apelido}}", ctx({ custom: { Cidade: "Salvador", apelido: "Bru" } }));
    expect(r.text).toBe("Salvador Bru");
  });

  it("fallback só preenche o que o contexto não resolveu", () => {
    const r = renderTemplate("{{nome}} {{email}}", ctx({ recipient: { name: "Bruna", email: null } }), {
      fallback: { nome: "Outro", email: "x@y.com" },
    });
    expect(r.text).toBe("Bruna x@y.com");
  });

  it("não lista a mesma chave duas vezes", () => {
    const r = renderTemplate("{{site}} {{site}}", ctx());
    expect(r.missing).toEqual(["site"]);
  });

  it("saudacao usa primeiro nome e cai para a empresa", () => {
    expect(renderTemplate("{{saudacao}}", ctx()).text).toBe("Bruna");
    expect(renderTemplate("{{saudacao}}", ctx({ recipient: {}, company: { name: "ACME" } })).text).toBe("ACME");
  });
});

describe("renderTemplate — segurança e canal", () => {
  it("escapeHtml neutraliza HTML vindo dos dados do registro", () => {
    const evil = ctx({ company: { name: '<img src=x onerror="alert(1)">' } });
    const r = renderTemplate("<p>{{empresa}}</p>", evil, { escapeHtml: true });
    expect(r.text).toBe("<p>&lt;img src=x onerror=&quot;alert(1)&quot;&gt;</p>");
  });

  it("sem escapeHtml o texto puro (WhatsApp) não é alterado", () => {
    const r = renderTemplate("{{empresa}}", ctx({ company: { name: "Silva & Filhos" } }));
    expect(r.text).toBe("Silva & Filhos");
  });

  it("com channel, variável de outro canal vira unknown", () => {
    const r = renderTemplate("{{saudacao}}", ctx(), { channel: "whatsapp" });
    expect(r.text).toBe("{{saudacao}}");
    expect(r.unknown).toEqual(["saudacao"]);
  });
});

describe("findPlaceholders", () => {
  it("retorna as chaves normalizadas, sem repetição", () => {
    expect(findPlaceholders("{{Nome}} {{ cidade }} {{nome}}")).toEqual(["nome", "cidade"]);
  });
});
