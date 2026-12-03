import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { Test } from "@nestjs/testing";
import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { AppModule } from "@/app.module";
import { PrismaService } from "@/infra/database/prisma.service";
import { JwtService } from "@nestjs/jwt";

const EMAIL = "e2e-productivity@test.com";
let app: INestApplication;
let prisma: PrismaService;
let token: string;
let ownerId: string;

async function cleanup() {
  const u = await prisma.user.findUnique({ where: { email: EMAIL } });
  if (!u) return;
  await prisma.whatsAppMessage.deleteMany({ where: { ownerId: u.id } });
  await prisma.activity.deleteMany({ where: { ownerId: u.id } });
  await prisma.lead.deleteMany({ where: { ownerId: u.id } });
  await prisma.contact.deleteMany({ where: { ownerId: u.id } });
  await prisma.organization.deleteMany({ where: { ownerId: u.id } });
}

beforeAll(async () => {
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication();
  await app.init();
  prisma = module.get(PrismaService);
  await cleanup();
  const user = await prisma.user.upsert({ where: { email: EMAIL }, update: {}, create: { email: EMAIL, name: "E2E Prod", password: "x", role: "sdr" } });
  ownerId = user.id;
  token = module.get(JwtService).sign({ sub: user.id, name: user.name, email: user.email, role: user.role });

  const lead = await prisma.lead.create({ data: { businessName: "Academia E2E", ownerId } });
  const wa = await prisma.activity.create({
    data: { type: "whatsapp", subject: "WhatsApp — x", completed: true, completedAt: new Date("2026-12-01T14:00:00Z"), leadId: lead.id, ownerId },
  });
  await prisma.whatsAppMessage.createMany({
    data: [
      { messageId: "e2e-prod-1", remoteJid: "551100000001@s.whatsapp.net", fromMe: true, messageType: "conversation", timestamp: new Date("2026-12-01T14:00:00Z"), activityId: wa.id, ownerId },
      { messageId: "e2e-prod-2", remoteJid: "551100000001@s.whatsapp.net", fromMe: false, messageType: "conversation", timestamp: new Date("2026-12-01T14:05:00Z"), activityId: wa.id, ownerId },
    ],
  });
  // 23h in São Paulo on 01/12 = 02:00 UTC on 02/12
  await prisma.activity.create({
    data: { type: "physical_visit", subject: "Visita", completed: true, completedAt: new Date("2026-12-02T02:00:00Z"), visitOrigin: "door_to_door", leadId: lead.id, ownerId },
  });
});

afterAll(async () => {
  await cleanup();
  await prisma.user.deleteMany({ where: { email: EMAIL } });
  await app.close();
});

describe("GET /productivity (e2e)", () => {
  it("histórico pelo contato torna follow-up; só mensagem recebida antes não torna", async () => {
    const org = await prisma.organization.create({ data: { name: "Org E2E Prod", ownerId } });
    const contact = await prisma.contact.create({ data: { name: "Ana", organizationId: org.id, ownerId } });
    const inboundLead = await prisma.lead.create({ data: { businessName: "Só me escreveu", ownerId } });
    const old = new Date("2026-11-20T14:00:00Z");
    const at = new Date("2026-12-01T16:00:00Z");
    await prisma.activity.create({ data: { type: "call", subject: "antiga", completed: true, completedAt: old, contactId: contact.id, ownerId } });
    await prisma.activity.create({ data: { type: "email", subject: "recebido", completed: true, completedAt: old, emailFromAddress: "x@y.com", leadId: inboundLead.id, ownerId } });
    await prisma.activity.create({ data: { type: "call", subject: "nova", completed: true, completedAt: at, contactId: contact.id, ownerId } });
    await prisma.activity.create({ data: { type: "call", subject: "primeira minha", completed: true, completedAt: at, leadId: inboundLead.id, ownerId } });

    const res = await request(app.getHttpServer())
      .get("/productivity?from=2026-12-01&to=2026-12-01").set("Authorization", `Bearer ${token}`).expect(200);
    const m = res.body.days[0].metrics;
    expect(m.followUps.items.map((i: { name: string }) => i.name)).toContain("Org E2E Prod");
    expect(m.newLeads.items.map((i: { name: string }) => i.name)).toContain("Só me escreveu");
  });

  it("401 sem token", async () => {
    await request(app.getHttpServer()).get("/productivity?from=2026-12-01&to=2026-12-02").expect(401);
  });

  it("400 sem período", async () => {
    await request(app.getHttpServer()).get("/productivity").set("Authorization", `Bearer ${token}`).expect(400);
  });

  it("conta por dia no fuso de São Paulo, com resposta e lead novo", async () => {
    const res = await request(app.getHttpServer())
      .get("/productivity?from=2026-12-01&to=2026-12-02").set("Authorization", `Bearer ${token}`).expect(200);
    const [d1, d2] = res.body.days;
    expect(d1.metrics.whatsapp.count).toBe(1);
    expect(d1.metrics.replies.count).toBe(1);
    expect(d1.metrics.doorVisits.count).toBe(1);
    expect(d1.metrics.newLeads.items[0].name).toBe("Academia E2E");
    expect(d2.metrics.doorVisits.count).toBe(0);
  });
});
