import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { Test } from "@nestjs/testing";
import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { AppModule } from "@/app.module";
import { PrismaService } from "@/infra/database/prisma.service";
import { JwtService } from "@nestjs/jwt";

let app: INestApplication;
let prisma: PrismaService;
let jwt: JwtService;
let token: string;
let ownerId: string;

const ALL_FIELDS_PAYLOAD = {
  businessName: "Tech Solutions Ltda",
  registeredName: "Tech Solutions Ltda ME",
  foundationDate: "2010-03-15",
  companyRegistrationID: "11222333000181",
  address: "Rua das Flores, 123",
  city: "São Paulo",
  state: "SP",
  country: "Brasil",
  zipCode: "01310-100",
  phone: "+55 11 3456-7890",
  whatsapp: "+5511987654321",
  website: "https://techsolutions.com.br",
  email: "contato@techsolutions.com.br",
  instagram: "@techsolutions",
  linkedin: "linkedin.com/company/techsolutions",
  companyOwner: "João Silva",
  companySize: "11-50",
  revenue: 500000,
  employeesCount: 30,
  description: "Empresa de tecnologia focada em soluções web",
  quality: "warm",
  status: "contacted",
  starRating: 4,
  socialMedia: "artes_frequentes",
  metaAds: "sim",
  googleAds: "nao",
  source: "Indicação",
  languages: [{ code: "pt-BR", isPrimary: true }, { code: "en", isPrimary: false }],
  referredByPartnerId: null,
};

beforeAll(async () => {
  const module = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  app = module.createNestApplication();
  await app.init();

  prisma = module.get(PrismaService);
  jwt = module.get(JwtService);

  const user = await prisma.user.upsert({
    where: { email: "e2e-leads@test.com" },
    update: {},
    create: {
      email: "e2e-leads@test.com",
      name: "E2E Leads User",
      password: "hashed",
      role: "sdr",
    },
  });
  ownerId = user.id;

  token = jwt.sign({ sub: user.id, name: user.name, email: user.email, role: user.role });

  // Clean leftovers from prior crashed runs: owner is reused (stable upsert),
  // and the ALL_FIELDS CNPJ is globally unique so a stale row blocks re-creation.
  await prisma.lead.deleteMany({ where: { ownerId } });
  await prisma.lead.deleteMany({ where: { companyRegistrationID: ALL_FIELDS_PAYLOAD.companyRegistrationID } });
});

afterEach(async () => {
  await prisma.lead.deleteMany({ where: { ownerId } });
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: "e2e-leads@test.com" } });
  await app.close();
});

describe("Leads API (e2e)", () => {

  // ─── GET /leads ────────────────────────────────────────────────────────────

  describe("GET /leads", () => {
    it("retorna 401 sem token", async () => {
      await request(app.getHttpServer()).get("/leads").expect(401);
    });

    it("retorna lista vazia quando não há leads", async () => {
      const res = await request(app.getHttpServer())
        .get("/leads")
        .set("Authorization", `Bearer ${token}`)
        .expect(200);

      expect(res.body.leads).toBeInstanceOf(Array);
      expect(res.body.leads).toHaveLength(0);
      expect(res.body.total).toBe(0);
    });

    it("retorna leads com campos de relação presentes", async () => {
      await request(app.getHttpServer())
        .post("/leads")
        .set("Authorization", `Bearer ${token}`)
        .send({ businessName: "Empresa Relações E2E" })
        .expect(201);

      const res = await request(app.getHttpServer())
        .get("/leads")
        .set("Authorization", `Bearer ${token}`)
        .expect(200);

      expect(res.body.leads.length).toBeGreaterThan(0);
      const item = res.body.leads[0];
      expect(item).toHaveProperty("owner");
      expect(item).toHaveProperty("labels");
      expect(item).toHaveProperty("referredByPartner");
      expect(item.labels).toBeInstanceOf(Array);
    });

    it("retorna latitude/longitude na listagem (usado pelo mapa do app mobile)", async () => {
      await request(app.getHttpServer())
        .post("/leads")
        .set("Authorization", `Bearer ${token}`)
        .send({ businessName: "Lead Com Coordenadas", latitude: -22.5089, longitude: -43.1789 })
        .expect(201);

      const res = await request(app.getHttpServer())
        .get("/leads")
        .set("Authorization", `Bearer ${token}`)
        .expect(200);

      const item = res.body.leads.find((l: { businessName: string }) => l.businessName === "Lead Com Coordenadas");
      expect(item).toBeDefined();
      expect(item.latitude).toBe(-22.5089);
      expect(item.longitude).toBe(-43.1789);
    });

    it("filtra por status", async () => {
      await request(app.getHttpServer())
        .post("/leads")
        .set("Authorization", `Bearer ${token}`)
        .send({ businessName: "Lead Contactado", status: "contacted" })
        .expect(201);

      await request(app.getHttpServer())
        .post("/leads")
        .set("Authorization", `Bearer ${token}`)
        .send({ businessName: "Lead Novo" })
        .expect(201);

      const res = await request(app.getHttpServer())
        .get("/leads?status=contacted")
        .set("Authorization", `Bearer ${token}`)
        .expect(200);

      expect(res.body.leads.length).toBeGreaterThan(0);
      expect(res.body.leads.every((l: { status: string }) => l.status === "contacted")).toBe(true);
    });

    it("filtra por dateFrom/dateTo (createdAt) com data pura YYYY-MM-DD", async () => {
      await request(app.getHttpServer())
        .post("/leads")
        .set("Authorization", `Bearer ${token}`)
        .send({ businessName: "Lead Capturado Hoje" })
        .expect(201);

      const today = new Date().toISOString().slice(0, 10);
      const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
      const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);

      const withinRange = await request(app.getHttpServer())
        .get(`/leads?dateFrom=${today}&dateTo=${today}`)
        .set("Authorization", `Bearer ${token}`)
        .expect(200);
      expect(withinRange.body.leads.some((l: { businessName: string }) => l.businessName === "Lead Capturado Hoje")).toBe(true);

      const beforeRange = await request(app.getHttpServer())
        .get(`/leads?dateFrom=${yesterday}&dateTo=${yesterday}`)
        .set("Authorization", `Bearer ${token}`)
        .expect(200);
      expect(beforeRange.body.leads.some((l: { businessName: string }) => l.businessName === "Lead Capturado Hoje")).toBe(false);

      const afterOnly = await request(app.getHttpServer())
        .get(`/leads?dateFrom=${tomorrow}`)
        .set("Authorization", `Bearer ${token}`)
        .expect(200);
      expect(afterOnly.body.leads.some((l: { businessName: string }) => l.businessName === "Lead Capturado Hoje")).toBe(false);
    });

    it("filtra por dateFrom/dateTo com datetime ISO completo (formato que o app mobile envia)", async () => {
      await request(app.getHttpServer())
        .post("/leads")
        .set("Authorization", `Bearer ${token}`)
        .send({ businessName: "Lead ISO Datetime" })
        .expect(201);

      const start = new Date();
      start.setHours(0, 0, 0, 0);
      const end = new Date(start);
      end.setDate(end.getDate() + 1);

      const res = await request(app.getHttpServer())
        .get(`/leads?dateFrom=${encodeURIComponent(start.toISOString())}&dateTo=${encodeURIComponent(end.toISOString())}`)
        .set("Authorization", `Bearer ${token}`)
        .expect(200);

      expect(res.body.leads.some((l: { businessName: string }) => l.businessName === "Lead ISO Datetime")).toBe(true);
    });

    it("filtra por quality", async () => {
      await request(app.getHttpServer())
        .post("/leads")
        .set("Authorization", `Bearer ${token}`)
        .send({ businessName: "Lead Quente", quality: "hot" })
        .expect(201);

      await request(app.getHttpServer())
        .post("/leads")
        .set("Authorization", `Bearer ${token}`)
        .send({ businessName: "Lead Frio", quality: "cold" })
        .expect(201);

      const res = await request(app.getHttpServer())
        .get("/leads?quality=hot")
        .set("Authorization", `Bearer ${token}`)
        .expect(200);

      expect(res.body.leads.length).toBeGreaterThan(0);
      expect(res.body.leads.every((l: { quality: string }) => l.quality === "hot")).toBe(true);
    });

    it("filtra por search (businessName)", async () => {
      await request(app.getHttpServer())
        .post("/leads")
        .set("Authorization", `Bearer ${token}`)
        .send({ businessName: "Busca Especifica Ltda" })
        .expect(201);

      await request(app.getHttpServer())
        .post("/leads")
        .set("Authorization", `Bearer ${token}`)
        .send({ businessName: "Outra Empresa SA" })
        .expect(201);

      const res = await request(app.getHttpServer())
        .get("/leads?search=Busca+Especifica")
        .set("Authorization", `Bearer ${token}`)
        .expect(200);

      expect(res.body.leads.length).toBeGreaterThan(0);
      expect(res.body.leads[0].businessName).toContain("Busca Especifica");
    });

    it("filtra isArchived=false retorna apenas ativos", async () => {
      // Create an active lead
      await request(app.getHttpServer())
        .post("/leads")
        .set("Authorization", `Bearer ${token}`)
        .send({ businessName: "Lead Ativo Filtro" })
        .expect(201);

      // Create and archive another lead
      const archived = await request(app.getHttpServer())
        .post("/leads")
        .set("Authorization", `Bearer ${token}`)
        .send({ businessName: "Lead Para Arquivar Filtro" })
        .expect(201);

      await request(app.getHttpServer())
        .patch(`/leads/${archived.body.id}/archive`)
        .set("Authorization", `Bearer ${token}`)
        .send({ reason: "Teste de filtro" })
        .expect(200);

      const res = await request(app.getHttpServer())
        .get("/leads?isArchived=false")
        .set("Authorization", `Bearer ${token}`)
        .expect(200);

      expect(res.body.leads.every((l: { isArchived: boolean }) => l.isArchived === false)).toBe(true);
      const ids = res.body.leads.map((l: { id: string }) => l.id);
      expect(ids).not.toContain(archived.body.id);
    });
  });

  // ─── POST /leads ───────────────────────────────────────────────────────────

  describe("Filtro por segmento", () => {
    async function seed() {
      await prisma.lead.createMany({
        data: [
          { businessName: "Academia A", segment: "Academia", ownerId },
          { businessName: "Academia B", segment: "academia ", ownerId },
          { businessName: "Escola de Lutas C", segment: "Escola de Lutas", ownerId },
          { businessName: "Sem Segmento D", ownerId },
          { businessName: "Segmento Em Branco E", segment: "  ", ownerId },
        ],
      });
    }

    it("GET /leads/segments lista os segmentos sem repetir variações", async () => {
      await seed();
      const res = await request(app.getHttpServer())
        .get("/leads/segments").set("Authorization", `Bearer ${token}`).expect(200);
      expect(res.body).toEqual(["Academia", "Escola de Lutas"]);
    });

    it("GET /leads?segment= filtra sem diferenciar maiúsculas", async () => {
      await seed();
      const res = await request(app.getHttpServer())
        .get("/leads?segment=ACADEMIA").set("Authorization", `Bearer ${token}`).expect(200);
      // "academia " (with a trailing space) is the same option in the dropdown, so it must match too.
      expect(res.body.leads.map((l: { businessName: string }) => l.businessName).sort()).toEqual(["Academia A", "Academia B"]);
    });

    it("GET /leads?segment=__none__ traz só os leads sem segmento", async () => {
      await seed();
      const res = await request(app.getHttpServer())
        .get("/leads?segment=__none__").set("Authorization", `Bearer ${token}`).expect(200);
      expect(res.body.leads.map((l: { businessName: string }) => l.businessName).sort()).toEqual(["Segmento Em Branco E", "Sem Segmento D"]);
    });
  });

  describe("POST /leads", () => {
    it("cria lead com apenas businessName obrigatório", async () => {
      const res = await request(app.getHttpServer())
        .post("/leads")
        .set("Authorization", `Bearer ${token}`)
        .send({ businessName: "Lead Mínimo E2E" })
        .expect(201);

      expect(res.body.id).toBeDefined();
      expect(res.body.businessName).toBe("Lead Mínimo E2E");
      expect(res.body.ownerId).toBe(ownerId);
    });

    it("rejeita CNPJ inválido com 400 (não 500)", async () => {
      await request(app.getHttpServer())
        .post("/leads")
        .set("Authorization", `Bearer ${token}`)
        .send({ businessName: "Lead CNPJ Ruim E2E", companyRegistrationID: "11.222.333/0001-82" })
        .expect(400);
    });

    it("aceita CNPJ alfanumérico válido e guarda normalizado", async () => {
      const res = await request(app.getHttpServer())
        .post("/leads")
        .set("Authorization", `Bearer ${token}`)
        .send({ businessName: "Lead Alfanumérico E2E", companyRegistrationID: "12.abc.345/01de-35" })
        .expect(201);
      expect(res.body.companyRegistrationID).toBe("12ABC34501DE35");
      await prisma.lead.deleteMany({ where: { id: res.body.id } });
    });

    it("cria lead com TODOS os campos incluindo foundationDate no formato YYYY-MM-DD", async () => {
      const res = await request(app.getHttpServer())
        .post("/leads")
        .set("Authorization", `Bearer ${token}`)
        .send(ALL_FIELDS_PAYLOAD)
        .expect(201);

      expect(res.body.id).toBeDefined();
      expect(res.body.businessName).toBe(ALL_FIELDS_PAYLOAD.businessName);
      expect(res.body.registeredName).toBe(ALL_FIELDS_PAYLOAD.registeredName);
      expect(res.body.city).toBe(ALL_FIELDS_PAYLOAD.city);
      expect(res.body.state).toBe(ALL_FIELDS_PAYLOAD.state);
      expect(res.body.country).toBe(ALL_FIELDS_PAYLOAD.country);
      // Phone fields are normalized to E.164 (spaces/dashes stripped) in the use case.
      expect(res.body.phone).toBe("+551134567890");
      expect(res.body.whatsapp).toBe("+5511987654321");
      expect(res.body.website).toBe(ALL_FIELDS_PAYLOAD.website);
      expect(res.body.email).toBe(ALL_FIELDS_PAYLOAD.email);
      expect(res.body.quality).toBe("warm");
      expect(res.body.status).toBe("contacted");
      expect(res.body.starRating).toBe(4);
      expect(res.body.ownerId).toBe(ownerId);

      // foundationDate: sent as "2010-03-15", must be persisted as valid DateTime
      expect(res.body.foundationDate).toBeDefined();
      expect(new Date(res.body.foundationDate).getFullYear()).toBe(2010);

      // languages: must be persisted as JSON array
      const langs = typeof res.body.languages === "string"
        ? JSON.parse(res.body.languages)
        : res.body.languages;
      expect(langs).toBeInstanceOf(Array);
      expect(langs.some((l: { code: string }) => l.code === "pt-BR")).toBe(true);
      expect(langs.some((l: { code: string }) => l.code === "en")).toBe(true);
    });

    it("retorna 401 sem token", async () => {
      await request(app.getHttpServer())
        .post("/leads")
        .send({ businessName: "Sem Token" })
        .expect(401);
    });
  });

  // ─── GET /leads/:id ────────────────────────────────────────────────────────

  describe("GET /leads/:id", () => {
    it("retorna lead por id com relações completas", async () => {
      const created = await request(app.getHttpServer())
        .post("/leads")
        .set("Authorization", `Bearer ${token}`)
        .send({ businessName: "Lead Detalhado E2E" })
        .expect(201);

      const res = await request(app.getHttpServer())
        .get(`/leads/${created.body.id}`)
        .set("Authorization", `Bearer ${token}`)
        .expect(200);

      expect(res.body.businessName).toBe("Lead Detalhado E2E");
      expect(res.body).toHaveProperty("owner");
      expect(res.body).toHaveProperty("labels");
      expect(res.body).toHaveProperty("leadContacts");
      expect(res.body).toHaveProperty("activities");
      expect(res.body).toHaveProperty("secondaryCNAEs");
      expect(res.body).toHaveProperty("techProfile");
      expect(res.body.leadContacts).toBeInstanceOf(Array);
      expect(res.body.activities).toBeInstanceOf(Array);
      expect(res.body.secondaryCNAEs).toBeInstanceOf(Array);
      expect(res.body.lastContactAt).toBeNull(); // no contact activities yet
    });

    it('deriva lastContactAt da atividade de contato mais recente', async () => {
      const created = await request(app.getHttpServer())
        .post("/leads")
        .set("Authorization", `Bearer ${token}`)
        .send({ businessName: "Lead Último Contato E2E" })
        .expect(201);

      await prisma.activity.create({
        data: { type: "call", subject: "Ligação", ownerId, leadId: created.body.id, completedAt: new Date() },
      });

      const res = await request(app.getHttpServer())
        .get(`/leads/${created.body.id}`)
        .set("Authorization", `Bearer ${token}`)
        .expect(200);

      expect(res.body.lastContactAt).toBeTruthy();
    });

    it("inclui isActive nos leadContacts da resposta", async () => {
      const lead = await request(app.getHttpServer())
        .post("/leads")
        .set("Authorization", `Bearer ${token}`)
        .send({ businessName: "Lead com Contato" })
        .expect(201);

      await request(app.getHttpServer())
        .post(`/leads/${lead.body.id}/contacts`)
        .set("Authorization", `Bearer ${token}`)
        .send({ name: "Contato Ativo", isPrimary: true })
        .expect(201);

      const res = await request(app.getHttpServer())
        .get(`/leads/${lead.body.id}`)
        .set("Authorization", `Bearer ${token}`)
        .expect(200);

      expect(res.body.leadContacts).toHaveLength(1);
      expect(res.body.leadContacts[0].isActive).toBe(true);
    });

    it("retorna 404 para id inexistente", async () => {
      await request(app.getHttpServer())
        .get("/leads/id-que-nao-existe")
        .set("Authorization", `Bearer ${token}`)
        .expect(404);
    });
  });

  // ─── PATCH /leads/:id ─────────────────────────────────────────────────────

  describe("PATCH /leads/:id", () => {
    it("PATCH com null LIMPA a data no lead também", async () => {
      const created = await request(app.getHttpServer())
        .post("/leads")
        .set("Authorization", `Bearer ${token}`)
        .send({ businessName: "Lead Limpar Data E2E", foundationDate: "2019-06-10T00:00:00.000Z" })
        .expect(201);

      await request(app.getHttpServer())
        .patch(`/leads/${created.body.id}`)
        .set("Authorization", `Bearer ${token}`)
        .send({ foundationDate: null })
        .expect(200);

      const res = await request(app.getHttpServer())
        .get(`/leads/${created.body.id}`)
        .set("Authorization", `Bearer ${token}`)
        .expect(200);

      expect(res.body.foundationDate).toBeNull();
    });

    it("PATCH parcial NÃO apaga as datas que não foram enviadas", async () => {
      // Mesmo bug encontrado na Organization (#1211): o controller cria as chaves
      // foundationDate/inOperationsAt explicitamente como undefined quando ausentes, e
      // `lead.update` faz Object.assign, que copia undefined por cima do valor gravado.
      const created = await request(app.getHttpServer())
        .post("/leads")
        .set("Authorization", `Bearer ${token}`)
        .send({
          businessName: "Lead Datas Preservadas E2E",
          foundationDate: "2019-06-10T00:00:00.000Z",
        })
        .expect(201);

      await request(app.getHttpServer())
        .patch(`/leads/${created.body.id}`)
        .set("Authorization", `Bearer ${token}`)
        .send({ city: "Petrópolis" })
        .expect(200);

      const res = await request(app.getHttpServer())
        .get(`/leads/${created.body.id}`)
        .set("Authorization", `Bearer ${token}`)
        .expect(200);

      expect(res.body.city).toBe("Petrópolis");
      expect(res.body.foundationDate).not.toBeNull();
      expect(new Date(res.body.foundationDate).toISOString()).toBe("2019-06-10T00:00:00.000Z");
    });

    it("atualiza businessName do lead", async () => {
      const created = await request(app.getHttpServer())
        .post("/leads")
        .set("Authorization", `Bearer ${token}`)
        .send({ businessName: "Original Nome" })
        .expect(201);

      const res = await request(app.getHttpServer())
        .patch(`/leads/${created.body.id}`)
        .set("Authorization", `Bearer ${token}`)
        .send({ businessName: "Nome Atualizado" })
        .expect(200);

      expect(res.body.businessName).toBe("Nome Atualizado");
    });

    it("atualiza todos os campos incluindo foundationDate no formato YYYY-MM-DD", async () => {
      const created = await request(app.getHttpServer())
        .post("/leads")
        .set("Authorization", `Bearer ${token}`)
        .send({ businessName: "Antes da Atualização" })
        .expect(201);

      const res = await request(app.getHttpServer())
        .patch(`/leads/${created.body.id}`)
        .set("Authorization", `Bearer ${token}`)
        .send({
          businessName: "Depois da Atualização",
          city: "Belo Horizonte",
          state: "MG",
          quality: "hot",
          status: "negotiating",
          starRating: 5,
          foundationDate: "1999-07-04",
          description: "Descrição atualizada",
        })
        .expect(200);

      expect(res.body.businessName).toBe("Depois da Atualização");
      expect(res.body.city).toBe("Belo Horizonte");
      expect(res.body.state).toBe("MG");
      expect(res.body.quality).toBe("hot");
      expect(res.body.status).toBe("negotiating");
      expect(res.body.starRating).toBe(5);
      expect(res.body.foundationDate).toBeDefined();
      expect(new Date(res.body.foundationDate).getFullYear()).toBe(1999);
    });

    it("retorna 404 ao atualizar id inexistente", async () => {
      await request(app.getHttpServer())
        .patch("/leads/id-que-nao-existe")
        .set("Authorization", `Bearer ${token}`)
        .send({ businessName: "Fantasma" })
        .expect(404);
    });
  });

  // ─── PATCH /leads/:id/archive ─────────────────────────────────────────────

  describe("PATCH /leads/:id/archive", () => {
    it("arquiva lead com motivo", async () => {
      const created = await request(app.getHttpServer())
        .post("/leads")
        .set("Authorization", `Bearer ${token}`)
        .send({ businessName: "Lead Para Arquivar" })
        .expect(201);

      const res = await request(app.getHttpServer())
        .patch(`/leads/${created.body.id}/archive`)
        .set("Authorization", `Bearer ${token}`)
        .send({ reason: "Sem interesse" })
        .expect(200);

      expect(res.body.isArchived).toBe(true);
      expect(res.body.archivedReason).toBe("Sem interesse");
    });

    it("arquiva lead sem motivo", async () => {
      const created = await request(app.getHttpServer())
        .post("/leads")
        .set("Authorization", `Bearer ${token}`)
        .send({ businessName: "Lead Para Arquivar Sem Motivo" })
        .expect(201);

      const res = await request(app.getHttpServer())
        .patch(`/leads/${created.body.id}/archive`)
        .set("Authorization", `Bearer ${token}`)
        .send({})
        .expect(200);

      expect(res.body.isArchived).toBe(true);
    });

    it("retorna 404 para lead inexistente", async () => {
      await request(app.getHttpServer())
        .patch("/leads/id-que-nao-existe/archive")
        .set("Authorization", `Bearer ${token}`)
        .send({})
        .expect(404);
    });
  });

  // ─── PATCH /leads/:id/unarchive ───────────────────────────────────────────

  describe("PATCH /leads/:id/unarchive", () => {
    it("desarquiva lead", async () => {
      const created = await request(app.getHttpServer())
        .post("/leads")
        .set("Authorization", `Bearer ${token}`)
        .send({ businessName: "Lead Para Desarquivar" })
        .expect(201);

      // Archive first
      await request(app.getHttpServer())
        .patch(`/leads/${created.body.id}/archive`)
        .set("Authorization", `Bearer ${token}`)
        .send({ reason: "Teste" })
        .expect(200);

      // Unarchive
      const res = await request(app.getHttpServer())
        .patch(`/leads/${created.body.id}/unarchive`)
        .set("Authorization", `Bearer ${token}`)
        .expect(200);

      expect(res.body.isArchived).toBe(false);
    });
  });

  // ─── DELETE /leads/:id ────────────────────────────────────────────────────

  describe("DELETE /leads/:id", () => {
    it("deleta lead e retorna 404 na busca subsequente", async () => {
      const created = await request(app.getHttpServer())
        .post("/leads")
        .set("Authorization", `Bearer ${token}`)
        .send({ businessName: "Lead Para Deletar" })
        .expect(201);

      await request(app.getHttpServer())
        .delete(`/leads/${created.body.id}`)
        .set("Authorization", `Bearer ${token}`)
        .expect(204);

      await request(app.getHttpServer())
        .get(`/leads/${created.body.id}`)
        .set("Authorization", `Bearer ${token}`)
        .expect(404);
    });

    it("retorna 404 ao deletar id inexistente", async () => {
      await request(app.getHttpServer())
        .delete("/leads/id-que-nao-existe")
        .set("Authorization", `Bearer ${token}`)
        .expect(404);
    });

    it("não aparece na listagem após deleção", async () => {
      const created = await request(app.getHttpServer())
        .post("/leads")
        .set("Authorization", `Bearer ${token}`)
        .send({ businessName: "Lead Sumindo da Lista" })
        .expect(201);

      await request(app.getHttpServer())
        .delete(`/leads/${created.body.id}`)
        .set("Authorization", `Bearer ${token}`)
        .expect(204);

      const list = await request(app.getHttpServer())
        .get("/leads")
        .set("Authorization", `Bearer ${token}`)
        .expect(200);

      const found = list.body.leads.find((l: { id: string }) => l.id === created.body.id);
      expect(found).toBeUndefined();
    });
  });
});

// ─── Lead Contacts E2E ────────────────────────────────────────────────────────

describe("Lead Contacts E2E", () => {
  let leadId: string;

  beforeEach(async () => {
    const res = await request(app.getHttpServer())
      .post("/leads")
      .set("Authorization", `Bearer ${token}`)
      .send({ businessName: "Lead para Contatos E2E" })
      .expect(201);
    leadId = res.body.id;
  });

  it("POST /leads/:id/contacts — cria contato", async () => {
    const res = await request(app.getHttpServer())
      .post(`/leads/${leadId}/contacts`)
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "João Contato", role: "CTO", email: "joao@empresa.com", isPrimary: true })
      .expect(201);

    expect(res.body.name).toBe("João Contato");
    expect(res.body.role).toBe("CTO");
    expect(res.body.isPrimary).toBe(true);
    expect(res.body.isActive).toBe(true);
  });

  it("GET /leads/:id/contacts — lista contatos", async () => {
    await request(app.getHttpServer())
      .post(`/leads/${leadId}/contacts`)
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Contato Listagem" })
      .expect(201);

    const res = await request(app.getHttpServer())
      .get(`/leads/${leadId}/contacts`)
      .set("Authorization", `Bearer ${token}`)
      .expect(200);

    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThanOrEqual(1);
  });

  it("PATCH /leads/:id/contacts/:contactId — atualiza contato", async () => {
    const created = await request(app.getHttpServer())
      .post(`/leads/${leadId}/contacts`)
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Para Atualizar" })
      .expect(201);

    const res = await request(app.getHttpServer())
      .patch(`/leads/${leadId}/contacts/${created.body.id}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Atualizado", role: "CEO" })
      .expect(200);

    expect(res.body.name).toBe("Atualizado");
    expect(res.body.role).toBe("CEO");
  });

  it("PATCH /leads/:id/contacts/:contactId/toggle — toggle isActive", async () => {
    const created = await request(app.getHttpServer())
      .post(`/leads/${leadId}/contacts`)
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Toggle Test" })
      .expect(201);

    expect(created.body.isActive).toBe(true);

    const res = await request(app.getHttpServer())
      .patch(`/leads/${leadId}/contacts/${created.body.id}/toggle`)
      .set("Authorization", `Bearer ${token}`)
      .expect(200);

    expect(res.body.isActive).toBe(false);
  });

  it("DELETE /leads/:id/contacts/:contactId — deleta contato", async () => {
    const created = await request(app.getHttpServer())
      .post(`/leads/${leadId}/contacts`)
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Para Deletar" })
      .expect(201);

    await request(app.getHttpServer())
      .delete(`/leads/${leadId}/contacts/${created.body.id}`)
      .set("Authorization", `Bearer ${token}`)
      .expect(204);

    const list = await request(app.getHttpServer())
      .get(`/leads/${leadId}/contacts`)
      .set("Authorization", `Bearer ${token}`)
      .expect(200);

    expect(list.body.find((c: { id: string }) => c.id === created.body.id)).toBeUndefined();
  });
});

// ─── Qualify & Bulk Archive E2E ───────────────────────────────────────────────

describe("Qualify & Bulk Archive E2E", () => {
  afterEach(async () => {
    await prisma.lead.deleteMany({ where: { ownerId } });
  });

  it("PATCH /leads/:id/qualify — qualifica lead", async () => {
    const created = await request(app.getHttpServer())
      .post("/leads")
      .set("Authorization", `Bearer ${token}`)
      .send({ businessName: "Lead para Qualificar" })
      .expect(201);

    await request(app.getHttpServer())
      .patch(`/leads/${created.body.id}/qualify`)
      .set("Authorization", `Bearer ${token}`)
      .expect(200);

    const found = await prisma.lead.findUnique({ where: { id: created.body.id } });
    expect(found?.status).toBe("qualified");
  });

  it("PATCH /leads/bulk-archive — arquiva múltiplos leads", async () => {
    const l1 = await request(app.getHttpServer())
      .post("/leads").set("Authorization", `Bearer ${token}`)
      .send({ businessName: "Bulk Lead 1" }).expect(201);
    const l2 = await request(app.getHttpServer())
      .post("/leads").set("Authorization", `Bearer ${token}`)
      .send({ businessName: "Bulk Lead 2" }).expect(201);

    const res = await request(app.getHttpServer())
      .patch("/leads/bulk-archive")
      .set("Authorization", `Bearer ${token}`)
      .send({ ids: [l1.body.id, l2.body.id], reason: "Sem interesse" })
      .expect(200);

    expect(res.body.archived).toBe(2);
    expect(res.body.skipped).toBe(0);

    const db1 = await prisma.lead.findUnique({ where: { id: l1.body.id } });
    expect(db1?.isArchived).toBe(true);
    expect(db1?.archivedReason).toBe("Sem interesse");
  });

  it("PATCH /leads/bulk-archive — pula ids não encontrados", async () => {
    const res = await request(app.getHttpServer())
      .patch("/leads/bulk-archive")
      .set("Authorization", `Bearer ${token}`)
      .send({ ids: ["id-que-nao-existe"] })
      .expect(200);

    expect(res.body.archived).toBe(0);
    expect(res.body.skipped).toBe(1);
  });
});

describe("GET /leads?sortBy=starRating", () => {
  let sortApp: INestApplication;
  let sortPrisma: PrismaService;
  let sortOwnerId: string;
  let sortToken: string;

  beforeAll(async () => {
    sortApp = await Test.createTestingModule({ imports: [AppModule] })
      .compile()
      .then((m) => m.createNestApplication().init());
    sortPrisma = sortApp.get(PrismaService);
    const sortJwt = sortApp.get(JwtService);
    const user = await sortPrisma.user.create({ data: { name: "Sort User", email: `sort-star-${Date.now()}@test.com`, password: "x", role: "sdr" } });
    sortOwnerId = user.id;
    sortToken = sortJwt.sign({ sub: user.id, email: user.email, role: user.role });
    await sortPrisma.lead.createMany({
      data: [
        { businessName: "Sem Rating", ownerId: sortOwnerId, status: "new", starRating: null },
        { businessName: "Rating 3",   ownerId: sortOwnerId, status: "new", starRating: 3 },
        { businessName: "Rating 1",   ownerId: sortOwnerId, status: "new", starRating: 1 },
      ],
    });
  });

  afterAll(async () => {
    await sortPrisma.lead.deleteMany({ where: { ownerId: sortOwnerId } });
    await sortPrisma.user.delete({ where: { id: sortOwnerId } });
    await sortApp.close();
  });

  it("asc: leads com starRating aparecem antes dos sem (nulls last)", async () => {
    const res = await request(sortApp.getHttpServer())
      .get("/leads?sortBy=starRating&sortDir=asc")
      .set("Authorization", `Bearer ${sortToken}`)
      .expect(200);

    const names: string[] = res.body.leads.map((l: { businessName: string }) => l.businessName);
    expect(names.indexOf("Rating 1")).toBeLessThan(names.indexOf("Rating 3"));
    expect(names.indexOf("Rating 3")).toBeLessThan(names.indexOf("Sem Rating"));
  });

  it("desc: starRating mais alto primeiro, nulls last", async () => {
    const res = await request(sortApp.getHttpServer())
      .get("/leads?sortBy=starRating&sortDir=desc")
      .set("Authorization", `Bearer ${sortToken}`)
      .expect(200);

    const names: string[] = res.body.leads.map((l: { businessName: string }) => l.businessName);
    expect(names.indexOf("Rating 3")).toBeLessThan(names.indexOf("Rating 1"));
    expect(names.indexOf("Rating 1")).toBeLessThan(names.indexOf("Sem Rating"));
  });
});

describe("GET /leads/:id — email tracking nos activities", () => {
  let trackApp: INestApplication;
  let trackPrisma: PrismaService;
  let trackToken: string;
  let trackOwnerId: string;
  let leadId: string;

  beforeAll(async () => {
    trackApp = await Test.createTestingModule({ imports: [AppModule] })
      .compile()
      .then((m) => m.createNestApplication().init());
    trackPrisma = trackApp.get(PrismaService);
    const trackJwt = trackApp.get(JwtService);

    const user = await trackPrisma.user.create({
      data: { name: "Track User", email: `track-${Date.now()}@test.com`, password: "x", role: "sdr" },
    });
    trackOwnerId = user.id;
    trackToken = trackJwt.sign({ sub: user.id, email: user.email, role: user.role });

    const lead = await trackPrisma.lead.create({
      data: { businessName: "Lead Track Email", ownerId: trackOwnerId, status: "new" },
    });
    leadId = lead.id;

    // Cria cadeia de campanha para ter EmailCampaignSend com clickData
    const campaign = await trackPrisma.emailCampaign.create({
      data: { name: "Campanha Teste", fromEmail: "test@wb.com", status: "ACTIVE", ownerId: trackOwnerId },
    });
    const step = await trackPrisma.emailCampaignStep.create({
      data: { campaignId: campaign.id, order: 1, subject: "Assunto Teste", bodyHtml: "<p>Teste</p>", delayDays: 0 },
    });
    const recipient = await trackPrisma.emailCampaignRecipient.create({
      data: {
        campaignId: campaign.id,
        recipientType: "LEAD",
        recipientId: leadId,
        email: "lead@track.com",
        name: "Lead Track",
        status: "ACTIVE",
      },
    });
    const campaignSend = await trackPrisma.emailCampaignSend.create({
      data: {
        recipientId: recipient.id,
        stepId: step.id,
        openedAt: new Date("2026-05-27T10:00:00Z"),
        openCount: 2,
        clickedAt: new Date("2026-05-27T10:05:00Z"),
        clickedUrl: "https://exemplo.com/produto",
        clickData: JSON.stringify({ "https://exemplo.com/produto": 3, "https://exemplo.com/preco": 1 }),
      },
    });

    // Activity de campanha vinculada ao lead
    await trackPrisma.activity.create({
      data: {
        type: "campaign_email",
        subject: "IA que amplifica vence",
        leadId: lead.id,
        ownerId: trackOwnerId,
        completed: true,
        completedAt: new Date("2026-05-27T23:50:00Z"),
        emailCampaignSendId: campaignSend.id,
        emailOpenCount: 2,
        emailOpenedAt: new Date("2026-05-27T10:00:00Z"),
        emailLinkClickCount: 4,
        emailLinkClickedAt: new Date("2026-05-27T10:05:00Z"),
      },
    });
  });

  afterAll(async () => {
    await trackPrisma.activity.deleteMany({ where: { leadId } });
    await trackPrisma.emailCampaignSend.deleteMany({ where: { recipient: { campaignId: { not: undefined } } } });
    await trackPrisma.emailCampaignRecipient.deleteMany({ where: { recipientId: leadId } });
    await trackPrisma.emailCampaignStep.deleteMany({ where: { campaign: { ownerId: trackOwnerId } } });
    await trackPrisma.emailCampaign.deleteMany({ where: { ownerId: trackOwnerId } });
    await trackPrisma.lead.deleteMany({ where: { ownerId: trackOwnerId } });
    await trackPrisma.user.delete({ where: { id: trackOwnerId } });
    await trackApp.close();
  });

  it("retorna emailOpenCount e emailLinkClickCount nas activities do lead", async () => {
    const res = await request(trackApp.getHttpServer())
      .get(`/leads/${leadId}`)
      .set("Authorization", `Bearer ${trackToken}`)
      .expect(200);

    const act = res.body.activities?.[0];
    expect(act).toBeDefined();
    expect(act.emailOpenCount).toBe(2);
    expect(act.emailLinkClickCount).toBe(4);
    expect(act.emailOpenedAt).toBeTruthy();
    expect(act.emailLinkClickedAt).toBeTruthy();
  });

  it("retorna clickUrls com url e quantidade de cliques por link", async () => {
    const res = await request(trackApp.getHttpServer())
      .get(`/leads/${leadId}`)
      .set("Authorization", `Bearer ${trackToken}`)
      .expect(200);

    const act = res.body.activities?.[0];
    expect(act).toBeDefined();
    expect(Array.isArray(act.clickUrls)).toBe(true);
    expect(act.clickUrls.length).toBe(2);

    const produto = act.clickUrls.find((u: { url: string; count: number }) => u.url === "https://exemplo.com/produto");
    const preco   = act.clickUrls.find((u: { url: string; count: number }) => u.url === "https://exemplo.com/preco");
    expect(produto?.count).toBe(3);
    expect(preco?.count).toBe(1);
  });
});
