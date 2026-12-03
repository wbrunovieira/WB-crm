import { describe, it, expect } from "vitest";
import { buildProductivityReport, type ProductivityActivity, type ProductivityMessage } from "@/domain/productivity/enterprise/productivity-report";

const lead = (id: string) => ({ kind: "lead" as const, id, name: `Lead ${id}` });
let seq = 0;
function act(p: Partial<ProductivityActivity> & { type: string }): ProductivityActivity {
  const at = new Date("2026-12-01T15:00:00Z");
  return {
    id: `a${++seq}`, completed: true, completedAt: at, dueDate: at, createdAt: at, failedAt: null, skippedAt: null,
    entity: lead("1"), gotoCallId: null, gotoCallOutcome: null, callContactType: null, visitOrigin: null,
    isPresential: false, emailFromAddress: null, emailMessageId: null, inbound: false, meetingNoShow: false, isClientReply: false, fromCadence: false, ...p,
  };
}
const msg = (p: Partial<ProductivityMessage> & { fromMe: boolean }): ProductivityMessage => ({
  entity: lead("1"), timestamp: new Date("2026-12-01T14:00:00Z"), activityId: null, ...p,
});
const run = (activities: ProductivityActivity[], messages: ProductivityMessage[] = [], contactedBefore: string[] = []) =>
  buildProductivityReport({ from: "2026-12-01", to: "2026-12-02", activities, messages, contactedBefore: new Set(contactedBefore) });
const day1 = (r: ReturnType<typeof run>) => r.days.find((d) => d.date === "2026-12-01")!.metrics;

describe("relatório de produtividade", () => {
  it("devolve todos os dias do intervalo, mesmo vazios", () => {
    expect(run([]).days.map((d) => d.date)).toEqual(["2026-12-01", "2026-12-02"]);
  });

  it("WhatsApp conta leads distintos, sem dobrar a atividade automática com a tarefa concluída", () => {
    const auto = act({ type: "whatsapp", id: "auto" });
    const task = act({ type: "whatsapp" });
    const r = run([auto, task], [msg({ fromMe: true, activityId: "auto" }), msg({ fromMe: true, activityId: "auto" })]);
    expect(day1(r).whatsapp.count).toBe(1);
    expect(day1(r).newLeads.count).toBe(1);
  });

  it("conversa só recebida não é esforço meu", () => {
    const r = run([act({ type: "whatsapp", id: "in" })], [msg({ fromMe: false, activityId: "in" })]);
    expect(day1(r).whatsapp.count).toBe(0);
    expect(day1(r).replies.count).toBe(0);
  });

  it("resposta é o cliente escrever depois de eu ter escrito, mesmo em dia anterior", () => {
    const r = run([], [
      msg({ fromMe: true, timestamp: new Date("2026-11-30T14:00:00Z") }),
      msg({ fromMe: false, timestamp: new Date("2026-12-01T14:00:00Z") }),
    ]);
    expect(day1(r).replies.count).toBe(1);
  });

  it("separa lead novo de follow-up (inclusive dentro do próprio intervalo)", () => {
    const later = new Date("2026-12-02T15:00:00Z");
    const r = run([act({ type: "call" }), act({ type: "call", completedAt: later }), act({ type: "call", entity: lead("2") })], [], ["lead:2"]);
    expect(day1(r).newLeads.items.map((i) => i.id)).toEqual(["1"]);
    expect(day1(r).followUps.items.map((i) => i.id)).toEqual(["2"]);
    expect(r.days[1].metrics.followUps.count).toBe(1);
  });

  it("ligação do GoTo não dobra com a tarefa de ligação do mesmo lead e dia", () => {
    const r = run([
      act({ type: "call", gotoCallId: "g1", gotoCallOutcome: "answered" }),
      act({ type: "call", gotoCallId: "g2", gotoCallOutcome: "voicemail" }),
      act({ type: "call" }),
      act({ type: "call", entity: lead("2") }),
    ]);
    expect(day1(r).calls.count).toBe(3);
    expect(day1(r).answeredCalls.count).toBe(1);
  });

  it("e-mail recebido não conta como enviado, mas conta como resposta", () => {
    const r = run([act({ type: "email" }), act({ type: "email", emailFromAddress: "cli@x.com", entity: lead("2") })]);
    expect(day1(r).emails.count).toBe(1);
    expect(day1(r).replies.items.map((i) => i.id)).toEqual(["2"]);
  });

  it("separa visitas por origem e reunião presencial de online", () => {
    const r = run([
      act({ type: "physical_visit", visitOrigin: "door_to_door" }),
      act({ type: "physical_visit", visitOrigin: "scheduled_by_me" }),
      act({ type: "meeting", isPresential: true, visitOrigin: "return_visit" }),
      act({ type: "physical_visit" }),
      act({ type: "meeting" }),
      act({ type: "physical_visit", visitOrigin: "door_to_door", completed: false }),
      act({ type: "physical_visit", visitOrigin: "door_to_door", skippedAt: new Date() }),
    ]);
    const m = day1(r);
    expect([m.doorVisits.count, m.scheduledVisits.count, m.returnVisits.count, m.unclassifiedVisits.count, m.onlineMeetings.count]).toEqual([1, 1, 1, 1, 1]);
  });

  it("visita marcada é a criada no dia para depois; porta a porta não é", () => {
    const created = new Date("2026-12-01T13:00:00Z");
    const future = new Date("2026-12-10T15:00:00Z");
    const r = run([
      act({ type: "meeting", completed: false, completedAt: null, createdAt: created, dueDate: future, isPresential: true }),
      act({ type: "physical_visit", visitOrigin: "door_to_door", createdAt: created, dueDate: created }),
    ]);
    expect(day1(r).booked.count).toBe(1);
  });

  it("decisor conta o lead uma vez e os totais somam o período", () => {
    const r = run([act({ type: "call", callContactType: "decisor" }), act({ type: "physical_visit", callContactType: "decisor", visitOrigin: "door_to_door" })]);
    expect(day1(r).decisionMaker.count).toBe(1);
    expect(r.totals.doorVisits).toBe(1);
    expect(r.totals.calls).toBe(1);
  });

  it("ligação recebida ou perdida não é esforço meu; se atendi, conta como resposta", () => {
    const r = run([
      act({ type: "call", inbound: true, gotoCallId: "g1", gotoCallOutcome: "missed" }),
      act({ type: "call", inbound: true, gotoCallId: "g2", gotoCallOutcome: "answered", entity: lead("2") }),
      act({ type: "call", entity: lead("2") }),
    ]);
    expect(day1(r).calls.count).toBe(1);
    expect(day1(r).answeredCalls.count).toBe(0);
    expect(day1(r).replies.items.map((i) => i.id)).toEqual(["2"]);
    expect(day1(r).newLeads.items.map((i) => i.id)).toEqual(["2"]);
  });

  it("reunião em que o cliente não apareceu não conta como feita", () => {
    const r = run([act({ type: "meeting", isPresential: true, meetingNoShow: true })]);
    expect(day1(r).unclassifiedVisits.count).toBe(0);
    expect(day1(r).newLeads.count).toBe(0);
  });

  it("tarefa de e-mail marcada à mão não dobra o e-mail realmente enviado", () => {
    const r = run([act({ type: "email", emailMessageId: "m1" }), act({ type: "email" }), act({ type: "email", entity: lead("2") })]);
    expect(day1(r).emails.count).toBe(2);
  });

  it.each(["email", "call", "whatsapp", "task", "meeting"])("resposta registrada (%s) conta só como resposta", (type) => {
    const m = day1(run([act({ type, isClientReply: true })]));
    expect(m.replies.count).toBe(1);
    expect([m.emails.count, m.calls.count, m.whatsapp.count, m.onlineMeetings.count, m.newLeads.count, m.booked.count]).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it("passo de cadência agendado não conta como visita/reunião marcada", () => {
    const r = run([act({ type: "meeting", completed: false, completedAt: null, createdAt: new Date("2026-12-01T13:00:00Z"), dueDate: new Date("2026-12-05T13:00:00Z"), fromCadence: true })]);
    expect(day1(r).booked.count).toBe(0);
  });
});
