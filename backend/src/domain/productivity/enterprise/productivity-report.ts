import { eachDayKey, spDayKey, spDueDayKey } from "@/core/date/sao-paulo-day";

/** The record an activity or message belongs to. */
export interface EntityRef {
  kind: "lead" | "organization" | "partner";
  id: string;
  name: string;
}

export interface ProductivityActivity {
  id: string;
  type: string;
  completed: boolean;
  completedAt: Date | null;
  dueDate: Date | null;
  createdAt: Date;
  failedAt: Date | null;
  skippedAt: Date | null;
  entity: EntityRef | null;
  gotoCallId: string | null;
  gotoCallOutcome: string | null;
  callContactType: string | null;
  visitOrigin: string | null;
  isPresential: boolean;
  /** Set on received e-mails. */
  emailFromAddress: string | null;
  /** Set on e-mails actually sent or received through the CRM. */
  emailMessageId: string | null;
  /** A call the other side made (including the ones I missed). */
  inbound: boolean;
  meetingNoShow: boolean;
}

export interface ProductivityMessage {
  entity: EntityRef | null;
  fromMe: boolean;
  timestamp: Date;
  activityId: string | null;
}

export const EFFORT_METRICS = [
  "newLeads", "followUps", "whatsapp", "calls", "emails", "social",
  "doorVisits", "scheduledVisits", "returnVisits", "unclassifiedVisits", "onlineMeetings",
] as const;
export const RESULT_METRICS = ["replies", "answeredCalls", "decisionMaker", "booked"] as const;

export type MetricKey = (typeof EFFORT_METRICS)[number] | (typeof RESULT_METRICS)[number];

export interface Metric {
  count: number;
  /** Distinct records behind the number. */
  items: EntityRef[];
}

export interface ProductivityDay {
  date: string;
  metrics: Record<MetricKey, Metric>;
}

export interface ProductivityReport {
  days: ProductivityDay[];
  totals: Record<MetricKey, number>;
}

export interface ReportInput {
  from: string;
  to: string;
  activities: ProductivityActivity[];
  /** WhatsApp messages of the period plus some lookback (to recognise replies). */
  messages: ProductivityMessage[];
  /** `entityKey`s already contacted before `from`. */
  contactedBefore: Set<string>;
}

export const entityKey = (e: Pick<EntityRef, "kind" | "id">) => `${e.kind}:${e.id}`;

const ALL_METRICS: MetricKey[] = [...EFFORT_METRICS, ...RESULT_METRICS];

class DayBucket {
  private readonly counts = new Map<MetricKey, number>();
  private readonly items = new Map<MetricKey, Map<string, EntityRef>>();
  /** Records I reached out to on this day. */
  readonly touched = new Map<string, EntityRef>();

  /** Counts one occurrence (calls, e-mails, visits…). */
  add(metric: MetricKey, entity: EntityRef | null): void {
    this.counts.set(metric, (this.counts.get(metric) ?? 0) + 1);
    if (entity) this.remember(metric, entity);
  }

  /** Counts a record once per day, however many events it has. */
  addOnce(metric: MetricKey, entity: EntityRef | null): void {
    if (!entity || this.items.get(metric)?.has(entityKey(entity))) return;
    this.add(metric, entity);
  }

  touch(entity: EntityRef | null): void {
    if (entity) this.touched.set(entityKey(entity), entity);
  }

  private remember(metric: MetricKey, entity: EntityRef): void {
    const map = this.items.get(metric) ?? new Map<string, EntityRef>();
    map.set(entityKey(entity), entity);
    this.items.set(metric, map);
  }

  toMetrics(): Record<MetricKey, Metric> {
    return Object.fromEntries(
      ALL_METRICS.map((m) => [m, { count: this.counts.get(m) ?? 0, items: [...(this.items.get(m)?.values() ?? [])] }]),
    ) as Record<MetricKey, Metric>;
  }
}

const isDone = (a: ProductivityActivity) => a.completed && !a.failedAt && !a.skippedAt && !a.meetingNoShow;

function doneDay(a: ProductivityActivity): string {
  if (a.completedAt) return spDayKey(a.completedAt);
  return a.dueDate ? spDueDayKey(a.dueDate) : spDayKey(a.createdAt);
}

const isInPerson = (a: ProductivityActivity) =>
  a.type === "physical_visit" || (a.type === "meeting" && (a.isPresential || !!a.visitOrigin));

function visitMetric(origin: string | null): MetricKey {
  if (origin === "door_to_door") return "doorVisits";
  if (origin === "return_visit") return "returnVisits";
  if (origin === "scheduled_by_me" || origin === "scheduled_by_client") return "scheduledVisits";
  return "unclassifiedVisits";
}

/** A visit or meeting booked ahead of time (counted on the day it was booked). */
function isBooking(a: ProductivityActivity): boolean {
  if (!a.dueDate || a.dueDate.getTime() - a.createdAt.getTime() < 30 * 60 * 1000) return false;
  if (a.type === "meeting") return true;
  return a.type === "physical_visit" && !!a.visitOrigin && a.visitOrigin !== "door_to_door";
}

export function buildProductivityReport(input: ReportInput): ProductivityReport {
  const keys = eachDayKey(input.from, input.to);
  const buckets = new Map(keys.map((k) => [k, new DayBucket()]));

  // ── WhatsApp, from the messages themselves (an activity does not say who wrote) ──
  const activitiesWithMessages = new Set<string>();
  const firstOutbound = new Map<string, number>();
  for (const m of [...input.messages].sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime())) {
    if (m.activityId) activitiesWithMessages.add(m.activityId);
    if (!m.entity) continue;
    const key = entityKey(m.entity);
    if (m.fromMe && !firstOutbound.has(key)) firstOutbound.set(key, m.timestamp.getTime());
    const bucket = buckets.get(spDayKey(m.timestamp));
    if (!bucket) continue;
    if (m.fromMe) {
      bucket.addOnce("whatsapp", m.entity);
      bucket.touch(m.entity);
    } else if (firstOutbound.has(key)) {
      bucket.addOnce("replies", m.entity);
    }
  }

  // ── Activities ──
  const daysWith = (match: (a: ProductivityActivity) => boolean) =>
    new Set(input.activities.filter((a) => a.entity && isDone(a) && match(a)).map((a) => `${doneDay(a)}|${entityKey(a.entity!)}`));
  const gotoCallDays = daysWith((a) => a.type === "call" && !!a.gotoCallId && !a.inbound);
  const sentEmailDays = daysWith((a) => a.type === "email" && !!a.emailMessageId && !a.emailFromAddress);

  for (const a of input.activities) {
    if (isBooking(a)) buckets.get(spDayKey(a.createdAt))?.add("booked", a.entity);
    if (!isDone(a)) continue;
    const day = doneDay(a);
    const bucket = buckets.get(day);
    if (!bucket) continue;

    // The client calling me is not my effort; if we talked, it counts as an answer.
    if (a.type === "call" && a.inbound) {
      if (a.gotoCallOutcome === "answered") bucket.addOnce("replies", a.entity);
      if (a.callContactType === "decisor") bucket.addOnce("decisionMaker", a.entity);
      continue;
    }

    if (a.callContactType === "decisor") bucket.addOnce("decisionMaker", a.entity);

    if (a.type === "whatsapp") {
      // Conversations with messages were counted above; this is a task ticked off by hand.
      if (activitiesWithMessages.has(a.id)) continue;
      bucket.addOnce("whatsapp", a.entity);
    } else if (a.type === "call") {
      // A hand-ticked call task next to a real GoTo call is the same call.
      if (!a.gotoCallId && a.entity && gotoCallDays.has(`${day}|${entityKey(a.entity)}`)) continue;
      bucket.add("calls", a.entity);
      if (a.gotoCallOutcome === "answered") bucket.add("answeredCalls", a.entity);
    } else if (a.type === "email") {
      if (a.emailFromAddress) {
        bucket.addOnce("replies", a.entity);
        continue;
      }
      // An e-mail task ticked by hand next to the e-mail really sent is the same e-mail.
      if (!a.emailMessageId && a.entity && sentEmailDays.has(`${day}|${entityKey(a.entity)}`)) continue;
      bucket.add("emails", a.entity);
    } else if (a.type === "linkedin" || a.type === "instagram_dm") {
      bucket.add("social", a.entity);
    } else if (isInPerson(a)) {
      bucket.add(visitMetric(a.visitOrigin), a.entity);
    } else if (a.type === "meeting") {
      bucket.add("onlineMeetings", a.entity);
    } else {
      continue; // tasks, campaign e-mails…
    }
    bucket.touch(a.entity);
  }

  // ── New records x follow-ups, walking the days in order ──
  const contacted = new Set(input.contactedBefore);
  for (const k of keys) {
    const bucket = buckets.get(k)!;
    for (const [key, entity] of bucket.touched) {
      bucket.addOnce(contacted.has(key) ? "followUps" : "newLeads", entity);
      contacted.add(key);
    }
  }

  const days = keys.map((date) => ({ date, metrics: buckets.get(date)!.toMetrics() }));
  const totals = Object.fromEntries(
    ALL_METRICS.map((m) => [m, days.reduce((sum, d) => sum + d.metrics[m].count, 0)]),
  ) as Record<MetricKey, number>;
  return { days, totals };
}
