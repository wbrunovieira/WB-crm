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

const BASE_PAYLOAD = {
  type: "call",
  subject: "Ligação de prospecção",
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
    where: { email: "e2e-activities@test.com" },
    update: {},
    create: {
      email: "e2e-activities@test.com",
      name: "E2E Activities User",
      password: "hashed",
      role: "sdr",
    },
  });
  ownerId = user.id;
  // Self-clean at START, not just afterEach — the dev DB is shared across runs, so a previous
  // run that crashed mid-test can leave rows behind and pollute the very first assertion here.
  await prisma.activity.deleteMany({ where: { ownerId } });
  await prisma.lead.deleteMany({ where: { ownerId } });
  await prisma.organization.deleteMany({ where: { ownerId } });
  token = jwt.sign({ sub: user.id, name: user.name, email: user.email, role: user.role });
});

afterEach(async () => {
  await prisma.activity.deleteMany({ where: { ownerId } });
  // Only a couple of tests create a Lead/Organization; clean up both so afterAll's user delete
  // doesn't trip a FK constraint and leftover records don't leak into other test runs.
  await prisma.lead.deleteMany({ where: { ownerId } });
  await prisma.organization.deleteMany({ where: { ownerId } });
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: "e2e-activities@test.com" } });
  await app.close();
});

describe("Activities API (e2e)", () => {

  // ─── GET /activities ───────────────────────────────────────────────────────

  describe("GET /activities", () => {
    it("retorna 200 com lista vazia", async () => {
      const res = await request(app.getHttpServer())
        .get("/activities")
        .set("Authorization", `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body).toHaveLength(0);
    });

    it("retorna atividades criadas", async () => {
      await request(app.getHttpServer())
        .post("/activities")
        .set("Authorization", `Bearer ${token}`)
        .send(BASE_PAYLOAD);

      const res = await request(app.getHttpServer())
        .get("/activities")
        .set("Authorization", `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(1);
      expect(res.body[0].subject).toBe(BASE_PAYLOAD.subject);
    });

    it("filtra por dateFrom/dateTo com datetime ISO completo (formato que o app mobile envia)", async () => {
      const today = new Date();
      today.setHours(12, 0, 0, 0);

      await request(app.getHttpServer())
        .post("/activities")
        .set("Authorization", `Bearer ${token}`)
        .send({ type: "physical_visit", subject: "Visita porta a porta", dueDate: today.toISOString() });

      // Mirrors mobile's listTodayVisits()/listVisitCountsByDay(): local-midnight-to-next-midnight
      // range sent as full ISO datetimes, not bare YYYY-MM-DD dates.
      const start = new Date(today);
      start.setHours(0, 0, 0, 0);
      const end = new Date(start);
      end.setDate(end.getDate() + 1);

      const res = await request(app.getHttpServer())
        .get(`/activities?type=physical_visit&dateFrom=${encodeURIComponent(start.toISOString())}&dateTo=${encodeURIComponent(end.toISOString())}`)
        .set("Authorization", `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(1);
      expect(res.body[0].subject).toBe("Visita porta a porta");
    });

    it("filtra por dateFrom/dateTo com data pura YYYY-MM-DD (formato que o web usa)", async () => {
      const dueDate = new Date();
      dueDate.setUTCHours(12, 0, 0, 0);
      const bareDate = dueDate.toISOString().slice(0, 10);

      await request(app.getHttpServer())
        .post("/activities")
        .set("Authorization", `Bearer ${token}`)
        .send({ type: "physical_visit", subject: "Visita com data pura", dueDate: dueDate.toISOString() });

      const res = await request(app.getHttpServer())
        .get(`/activities?type=physical_visit&dateFrom=${bareDate}&dateTo=${bareDate}`)
        .set("Authorization", `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(1);
      expect(res.body[0].subject).toBe("Visita com data pura");
    });

    it("retorna latitude/longitude do lead vinculado (usado pelo mapa do app mobile)", async () => {
      const leadRes = await request(app.getHttpServer())
        .post("/leads")
        .set("Authorization", `Bearer ${token}`)
        .send({ businessName: "Lead Com Coordenadas Para Atividade", latitude: -22.5089, longitude: -43.1789 })
        .expect(201);

      await request(app.getHttpServer())
        .post("/activities")
        .set("Authorization", `Bearer ${token}`)
        .send({ type: "task", subject: "Retornar contato", leadId: leadRes.body.id, completed: false })
        .expect(201);

      const res = await request(app.getHttpServer())
        .get(`/activities?leadId=${leadRes.body.id}`)
        .set("Authorization", `Bearer ${token}`)
        .expect(200);

      expect(res.body).toHaveLength(1);
      expect(res.body[0].lead).toBeDefined();
      expect(res.body[0].lead.latitude).toBe(-22.5089);
      expect(res.body[0].lead.longitude).toBe(-43.1789);
    });

    it("devolve remindAt no detalhe e na listagem (o sino tem de ser visível)", async () => {
      // O valor SEMPRE foi gravado — 174 atividades em produção têm remindAt, e o cron de
      // lembretes lê direto do banco, então o sino dispara. O que faltava era a leitura: os
      // read-models não carregavam o campo, então a API devolvia null no detalhe e nem a
      // chave na listagem. Parecia perda de dado; era invisibilidade.
      const remindAt = "2026-10-15T11:00:00.000Z";

      const created = await request(app.getHttpServer())
        .post("/activities")
        .set("Authorization", `Bearer ${token}`)
        .send({ type: "task", subject: "Atividade com lembrete", remindAt })
        .expect(201);

      const detail = await request(app.getHttpServer())
        .get(`/activities/${created.body.id}`)
        .set("Authorization", `Bearer ${token}`)
        .expect(200);
      expect(detail.body.remindAt).not.toBeNull();
      expect(new Date(detail.body.remindAt).toISOString()).toBe(remindAt);

      const list = await request(app.getHttpServer())
        .get("/activities?owner=mine")
        .set("Authorization", `Bearer ${token}`)
        .expect(200);
      const row = list.body.find((a: { id: string }) => a.id === created.body.id);
      expect(row).toBeDefined();
      expect(row.remindAt).not.toBeUndefined();
      expect(new Date(row.remindAt).toISOString()).toBe(remindAt);
    });

    it("PATCH grava e limpa o remindAt", async () => {
      const created = await request(app.getHttpServer())
        .post("/activities")
        .set("Authorization", `Bearer ${token}`)
        .send({ type: "task", subject: "Lembrete via PATCH" })
        .expect(201);

      await request(app.getHttpServer())
        .patch(`/activities/${created.body.id}`)
        .set("Authorization", `Bearer ${token}`)
        .send({ remindAt: "2026-11-20T09:30:00.000Z" })
        .expect(200);

      let res = await request(app.getHttpServer())
        .get(`/activities/${created.body.id}`)
        .set("Authorization", `Bearer ${token}`)
        .expect(200);
      expect(new Date(res.body.remindAt).toISOString()).toBe("2026-11-20T09:30:00.000Z");

      await request(app.getHttpServer())
        .patch(`/activities/${created.body.id}`)
        .set("Authorization", `Bearer ${token}`)
        .send({ remindAt: null })
        .expect(200);

      res = await request(app.getHttpServer())
        .get(`/activities/${created.body.id}`)
        .set("Authorization", `Bearer ${token}`)
        .expect(200);
      expect(res.body.remindAt).toBeNull();
    });

    it("filtra por organizationId (histórico de atividades de uma organização)", async () => {
      // Sem esse filtro não há como listar o histórico de uma organização pela API — o que
      // deixa a tela de organização do app móvel sem o que mostrar.
      const orgRes = await request(app.getHttpServer())
        .post("/organizations")
        .set("Authorization", `Bearer ${token}`)
        .send({ name: "Org Historico De Atividades" })
        .expect(201);

      const otherOrgRes = await request(app.getHttpServer())
        .post("/organizations")
        .set("Authorization", `Bearer ${token}`)
        .send({ name: "Org Que Nao Deve Aparecer" })
        .expect(201);

      await request(app.getHttpServer())
        .post("/activities")
        .set("Authorization", `Bearer ${token}`)
        .send({ type: "meeting", subject: "Reunião de alinhamento", organizationId: orgRes.body.id })
        .expect(201);

      await request(app.getHttpServer())
        .post("/activities")
        .set("Authorization", `Bearer ${token}`)
        .send({ type: "call", subject: "Ligação para outra org", organizationId: otherOrgRes.body.id })
        .expect(201);

      const res = await request(app.getHttpServer())
        .get(`/activities?organizationId=${orgRes.body.id}`)
        .set("Authorization", `Bearer ${token}`)
        .expect(200);

      expect(res.body).toHaveLength(1);
      expect(res.body[0].subject).toBe("Reunião de alinhamento");
      // A listagem usa o read-model resumido, que traz a organização aninhada (não o id solto).
      expect(res.body[0].organization.id).toBe(orgRes.body.id);
      expect(res.body[0].organization.name).toBe("Org Historico De Atividades");
    });

    it("retorna endereço/telefone da organization vinculada (usado pela tela de visitas do dia)", async () => {
      const orgRes = await request(app.getHttpServer())
        .post("/organizations")
        .set("Authorization", `Bearer ${token}`)
        .send({
          name: "Organization Com Endereço Para Atividade",
          streetAddress: "Rua das Flores, 123",
          city: "Petrópolis",
          state: "RJ",
          zipCode: "25600-000",
          country: "Brasil",
          phone: "+5524999998888",
        })
        .expect(201);

      await request(app.getHttpServer())
        .post("/activities")
        .set("Authorization", `Bearer ${token}`)
        .send({ type: "meeting", subject: "Reunião de acompanhamento", organizationId: orgRes.body.id, completed: false })
        .expect(201);

      const res = await request(app.getHttpServer())
        .get("/activities?type=meeting")
        .set("Authorization", `Bearer ${token}`)
        .expect(200);

      const item = res.body.find((a: { subject: string }) => a.subject === "Reunião de acompanhamento");
      expect(item).toBeDefined();
      expect(item.organization).toBeDefined();
      expect(item.organization.streetAddress).toBe("Rua das Flores, 123");
      expect(item.organization.city).toBe("Petrópolis");
      expect(item.organization.state).toBe("RJ");
      expect(item.organization.zipCode).toBe("25600-000");
      expect(item.organization.country).toBe("Brasil");
      expect(item.organization.phone).toBe("+5524999998888");
    });

    it("filtra por type", async () => {
      await request(app.getHttpServer())
        .post("/activities")
        .set("Authorization", `Bearer ${token}`)
        .send({ type: "call", subject: "Call" });

      await request(app.getHttpServer())
        .post("/activities")
        .set("Authorization", `Bearer ${token}`)
        .send({ type: "meeting", subject: "Meeting" });

      const res = await request(app.getHttpServer())
        .get("/activities?type=call")
        .set("Authorization", `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(1);
      expect(res.body[0].type).toBe("call");
    });

    it("filtra por completed", async () => {
      const created = await request(app.getHttpServer())
        .post("/activities")
        .set("Authorization", `Bearer ${token}`)
        .send(BASE_PAYLOAD);

      await request(app.getHttpServer())
        .patch(`/activities/${created.body.id}/toggle-completed`)
        .set("Authorization", `Bearer ${token}`);

      await request(app.getHttpServer())
        .post("/activities")
        .set("Authorization", `Bearer ${token}`)
        .send({ type: "meeting", subject: "Pending" });

      const res = await request(app.getHttpServer())
        .get("/activities?completed=true")
        .set("Authorization", `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.every((a: any) => a.completed === true)).toBe(true);
    });

    it("retorna 401 sem token", async () => {
      const res = await request(app.getHttpServer()).get("/activities");
      expect(res.status).toBe(401);
    });
  });

  // ─── POST /activities ──────────────────────────────────────────────────────

  describe("POST /activities", () => {
    it("cria atividade com dados mínimos", async () => {
      const res = await request(app.getHttpServer())
        .post("/activities")
        .set("Authorization", `Bearer ${token}`)
        .send(BASE_PAYLOAD);

      expect(res.status).toBe(201);
      expect(res.body.type).toBe("call");
      expect(res.body.subject).toBe(BASE_PAYLOAD.subject);
      expect(res.body.completed).toBe(false);
      expect(res.body.ownerId).toBe(ownerId);
    });

    it("cria atividade com campos opcionais", async () => {
      const res = await request(app.getHttpServer())
        .post("/activities")
        .set("Authorization", `Bearer ${token}`)
        .send({
          type: "meeting",
          subject: "Reunião de kickoff",
          description: "Alinhamento inicial do projeto",
          dueDate: "2025-12-01T10:00:00.000Z",
        });

      expect(res.status).toBe(201);
      expect(res.body.description).toBe("Alinhamento inicial do projeto");
      expect(res.body.dueDate).toBeTruthy();
    });

    it("retorna 201 e persiste no banco", async () => {
      const res = await request(app.getHttpServer())
        .post("/activities")
        .set("Authorization", `Bearer ${token}`)
        .send(BASE_PAYLOAD);

      expect(res.status).toBe(201);

      const inDb = await prisma.activity.findUnique({ where: { id: res.body.id } });
      expect(inDb).not.toBeNull();
      expect(inDb?.subject).toBe(BASE_PAYLOAD.subject);
    });

    it("retorna 401 sem token", async () => {
      const res = await request(app.getHttpServer())
        .post("/activities")
        .send(BASE_PAYLOAD);
      expect(res.status).toBe(401);
    });
  });

  // ─── GET /activities/:id ───────────────────────────────────────────────────

  describe("GET /activities/:id", () => {
    it("retorna atividade pelo id", async () => {
      const created = await request(app.getHttpServer())
        .post("/activities")
        .set("Authorization", `Bearer ${token}`)
        .send(BASE_PAYLOAD);

      const res = await request(app.getHttpServer())
        .get(`/activities/${created.body.id}`)
        .set("Authorization", `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.id).toBe(created.body.id);
      expect(res.body.subject).toBe(BASE_PAYLOAD.subject);
    });

    it("retorna 404 para id inexistente", async () => {
      const res = await request(app.getHttpServer())
        .get("/activities/non-existent-id")
        .set("Authorization", `Bearer ${token}`);

      expect(res.status).toBe(404);
    });
  });

  // ─── PATCH /activities/:id ─────────────────────────────────────────────────

  describe("Tipo de atividade unificado (e2e)", () => {
    it('POST com type "visit" grava "physical_visit"', async () => {
      const res = await request(app.getHttpServer())
        .post("/activities")
        .set("Authorization", `Bearer ${token}`)
        .send({ ...BASE_PAYLOAD, type: "visit" });
      expect(res.status).toBe(201);
      expect(res.body.type).toBe("physical_visit");
    });

    it("POST com tipo desconhecido → 400 (não 500)", async () => {
      const res = await request(app.getHttpServer())
        .post("/activities")
        .set("Authorization", `Bearer ${token}`)
        .send({ ...BASE_PAYLOAD, type: "telepatia" });
      expect(res.status).toBe(400);
      expect(res.body.message).toContain("physical_visit");
    });

    it('GET ?type=visit encontra as visitas gravadas como physical_visit', async () => {
      await request(app.getHttpServer())
        .post("/activities").set("Authorization", `Bearer ${token}`).send({ ...BASE_PAYLOAD, type: "physical_visit", subject: "Visita filtro" });
      const res = await request(app.getHttpServer())
        .get("/activities?type=visit").set("Authorization", `Bearer ${token}`);
      expect(res.status).toBe(200);
      expect(res.body.some((a: { subject: string }) => a.subject === "Visita filtro")).toBe(true);
    });

    it('PATCH com type "instagram" grava "instagram_dm"', async () => {
      const created = await request(app.getHttpServer())
        .post("/activities").set("Authorization", `Bearer ${token}`).send(BASE_PAYLOAD);
      const res = await request(app.getHttpServer())
        .patch(`/activities/${created.body.id}`)
        .set("Authorization", `Bearer ${token}`)
        .send({ type: "instagram" });
      expect(res.status).toBe(200);
      expect(res.body.type).toBe("instagram_dm");
    });
  });

  describe("Origem da visita (e2e)", () => {
    it("grava, lê na listagem, edita e recusa origem inválida", async () => {
      const created = await request(app.getHttpServer())
        .post("/activities").set("Authorization", `Bearer ${token}`)
        .send({ ...BASE_PAYLOAD, type: "physical_visit", visitOrigin: "door_to_door" });
      expect(created.status).toBe(201);
      expect(created.body.visitOrigin).toBe("door_to_door");

      const list = await request(app.getHttpServer())
        .get("/activities?type=physical_visit").set("Authorization", `Bearer ${token}`);
      expect(list.body.find((a: { id: string }) => a.id === created.body.id)?.visitOrigin).toBe("door_to_door");

      const patched = await request(app.getHttpServer())
        .patch(`/activities/${created.body.id}`).set("Authorization", `Bearer ${token}`)
        .send({ visitOrigin: "return_visit" });
      expect(patched.body.visitOrigin).toBe("return_visit");

      const bad = await request(app.getHttpServer())
        .post("/activities").set("Authorization", `Bearer ${token}`)
        .send({ ...BASE_PAYLOAD, type: "physical_visit", visitOrigin: "zzz" });
      expect(bad.status).toBe(400);
    });
  });

  describe("PATCH /activities/:id", () => {
    it("atualiza campos da atividade", async () => {
      const created = await request(app.getHttpServer())
        .post("/activities")
        .set("Authorization", `Bearer ${token}`)
        .send(BASE_PAYLOAD);

      const res = await request(app.getHttpServer())
        .patch(`/activities/${created.body.id}`)
        .set("Authorization", `Bearer ${token}`)
        .send({ subject: "Ligação atualizada", type: "meeting" });

      expect(res.status).toBe(200);
      expect(res.body.subject).toBe("Ligação atualizada");
      expect(res.body.type).toBe("meeting");
    });

    it("retorna 404 para id inexistente", async () => {
      const res = await request(app.getHttpServer())
        .patch("/activities/non-existent-id")
        .set("Authorization", `Bearer ${token}`)
        .send({ subject: "Updated" });

      expect(res.status).toBe(404);
    });
  });

  // ─── DELETE /activities/:id ────────────────────────────────────────────────

  describe("DELETE /activities/:id", () => {
    it("deleta atividade e retorna 204", async () => {
      const created = await request(app.getHttpServer())
        .post("/activities")
        .set("Authorization", `Bearer ${token}`)
        .send(BASE_PAYLOAD);

      const res = await request(app.getHttpServer())
        .delete(`/activities/${created.body.id}`)
        .set("Authorization", `Bearer ${token}`);

      expect(res.status).toBe(204);

      const inDb = await prisma.activity.findUnique({ where: { id: created.body.id } });
      expect(inDb).toBeNull();
    });

    it("retorna 404 para id inexistente", async () => {
      const res = await request(app.getHttpServer())
        .delete("/activities/non-existent-id")
        .set("Authorization", `Bearer ${token}`);

      expect(res.status).toBe(404);
    });
  });

  // ─── PATCH /activities/:id/toggle-completed ────────────────────────────────

  describe("PATCH /activities/:id/toggle-completed", () => {
    it("alterna completed para true e seta completedAt", async () => {
      const created = await request(app.getHttpServer())
        .post("/activities")
        .set("Authorization", `Bearer ${token}`)
        .send(BASE_PAYLOAD);

      const res = await request(app.getHttpServer())
        .patch(`/activities/${created.body.id}/toggle-completed`)
        .set("Authorization", `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.completed).toBe(true);
      expect(res.body.completedAt).toBeTruthy();
    });

    it("alterna completed de volta para false", async () => {
      const created = await request(app.getHttpServer())
        .post("/activities")
        .set("Authorization", `Bearer ${token}`)
        .send(BASE_PAYLOAD);

      await request(app.getHttpServer())
        .patch(`/activities/${created.body.id}/toggle-completed`)
        .set("Authorization", `Bearer ${token}`);

      const res = await request(app.getHttpServer())
        .patch(`/activities/${created.body.id}/toggle-completed`)
        .set("Authorization", `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.completed).toBe(false);
      expect(res.body.completedAt).toBeNull();
    });
  });

  // ─── PATCH /activities/:id/fail ────────────────────────────────────────────

  describe("PATCH /activities/:id/fail", () => {
    it("marca atividade como falha", async () => {
      const created = await request(app.getHttpServer())
        .post("/activities")
        .set("Authorization", `Bearer ${token}`)
        .send(BASE_PAYLOAD);

      const res = await request(app.getHttpServer())
        .patch(`/activities/${created.body.id}/fail`)
        .set("Authorization", `Bearer ${token}`)
        .send({ reason: "Não atendeu" });

      expect(res.status).toBe(200);
      expect(res.body.failedAt).toBeTruthy();
      expect(res.body.failReason).toBe("Não atendeu");
      expect(res.body.skippedAt).toBeNull();
    });
  });

  // ─── PATCH /activities/:id/skip ────────────────────────────────────────────

  describe("PATCH /activities/:id/skip", () => {
    it("marca atividade como pulada", async () => {
      const created = await request(app.getHttpServer())
        .post("/activities")
        .set("Authorization", `Bearer ${token}`)
        .send(BASE_PAYLOAD);

      const res = await request(app.getHttpServer())
        .patch(`/activities/${created.body.id}/skip`)
        .set("Authorization", `Bearer ${token}`)
        .send({ reason: "Sem tempo hoje" });

      expect(res.status).toBe(200);
      expect(res.body.skippedAt).toBeTruthy();
      expect(res.body.skipReason).toBe("Sem tempo hoje");
      expect(res.body.failedAt).toBeNull();
    });
  });

  // ─── PATCH /activities/:id/revert ─────────────────────────────────────────

  describe("PATCH /activities/:id/revert", () => {
    it("reverte outcome de fail", async () => {
      const created = await request(app.getHttpServer())
        .post("/activities")
        .set("Authorization", `Bearer ${token}`)
        .send(BASE_PAYLOAD);

      await request(app.getHttpServer())
        .patch(`/activities/${created.body.id}/fail`)
        .set("Authorization", `Bearer ${token}`)
        .send({ reason: "Falhou" });

      const res = await request(app.getHttpServer())
        .patch(`/activities/${created.body.id}/revert`)
        .set("Authorization", `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.failedAt).toBeNull();
      expect(res.body.failReason).toBeNull();
    });

    it("reverte outcome de skip", async () => {
      const created = await request(app.getHttpServer())
        .post("/activities")
        .set("Authorization", `Bearer ${token}`)
        .send(BASE_PAYLOAD);

      await request(app.getHttpServer())
        .patch(`/activities/${created.body.id}/skip`)
        .set("Authorization", `Bearer ${token}`)
        .send({ reason: "Pulou" });

      const res = await request(app.getHttpServer())
        .patch(`/activities/${created.body.id}/revert`)
        .set("Authorization", `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.skippedAt).toBeNull();
      expect(res.body.skipReason).toBeNull();
    });
  });

  // ─── POST /activities/:id/deals/:dealId ───────────────────────────────────

  describe("POST /activities/:id/deals/:dealId", () => {
    it("vincula atividade a um deal secundário", async () => {
      const created = await request(app.getHttpServer())
        .post("/activities")
        .set("Authorization", `Bearer ${token}`)
        .send(BASE_PAYLOAD);

      // Create a pipeline/stage/deal for linking
      const pipeline = await prisma.pipeline.create({ data: { name: "E2E Link Pipeline", isDefault: false } });
      const stage = await prisma.stage.create({ data: { name: "Prosp", order: 1, pipelineId: pipeline.id, probability: 20 } });
      const deal = await prisma.deal.create({ data: { title: "Deal Link", ownerId, stageId: stage.id } });

      const res = await request(app.getHttpServer())
        .post(`/activities/${created.body.id}/deals/${deal.id}`)
        .set("Authorization", `Bearer ${token}`);

      expect(res.status).toBe(200);
      const additionalIds = JSON.parse(res.body.additionalDealIds ?? "[]");
      expect(additionalIds).toContain(deal.id);

      // Cleanup
      await prisma.deal.delete({ where: { id: deal.id } });
      await prisma.stage.delete({ where: { id: stage.id } });
      await prisma.pipeline.delete({ where: { id: pipeline.id } });
    });
  });

  // ─── DELETE /activities/:id/deals/:dealId ─────────────────────────────────

  describe("DELETE /activities/:id/deals/:dealId", () => {
    it("desvincula atividade de um deal secundário", async () => {
      const pipeline = await prisma.pipeline.create({ data: { name: "E2E Unlink Pipeline", isDefault: false } });
      const stage = await prisma.stage.create({ data: { name: "Prosp", order: 1, pipelineId: pipeline.id, probability: 20 } });
      const deal = await prisma.deal.create({ data: { title: "Deal Unlink", ownerId, stageId: stage.id } });

      const created = await request(app.getHttpServer())
        .post("/activities")
        .set("Authorization", `Bearer ${token}`)
        .send(BASE_PAYLOAD);

      await request(app.getHttpServer())
        .post(`/activities/${created.body.id}/deals/${deal.id}`)
        .set("Authorization", `Bearer ${token}`);

      const res = await request(app.getHttpServer())
        .delete(`/activities/${created.body.id}/deals/${deal.id}`)
        .set("Authorization", `Bearer ${token}`);

      expect(res.status).toBe(200);
      const additionalIds = JSON.parse(res.body.additionalDealIds ?? "[]");
      expect(additionalIds).not.toContain(deal.id);

      // Cleanup
      await prisma.deal.delete({ where: { id: deal.id } });
      await prisma.stage.delete({ where: { id: stage.id } });
      await prisma.pipeline.delete({ where: { id: pipeline.id } });
    });
  });
});

describe("GET /activities — lead and time-of-day filters", () => {
  const list = (qs: string) =>
    request(app.getHttpServer()).get(`/activities?completed=false&${qs}`).set("Authorization", `Bearer ${token}`);

  const makeLead = (businessName: string, data: { segment?: string; city?: string; state?: string }) =>
    prisma.lead.create({ data: { businessName, ownerId, ...data } });

  const makeActivity = (subject: string, leadId: string, dueDate: string) =>
    prisma.activity.create({ data: { type: "call", subject, ownerId, leadId, dueDate: new Date(dueDate), completed: false } });

  it("filters by segment across stored spellings and exposes it on the card payload", async () => {
    const a = await makeLead("Academia A", { segment: " Academia de Jiu-Jitsu ", city: "Osasco", state: "SP" });
    const b = await makeLead("Academia B", { segment: "academia de jiu-jitsu", city: "Barueri", state: "SP" });
    const c = await makeLead("Academia C", { segment: "Musculação", city: "Osasco", state: "SP" });
    const d = await makeLead("Sem segmento", {});
    for (const l of [a, b, c, d]) await makeActivity(`Ligar ${l.businessName}`, l.id, "2026-12-14T18:00:00.000Z");

    const res = await list(`segment=${encodeURIComponent("Academia de Jiu-Jitsu")}`);
    expect(res.status).toBe(200);
    expect(res.body.map((x: { subject: string }) => x.subject).sort()).toEqual(["Ligar Academia A", "Ligar Academia B"]);
    expect(res.body[0].lead.segment).toBeTruthy();
    expect(res.body[0].lead.city).toBeTruthy();

    const none = await list("segment=__none__");
    expect(none.body.map((x: { subject: string }) => x.subject)).toEqual(["Ligar Sem segmento"]);
  });

  it("filters by city (contains, case-insensitive) and state", async () => {
    const osasco = await makeLead("Osasco Gym", { city: "Osasco", state: "SP" });
    const rio = await makeLead("Rio Gym", { city: "Rio de Janeiro", state: "RJ" });
    await makeActivity("Ligar Osasco", osasco.id, "2026-12-14T18:00:00.000Z");
    await makeActivity("Ligar Rio", rio.id, "2026-12-14T18:00:00.000Z");

    expect((await list("city=osas")).body.map((x: { subject: string }) => x.subject)).toEqual(["Ligar Osasco"]);
    expect((await list("state=rj")).body.map((x: { subject: string }) => x.subject)).toEqual(["Ligar Rio"]);
  });

  it("filters by São Paulo day and time of day (afternoon call list)", async () => {
    const lead = await makeLead("Horários Gym", { segment: "Musculação" });
    // São Paulo is UTC-3: 15:00 SP, 20:00 SP and 22:30 SP on 14/12 (the last is already 15/12 in UTC).
    await makeActivity("Tarde", lead.id, "2026-12-14T18:00:00.000Z");
    await makeActivity("Noite cedo", lead.id, "2026-12-14T23:00:00.000Z");
    await makeActivity("Noite tarde", lead.id, "2026-12-15T01:30:00.000Z");
    await makeActivity("Ontem à noite", lead.id, "2026-12-14T01:30:00.000Z"); // 13/12 22:30 SP

    const day = await list("dateFrom=2026-12-14&dateTo=2026-12-14");
    expect(day.body.map((x: { subject: string }) => x.subject).sort()).toEqual(["Noite cedo", "Noite tarde", "Tarde"]);

    const afternoon = await list("dateFrom=2026-12-14&dateTo=2026-12-14&timeFrom=12:00&timeTo=18:00");
    expect(afternoon.body.map((x: { subject: string }) => x.subject)).toEqual(["Tarde"]);

    const evening = await list("dateFrom=2026-12-14&dateTo=2026-12-14&timeFrom=18:00&timeTo=24:00");
    expect(evening.body.map((x: { subject: string }) => x.subject).sort()).toEqual(["Noite cedo", "Noite tarde"]);
  });

  it("exposes the lead's open deals count (won/lost deals do not count)", async () => {
    const withDeal = await makeLead("Black Dan Gym", {});
    const without = await makeLead("Sem Negócio Gym", {});
    await makeActivity("Visita Black Dan", withDeal.id, "2026-12-14T18:00:00.000Z");
    await makeActivity("Visita Sem Negócio", without.id, "2026-12-14T18:00:00.000Z");

    const pipeline = await prisma.pipeline.create({ data: { name: "E2E Open Deals Pipeline", isDefault: false } });
    const stage = await prisma.stage.create({ data: { name: "Prosp", order: 1, pipelineId: pipeline.id, probability: 20 } });
    const open = await prisma.deal.create({ data: { title: "Aberto", ownerId, stageId: stage.id, leadId: withDeal.id } });
    const won = await prisma.deal.create({ data: { title: "Ganho", ownerId, stageId: stage.id, leadId: withDeal.id, status: "won" } });

    try {
      const res = await list("dateFrom=2026-12-14&dateTo=2026-12-14");
      const bySubject = (subject: string) => res.body.find((x: { subject: string }) => x.subject === subject);
      expect(bySubject("Visita Black Dan").lead.openDealsCount).toBe(1);
      expect(bySubject("Visita Sem Negócio").lead.openDealsCount).toBe(0);
    } finally {
      await prisma.deal.deleteMany({ where: { id: { in: [open.id, won.id] } } });
      await prisma.stage.delete({ where: { id: stage.id } });
      await prisma.pipeline.delete({ where: { id: pipeline.id } });
    }
  });
});
