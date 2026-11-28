import { describe, it, expect, beforeEach } from "vitest";
import {
  CreateWhatsAppTemplateUseCase,
  UpdateWhatsAppTemplateUseCase,
  InvalidTemplateError,
  UnauthorizedError,
} from "@/domain/integrations/whatsapp/application/use-cases/whatsapp-templates.use-cases";
import {
  WhatsAppTemplatesRepository,
  type WhatsAppTemplateRecord,
} from "@/domain/integrations/whatsapp/application/repositories/whatsapp-templates.repository";
import {
  CreateGmailTemplateUseCase,
  UpdateGmailTemplateUseCase,
  InvalidGmailTemplateError,
} from "@/domain/integrations/email/application/use-cases/gmail-templates.use-cases";
import {
  GmailTemplatesRepository,
  type GmailTemplateRecord,
} from "@/domain/integrations/email/application/repositories/gmail-templates.repository";

class InMemoryWhatsAppTemplates extends WhatsAppTemplatesRepository {
  items: WhatsAppTemplateRecord[] = [];
  async findAll() { return this.items; }
  async create(data: { name: string; text: string; category?: string }) {
    const t = { id: `t${this.items.length + 1}`, category: data.category ?? null, active: true, createdAt: new Date(), updatedAt: new Date(), name: data.name, text: data.text };
    this.items.push(t);
    return t;
  }
  async update(id: string, data: Partial<WhatsAppTemplateRecord>) {
    const t = this.items.find((i) => i.id === id)!;
    Object.assign(t, data);
    return t;
  }
  async delete() {}
}

class InMemoryGmailTemplates extends GmailTemplatesRepository {
  items: GmailTemplateRecord[] = [];
  async findAll() { return this.items; }
  async create(data: { name: string; subject: string; body: string; category?: string }) {
    const t = { id: `g${this.items.length + 1}`, category: data.category ?? null, active: true, createdAt: new Date(), updatedAt: new Date(), ...data };
    this.items.push(t as GmailTemplateRecord);
    return t as GmailTemplateRecord;
  }
  async update(id: string, data: Partial<GmailTemplateRecord>) {
    const t = this.items.find((i) => i.id === id)!;
    Object.assign(t, data);
    return t;
  }
  async delete() {}
}

describe("WhatsApp templates — validação ao salvar", () => {
  let repo: InMemoryWhatsAppTemplates;

  beforeEach(() => { repo = new InMemoryWhatsAppTemplates(); });

  it("salva template com {{variaveis}} válidas", async () => {
    const r = await new CreateWhatsAppTemplateUseCase(repo).execute({
      name: "Criminalista", text: "Bom dia, Dra. {{primeiro_nome}}! Em {{cidade}}…", requesterRole: "admin",
    });
    expect(r.isRight()).toBe(true);
    expect(repo.items).toHaveLength(1);
  });

  it("rejeita [Nome]/[Cidade] e sugere a variável correta", async () => {
    const r = await new CreateWhatsAppTemplateUseCase(repo).execute({
      name: "Criminalista", text: "Bom dia, Dra. [Nome]! Em [Cidade]…", requesterRole: "admin",
    });
    expect(r.isLeft()).toBe(true);
    expect(r.value).toBeInstanceOf(InvalidTemplateError);
    expect((r.value as Error).message).toContain('"[Nome]" → use {{nome}}');
    expect((r.value as Error).message).toContain('"[Cidade]" → use {{cidade}}');
    expect(repo.items).toHaveLength(0);
  });

  it("rejeita chave desconhecida", async () => {
    const r = await new CreateWhatsAppTemplateUseCase(repo).execute({ name: "X", text: "Oi {{apelido}}", requesterRole: "admin" });
    expect(r.value).toBeInstanceOf(InvalidTemplateError);
  });

  it("continua exigindo admin", async () => {
    const r = await new CreateWhatsAppTemplateUseCase(repo).execute({ name: "X", text: "Oi", requesterRole: "sdr" });
    expect(r.value).toBeInstanceOf(UnauthorizedError);
  });

  it("no update só valida quando o texto muda (dá para desativar template antigo)", async () => {
    repo.items.push({ id: "old", name: "Antigo", text: "Oi [Nome]", category: null, active: true, createdAt: new Date(), updatedAt: new Date() });
    const sut = new UpdateWhatsAppTemplateUseCase(repo);
    expect((await sut.execute({ id: "old", active: false, requesterRole: "admin" })).isRight()).toBe(true);
    expect((await sut.execute({ id: "old", text: "Oi [Nome]", requesterRole: "admin" })).value).toBeInstanceOf(InvalidTemplateError);
    expect((await sut.execute({ id: "old", text: "Oi {{nome}}", requesterRole: "admin" })).isRight()).toBe(true);
  });
});

describe("Gmail templates — validação ao salvar", () => {
  it("valida assunto e corpo", async () => {
    const repo = new InMemoryGmailTemplates();
    const create = new CreateGmailTemplateUseCase(repo);
    expect((await create.execute({ name: "A", subject: "Oi {{nome}}", body: "<p>{{empresa}}</p>" })).isRight()).toBe(true);
    expect((await create.execute({ name: "B", subject: "Oi [Nome]", body: "<p>ok</p>" })).value).toBeInstanceOf(InvalidGmailTemplateError);
    expect((await create.execute({ name: "C", subject: "Oi", body: "<p>{{xyz}}</p>" })).value).toBeInstanceOf(InvalidGmailTemplateError);

    const update = new UpdateGmailTemplateUseCase(repo);
    expect((await update.execute({ id: "g1", active: false })).isRight()).toBe(true);
    expect((await update.execute({ id: "g1", body: "[Cidade]" })).value).toBeInstanceOf(InvalidGmailTemplateError);
  });
});
