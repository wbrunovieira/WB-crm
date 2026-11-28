import { describe, it, expect, beforeEach } from "vitest";
import {
  ListTemplateVariablesUseCase,
  RenderTemplateUseCase,
  ValidateTemplateUseCase,
  TemplateEntityNotFoundError,
} from "@/domain/templates/application/use-cases/templates.use-cases";
import { InMemoryTemplateContextRepository } from "../fakes/in-memory-template-context.repository";

const NOW = new Date("2026-11-28T14:00:00.000Z");

describe("ListTemplateVariablesUseCase", () => {
  it("lista o catálogo com placeholder pronto para copiar", () => {
    const { variables } = new ListTemplateVariablesUseCase().execute().value;
    const cidade = variables.find((v) => v.key === "cidade");
    expect(cidade?.placeholder).toBe("{{cidade}}");
    expect(cidade?.channels).toBe("all");
  });

  it("filtra por canal (WhatsApp não tem link de descadastro)", () => {
    const { variables } = new ListTemplateVariablesUseCase().execute("whatsapp").value;
    expect(variables.some((v) => v.key === "link_descadastro")).toBe(false);
    expect(variables.some((v) => v.key === "primeiro_nome")).toBe(true);
  });
});

describe("RenderTemplateUseCase", () => {
  let repo: InMemoryTemplateContextRepository;
  let sut: RenderTemplateUseCase;

  beforeEach(() => {
    repo = new InMemoryTemplateContextRepository();
    sut = new RenderTemplateUseCase(repo);
    repo.senders.set("u1", { name: "Bruno Vieira", email: "bruno@wb.com" });
    repo.entities.push({
      ref: { type: "lead", id: "lead-1" },
      ownerId: "u1",
      data: {
        recipient: { name: "Bruna Oliveira | Advogada Criminalista" },
        company: { name: "Bruna Oliveira | Advogada Criminalista", city: "Muritiba" },
      },
    });
  });

  it("renderiza com os dados do lead e do remetente", async () => {
    const result = await sut.execute({
      texts: ["Dra. {{primeiro_nome}}, de {{cidade}}. Sou {{usuario}}."],
      entity: { type: "lead", id: "lead-1" },
      requesterId: "u1",
      requesterRole: "sdr",
      now: NOW,
    });
    expect(result.isRight()).toBe(true);
    expect(result.unwrap().results[0]).toEqual({
      text: "Dra. Bruna, de Muritiba. Sou Bruno Vieira.",
      missing: [],
      unknown: [],
    });
  });

  it("renderiza vários textos de uma vez (assunto + corpo)", async () => {
    const result = await sut.execute({
      texts: ["{{nome}}", "{{cidade}}"],
      entity: { type: "lead", id: "lead-1" },
      requesterId: "u1",
      requesterRole: "sdr",
    });
    expect(result.unwrap().results.map((r) => r.text)).toEqual(["Bruna Oliveira", "Muritiba"]);
  });

  it("reporta variáveis faltando sem inventar valor", async () => {
    const result = await sut.execute({
      texts: ["{{estado}}"],
      entity: { type: "lead", id: "lead-1" },
      requesterId: "u1",
      requesterRole: "sdr",
    });
    expect(result.unwrap().results[0]).toMatchObject({ text: "{{estado}}", missing: ["estado"] });
  });

  it("retorna erro quando o registro não existe ou não é acessível", async () => {
    const result = await sut.execute({
      texts: ["{{nome}}"],
      entity: { type: "lead", id: "lead-1" },
      requesterId: "outro",
      requesterRole: "sdr",
    });
    expect(result.isLeft()).toBe(true);
    expect(result.value).toBeInstanceOf(TemplateEntityNotFoundError);
  });

  it("modo sample usa os exemplos do catálogo (prévia do admin)", async () => {
    const result = await sut.execute({ texts: ["{{primeiro_nome}} {{cidade}}"], sample: true, requesterId: "u1", requesterRole: "admin" });
    expect(result.unwrap().results[0].text).toBe("Bruna Muritiba");
  });

  it("overrides vencem o registro e recipientName troca a pessoa", async () => {
    const result = await sut.execute({
      texts: ["{{primeiro_nome}} {{email}} {{cidade}}"],
      entity: { type: "lead", id: "lead-1" },
      overrides: { email: "joao@cliente.com" },
      recipientName: "João Pereira",
      requesterId: "u1",
      requesterRole: "sdr",
    });
    expect(result.unwrap().results[0].text).toBe("João joao@cliente.com Muritiba");
  });

  it("format html escapa os valores", async () => {
    repo.entities[0].data.company.name = "<b>x</b>";
    const result = await sut.execute({
      texts: ["{{empresa}}"], entity: { type: "lead", id: "lead-1" }, format: "html", requesterId: "u1", requesterRole: "sdr",
    });
    expect(result.unwrap().results[0].text).toBe("&lt;b&gt;x&lt;/b&gt;");
  });

  it("sem registro usa remetente e fallback", async () => {
    const result = await sut.execute({
      texts: ["{{nome}} {{usuario}}"],
      fallback: { nome: "Fulano" },
      requesterId: "u1",
      requesterRole: "sdr",
    });
    expect(result.unwrap().results[0].text).toBe("Fulano Bruno Vieira");
  });
});

describe("ValidateTemplateUseCase", () => {
  it("junta os problemas de vários textos", () => {
    const r = new ValidateTemplateUseCase().execute(["[Nome]", "{{apelido}}"], "email").value;
    expect(r.valid).toBe(false);
    expect(r.bracketPlaceholders).toHaveLength(1);
    expect(r.unknownKeys).toEqual(["apelido"]);
  });
});
