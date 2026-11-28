import { describe, it, expect } from "vitest";
import { displayName, firstName, looksLikeCompany } from "@/domain/templates/enterprise/name-rules";

describe("displayName", () => {
  it("remove o sufixo depois de |", () => {
    expect(displayName("Bruna Oliveira | Advogada Criminalista")).toBe("Bruna Oliveira");
  });

  it("remove o sufixo depois de traço com espaços (-, –, —)", () => {
    expect(displayName("Carlos Lima - Advocacia Criminal")).toBe("Carlos Lima");
    expect(displayName("Carlos Lima – Criminalista")).toBe("Carlos Lima");
    expect(displayName("Carlos Lima — Criminalista")).toBe("Carlos Lima");
  });

  it("mantém hífen de nome composto", () => {
    expect(displayName("Ana-Maria Souza")).toBe("Ana-Maria Souza");
  });

  it("retorna vazio para null/undefined/brancos", () => {
    expect(displayName(null)).toBe("");
    expect(displayName(undefined)).toBe("");
    expect(displayName("   ")).toBe("");
  });
});

describe("firstName", () => {
  it("pega a primeira palavra do nome de exibição", () => {
    expect(firstName("Bruna Oliveira | Advogada Criminalista")).toBe("Bruna");
  });

  it("ignora pronomes de tratamento", () => {
    expect(firstName("Dra. Bruna Oliveira")).toBe("Bruna");
    expect(firstName("dr Carlos Lima")).toBe("Carlos");
    expect(firstName("Dr(a). Paula")).toBe("Paula");
    expect(firstName("Prof. Dr. João Silva")).toBe("João");
  });

  it("retorna vazio quando só há tratamento", () => {
    expect(firstName("Dra.")).toBe("");
    expect(firstName("")).toBe("");
  });
});

describe("looksLikeCompany", () => {
  it("detecta nomes de escritório/empresa", () => {
    expect(looksLikeCompany("Silva & Associados")).toBe(true);
    expect(looksLikeCompany("Escritório Lima Advocacia")).toBe(true);
    expect(looksLikeCompany("Souza Advogados Associados")).toBe(true);
    expect(looksLikeCompany("Clínica Bem Estar Ltda")).toBe(true);
  });

  it("não marca nomes de pessoa", () => {
    expect(looksLikeCompany("Bruna Oliveira")).toBe(false);
    expect(looksLikeCompany("Dr. Carlos Lima")).toBe(false);
  });
});
