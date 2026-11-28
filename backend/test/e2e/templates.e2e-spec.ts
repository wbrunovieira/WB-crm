import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { Test } from "@nestjs/testing";
import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { AppModule } from "@/app.module";
import { PrismaService } from "@/infra/database/prisma.service";
import { JwtService } from "@nestjs/jwt";

const OWNER_EMAIL = "e2e-templates-owner@test.com";
const OTHER_EMAIL = "e2e-templates-other@test.com";
const ADMIN_EMAIL = "e2e-templates-admin@test.com";
const TEMPLATE_PREFIX = "E2E-TPL-";

let app: INestApplication;
let prisma: PrismaService;
let ownerToken: string;
let otherToken: string;
let adminToken: string;
let leadId: string;
let leadContactId: string;
let bareLeadId: string;

async function cleanup() {
  await prisma.whatsAppTemplate.deleteMany({ where: { name: { startsWith: TEMPLATE_PREFIX } } });
  await prisma.gmailTemplate.deleteMany({ where: { name: { startsWith: TEMPLATE_PREFIX } } });
  const users = await prisma.user.findMany({ where: { email: { in: [OWNER_EMAIL, OTHER_EMAIL, ADMIN_EMAIL] } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  if (ids.length) {
    await prisma.leadContact.deleteMany({ where: { lead: { ownerId: { in: ids } } } });
    await prisma.lead.deleteMany({ where: { ownerId: { in: ids } } });
  }
}

beforeAll(async () => {
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication();
  await app.init();
  prisma = module.get(PrismaService);
  const jwt = module.get(JwtService);

  await cleanup(); // shared dev DB: start clean

  const mk = async (email: string, name: string, role: string) => {
    const u = await prisma.user.upsert({ where: { email }, update: { name, role }, create: { email, name, password: "hashed", role } });
    return { user: u, token: jwt.sign({ sub: u.id, name: u.name, email: u.email, role: u.role }) };
  };
  const owner = await mk(OWNER_EMAIL, "Bruno Vieira", "sdr");
  ownerToken = owner.token;
  otherToken = (await mk(OTHER_EMAIL, "Outro SDR", "sdr")).token;
  adminToken = (await mk(ADMIN_EMAIL, "Admin E2E", "admin")).token;

  const lead = await prisma.lead.create({
    data: {
      businessName: "Bruna Oliveira | Advogada Criminalista",
      city: "Muritiba",
      state: "Bahia",
      rating: 4.9,
      userRatingsTotal: 33,
      ownerId: owner.user.id,
    },
  });
  leadId = lead.id;
  const lc = await prisma.leadContact.create({
    data: { leadId, name: "Dr. Carlos Lima", role: "Sócio", isPrimary: false },
  });
  leadContactId = lc.id;

  const bare = await prisma.lead.create({ data: { businessName: "Silva & Associados Advocacia", ownerId: owner.user.id } });
  bareLeadId = bare.id;
});

afterAll(async () => {
  await cleanup();
  await prisma.user.deleteMany({ where: { email: { in: [OWNER_EMAIL, OTHER_EMAIL, ADMIN_EMAIL] } } });
  await app.close();
});

describe("GET /templates/variables (e2e)", () => {
  it("exige autenticação", async () => {
    await request(app.getHttpServer()).get("/templates/variables").expect(401);
  });

  it("lista o catálogo filtrado por canal", async () => {
    const res = await request(app.getHttpServer())
      .get("/templates/variables?channel=whatsapp")
      .set("Authorization", `Bearer ${ownerToken}`)
      .expect(200);
    const keys = res.body.map((v: { key: string }) => v.key);
    expect(keys).toEqual(expect.arrayContaining(["nome", "primeiro_nome", "cidade", "nota_google", "avaliacoes"]));
    expect(keys).not.toContain("link_descadastro");
  });

  it("rejeita canal inválido", async () => {
    await request(app.getHttpServer()).get("/templates/variables?channel=sms").set("Authorization", `Bearer ${ownerToken}`).expect(400);
  });
});

describe("POST /templates/render (e2e)", () => {
  it("resolve variáveis com os dados do lead (contato específico do lead)", async () => {
    const res = await request(app.getHttpServer())
      .post("/templates/render")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ text: "Dr. {{primeiro_nome}}, {{cidade}} ({{nota_google}}, {{avaliacoes}} avaliações). {{usuario}}", leadId, leadContactId })
      .expect(200);
    expect(res.body.results[0]).toEqual({
      text: "Dr. Carlos, Muritiba (4,9, 33 avaliações). Bruno Vieira",
      missing: [],
      unknown: [],
    });
  });

  it("resolve campos da empresa e vários textos de uma vez", async () => {
    const res = await request(app.getHttpServer())
      .post("/templates/render")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ texts: ["{{empresa}}", "{{estado}}"], leadId })
      .expect(200);
    expect(res.body.results.map((r: { text: string }) => r.text)).toEqual(["Bruna Oliveira | Advogada Criminalista", "Bahia"]);
  });

  it("nome de escritório não vira nome de pessoa: {{primeiro_nome}} fica pendente", async () => {
    const res = await request(app.getHttpServer())
      .post("/templates/render")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ text: "Olá {{primeiro_nome}}, de {{cidade}}", leadId: bareLeadId })
      .expect(200);
    expect(res.body.results[0]).toEqual({
      text: "Olá {{primeiro_nome}}, de {{cidade}}",
      missing: ["primeiro_nome", "cidade"],
      unknown: [],
    });
  });

  it("contato pedido que não é deste lead deixa as variáveis de pessoa pendentes", async () => {
    const res = await request(app.getHttpServer())
      .post("/templates/render")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ text: "{{primeiro_nome}} de {{cidade}}", leadId, leadContactId: "nao-existe" })
      .expect(200);
    expect(res.body.results[0]).toMatchObject({ text: "{{primeiro_nome}} de Muritiba", missing: ["primeiro_nome"] });
  });

  it("format html escapa e overrides vencem o registro", async () => {
    const res = await request(app.getHttpServer())
      .post("/templates/render")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ texts: ["<p>{{empresa}}</p>"], leadId, format: "html", overrides: { email: "x@y.com" } })
      .expect(200);
    expect(res.body.results[0].text).toBe("<p>Bruna Oliveira | Advogada Criminalista</p>");
  });

  it("outro SDR não acessa o lead (404)", async () => {
    await request(app.getHttpServer())
      .post("/templates/render")
      .set("Authorization", `Bearer ${otherToken}`)
      .send({ text: "{{nome}}", leadId })
      .expect(404);
  });

  it("admin acessa qualquer lead", async () => {
    await request(app.getHttpServer())
      .post("/templates/render")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ text: "{{cidade}}", leadId })
      .expect(200);
  });

  it("sample usa os exemplos do catálogo", async () => {
    const res = await request(app.getHttpServer())
      .post("/templates/render")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ text: "{{primeiro_nome}} de {{cidade}}", sample: true })
      .expect(200);
    expect(res.body.results[0].text).toBe("Bruna de Muritiba");
  });

  it("exige text/texts", async () => {
    await request(app.getHttpServer()).post("/templates/render").set("Authorization", `Bearer ${ownerToken}`).send({ leadId }).expect(400);
  });
});

describe("POST /templates/validate (e2e)", () => {
  it("aponta [Cidade] com sugestão", async () => {
    const res = await request(app.getHttpServer())
      .post("/templates/validate")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ text: "Em [Cidade]", channel: "whatsapp" })
      .expect(200);
    expect(res.body.valid).toBe(false);
    expect(res.body.bracketPlaceholders).toEqual([{ found: "[Cidade]", suggestion: "{{cidade}}" }]);
  });
});

describe("Salvar templates com validação (e2e)", () => {
  it("WhatsApp: [Nome] → 400 com sugestão; {{nome}} → 201", async () => {
    const bad = await request(app.getHttpServer())
      .post("/whatsapp/templates")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: `${TEMPLATE_PREFIX}bad`, text: "Bom dia, Dra. [Nome]" })
      .expect(400);
    expect(bad.body.message).toContain("{{nome}}");

    await request(app.getHttpServer())
      .post("/whatsapp/templates")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: `${TEMPLATE_PREFIX}ok`, text: "Bom dia, Dra. {{primeiro_nome}}" })
      .expect(201);
  });

  it("WhatsApp: SDR continua sem permissão (401)", async () => {
    await request(app.getHttpServer())
      .post("/whatsapp/templates")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: `${TEMPLATE_PREFIX}sdr`, text: "Oi {{nome}}" })
      .expect(401);
  });

  it("Gmail: [Cidade] no corpo → 400", async () => {
    await request(app.getHttpServer())
      .post("/email/templates")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: `${TEMPLATE_PREFIX}gmail`, subject: "Oi {{nome}}", body: "<p>Em [Cidade]</p>" })
      .expect(400);
  });
});
