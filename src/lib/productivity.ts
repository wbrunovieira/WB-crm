/** Types and pure helpers for GET /productivity (days are America/Sao_Paulo days). */
export type MetricKey =
  | "newLeads" | "followUps" | "whatsapp" | "calls" | "emails" | "social"
  | "doorVisits" | "scheduledVisits" | "returnVisits" | "unclassifiedVisits" | "onlineMeetings"
  | "replies" | "answeredCalls" | "decisionMaker" | "booked";

export interface ProductivityItem { kind: "lead" | "organization" | "partner"; id: string; name: string }

export interface ProductivityReport {
  days: { date: string; metrics: Record<MetricKey, { count: number; items: ProductivityItem[] }> }[];
  totals: Record<MetricKey, number>;
}

export const METRIC_COLUMNS: { key: MetricKey; label: string; group: "Esforço" | "Resultado"; hint: string }[] = [
  { key: "newLeads", label: "Leads novos", group: "Esforço", hint: "Abordados pela primeira vez" },
  { key: "followUps", label: "Follow-ups", group: "Esforço", hint: "Já contatados antes" },
  { key: "whatsapp", label: "WhatsApp", group: "Esforço", hint: "Leads para quem enviei mensagem" },
  { key: "calls", label: "Ligações", group: "Esforço", hint: "Ligações feitas" },
  { key: "emails", label: "E-mails", group: "Esforço", hint: "E-mails enviados (sem campanhas)" },
  { key: "social", label: "LinkedIn/Insta", group: "Esforço", hint: "Mensagens em redes" },
  { key: "doorVisits", label: "Porta a porta", group: "Esforço", hint: "Visitas sem combinar" },
  { key: "scheduledVisits", label: "Agendadas", group: "Esforço", hint: "Visitas agendadas feitas" },
  { key: "returnVisits", label: "Retornos", group: "Esforço", hint: "2ª visita em diante" },
  { key: "unclassifiedVisits", label: "Sem origem", group: "Esforço", hint: "Visitas antigas sem classificação" },
  { key: "onlineMeetings", label: "Online", group: "Esforço", hint: "Reuniões online" },
  { key: "replies", label: "Respostas", group: "Resultado", hint: "Quem respondeu" },
  { key: "answeredCalls", label: "Atendidas", group: "Resultado", hint: "Ligações atendidas" },
  { key: "decisionMaker", label: "Decisor", group: "Resultado", hint: "Falei com quem decide" },
  { key: "booked", label: "Marcadas", group: "Resultado", hint: "Visitas/reuniões marcadas no dia" },
];

const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" });

/** Default period: the last `days` days ending today, in São Paulo. */
export function lastDaysRange(days: number, now: Date = new Date()): { from: string; to: string } {
  const to = dayKey.format(now);
  const from = new Date(Date.parse(`${to}T12:00:00Z`) - (days - 1) * 86_400_000).toISOString().slice(0, 10);
  return { from, to };
}

export function formatDay(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", timeZone: "UTC" });
}

export const recordHref = (item: ProductivityItem) => `/${item.kind === "lead" ? "leads" : item.kind === "organization" ? "organizations" : "partners"}/${item.id}`;
