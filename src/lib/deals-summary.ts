/**
 * Pure helpers behind the /deals list: per-deal signals (what needs attention), the
 * summary strip figures, the default "needs action first" order, and grouping.
 * Every figure is computed from the deals the page fetched, so it never contradicts the list.
 */
import { calculateTotalInCurrency } from "@/lib/utils";
import { addDaysIso, spToday } from "@/lib/activity-time-windows";
import { dueParts } from "@/lib/activities-url";
import { monthOf, valueBucketOf, VALUE_BUCKETS, type FocusKey } from "@/lib/deals-url";
import type { DealListItem } from "@/types/deal";

export interface StageInfo {
  id: string;
  name: string;
  order: number;
  probability: number;
  pipelineId: string;
  pipelineName?: string;
}

/** Days without any update after which an open deal counts as stalled. */
export const STALE_DAYS = 14;

const DAY_MS = 86_400_000;

/** Calendar distance in days between two ISO days (b - a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS);
}

/** Expected-close dates are date-only (UTC midnight); read the UTC day. */
export const dateOnly = (iso: string) => iso.slice(0, 10);

/** Day of a real moment (updatedAt, closedAt) on the São Paulo calendar. */
export const spDay = (iso: string) => spToday(new Date(iso));

/**
 * A stage is "terminal" (Ganho/Perdido) when it sits at the end of the pipeline with a
 * 100 % or 0 % probability. Those stages are status, not pipeline progress.
 */
export function terminalStageIds(stages: StageInfo[]): Set<string> {
  const byPipeline = new Map<string, StageInfo[]>();
  for (const s of stages) byPipeline.set(s.pipelineId, [...(byPipeline.get(s.pipelineId) ?? []), s]);
  const ids = new Set<string>();
  for (const list of Array.from(byPipeline.values())) {
    const sorted = [...list].sort((a, b) => a.order - b.order);
    for (const s of sorted.slice(-2)) if (s.probability === 100 || s.probability === 0) ids.add(s.id);
  }
  return ids;
}

export interface DealSignals {
  /** Open deal, the API sent the next activity and there is none. */
  noActivity: boolean;
  activityOverdue: boolean;
  closeOverdue: boolean;
  closingThisMonth: boolean;
  stalled: boolean;
  /** Days since the last update (null when unknown). */
  idleDays: number | null;
  tone: "alert" | "stalled" | "won" | "none";
}

export function dealSignals(d: DealListItem, today: string): DealSignals {
  const open = d.status === "open";
  // Only flag "no activity" when the API actually answered the question (B1).
  const noActivity = open && d.nextActivity === null;
  const activityOverdue = open && !!d.nextActivity?.dueDate && dueParts(d.nextActivity.dueDate).day < today;
  const closeDay = d.expectedCloseDate ? dateOnly(d.expectedCloseDate) : null;
  const closeOverdue = open && !!closeDay && closeDay < today;
  const closingThisMonth = open && !!closeDay && monthOf(closeDay) === monthOf(today) && closeDay >= today;
  const idleDays = d.updatedAt ? Math.max(0, daysBetween(spDay(d.updatedAt), today)) : null;
  const stalled = open && idleDays !== null && idleDays > STALE_DAYS;
  const tone = d.status === "won" ? "won" : noActivity || activityOverdue || closeOverdue ? "alert" : stalled ? "stalled" : "none";
  return { noActivity, activityOverdue, closeOverdue, closingThisMonth, stalled, idleDays, tone };
}

export function matchesFocus(d: DealListItem, focus: FocusKey | null, today: string): boolean {
  if (!focus) return true;
  if (d.status !== "open") return false;
  const s = dealSignals(d, today);
  switch (focus) {
    case "no-activity": return s.noActivity;
    case "overdue-close": return s.closeOverdue;
    case "closing-month": return s.closingThisMonth;
    case "stalled": return s.stalled;
  }
}

/** Search matches title, company and contact names (client-side, used by the kanban). */
export function matchesSearch(d: DealListItem, q?: string): boolean {
  if (!q) return true;
  const needle = q.toLocaleLowerCase("pt-BR");
  return [d.title, d.organization?.name, d.lead?.businessName, d.partner?.name, d.contact?.name]
    .some((v) => v?.toLocaleLowerCase("pt-BR").includes(needle));
}

// ─── Ordering ─────────────────────────────────────────────────────────────────

const nextDue = (d: DealListItem) => (d.nextActivity?.dueDate ? Date.parse(d.nextActivity.dueDate) : Number.POSITIVE_INFINITY);

/**
 * Default order of open deals: the ones that need an action first.
 * 1) no next activity, 2) overdue next activity, 3) next activity due soonest;
 * ties: overdue expected close first, then the stalest.
 */
export function compareNeedsAction(today: string) {
  return (a: DealListItem, b: DealListItem): number => {
    const sa = dealSignals(a, today), sb = dealSignals(b, today);
    const rank = (s: DealSignals) => (s.noActivity ? 0 : s.activityOverdue ? 1 : 2);
    if (rank(sa) !== rank(sb)) return rank(sa) - rank(sb);
    const due = nextDue(a) - nextDue(b);
    // ±Infinity (only one has a due date) still orders; NaN (neither has) is a tie.
    if (due !== 0 && !Number.isNaN(due)) return due;
    if (sa.closeOverdue !== sb.closeOverdue) return sa.closeOverdue ? -1 : 1;
    return (sb.idleDays ?? 0) - (sa.idleDays ?? 0);
  };
}

const closedTime = (d: DealListItem) => (d.closedAt ? Date.parse(d.closedAt) : 0);

/**
 * Applies the client-side order. With an explicit backend sort the server order is kept;
 * "next" and the default are computed here. Won/lost deals: most recently closed first.
 */
export function sortDeals(deals: DealListItem[], sortBy: string | undefined, today: string): DealListItem[] {
  if (sortBy && sortBy !== "next") return deals;
  const open = deals.filter((d) => d.status === "open").sort(compareNeedsAction(today));
  const closed = deals.filter((d) => d.status !== "open").sort((a, b) => closedTime(b) - closedTime(a));
  return [...open, ...closed];
}

// ─── Summary strip ────────────────────────────────────────────────────────────

export interface StageBarItem {
  stage: { id: string; name: string };
  count: number;
  total: number;
}

export interface DealsSummary {
  open: { count: number; total: number; weighted: number };
  won: { count: number; total: number; avg: number };
  lost: { count: number; total: number };
  /** won ÷ (won + lost); null when nothing closed in the period. */
  winRate: number | null;
  stageBar: StageBarItem[];
}

export function summarizeDeals(deals: DealListItem[], currency: string, stages: StageInfo[]): DealsSummary {
  const open = deals.filter((d) => d.status === "open");
  const won = deals.filter((d) => d.status === "won");
  const lost = deals.filter((d) => d.status === "lost");
  const total = (list: DealListItem[]) => calculateTotalInCurrency(list, currency);
  const probability = (d: DealListItem) => d.stage.probability ?? stages.find((s) => s.id === d.stage.id)?.probability ?? 0;
  const weighted = open.reduce((sum, d) => sum + calculateTotalInCurrency([d], currency) * probability(d) / 100, 0);
  const wonTotal = total(won);
  const closedCount = won.length + lost.length;

  return {
    open: { count: open.length, total: total(open), weighted },
    won: { count: won.length, total: wonTotal, avg: won.length ? wonTotal / won.length : 0 },
    lost: { count: lost.length, total: total(lost) },
    winRate: closedCount ? won.length / closedCount : null,
    stageBar: stageBar(open, currency, stages),
  };
}

/**
 * Open deals per stage, in pipeline order (stages missing from /pipelines go last). A reopened
 * deal may still sit in Ganho/Perdido; it is listed too, so the bar always adds up to "Abertos".
 */
export function stageBar(openDeals: DealListItem[], currency: string, stages: StageInfo[]): StageBarItem[] {
  const orderOf = (id: string) => stages.find((s) => s.id === id)?.order ?? Number.MAX_SAFE_INTEGER;
  const map = new Map<string, DealListItem[]>();
  for (const d of openDeals) map.set(d.stage.id, [...(map.get(d.stage.id) ?? []), d]);
  return Array.from(map.entries())
    .map(([id, list]) => ({ stage: { id, name: list[0].stage.name }, count: list.length, total: calculateTotalInCurrency(list, currency) }))
    .sort((a, b) => orderOf(a.stage.id) - orderOf(b.stage.id));
}

// ─── Grouping ─────────────────────────────────────────────────────────────────

export interface DealGroup {
  key: string;
  label: string;
  tone: "open" | "won" | "lost" | "neutral";
  deals: DealListItem[];
  total: number;
}

const STATUS_ORDER = ["open", "won", "lost"] as const;
const STATUS_LABEL: Record<string, string> = { open: "Abertos", won: "Ganhos", lost: "Perdidos" };

/** Groups in a meaningful order: pipeline order, Aberto→Ganho→Perdido, or ascending value. */
export function groupDeals(deals: DealListItem[], groupBy: string, currency: string, stages: StageInfo[]): DealGroup[] {
  const map = new Map<string, DealListItem[]>();
  const keyOf = (d: DealListItem) =>
    groupBy === "stage" ? d.stage.id : groupBy === "status" ? d.status : groupBy === "value" ? valueBucketOf(d.value).value : "all";
  for (const d of deals) map.set(keyOf(d), [...(map.get(keyOf(d)) ?? []), d]);

  const pipelines = new Set(deals.map((d) => d.stage.pipeline?.id));
  const orderOf = (key: string): number => {
    if (groupBy === "stage") return stages.find((s) => s.id === key)?.order ?? Number.MAX_SAFE_INTEGER;
    if (groupBy === "status") return STATUS_ORDER.indexOf(key as (typeof STATUS_ORDER)[number]);
    if (groupBy === "value") return VALUE_BUCKETS.findIndex((b) => b.value === key);
    return 0;
  };
  const labelOf = (key: string, list: DealListItem[]): string => {
    if (groupBy === "stage") return pipelines.size > 1 ? `${list[0].stage.pipeline?.name} · ${list[0].stage.name}` : list[0].stage.name;
    if (groupBy === "status") return STATUS_LABEL[key] ?? key;
    if (groupBy === "value") return VALUE_BUCKETS.find((b) => b.value === key)?.label ?? key;
    return "Negócios";
  };
  const toneOf = (key: string): DealGroup["tone"] => (groupBy === "status" && (key === "open" || key === "won" || key === "lost") ? key : "neutral");

  return Array.from(map.entries())
    .map(([key, list]) => ({ key, label: labelOf(key, list), tone: toneOf(key), deals: list, total: calculateTotalInCurrency(list, currency) }))
    .sort((a, b) => orderOf(a.key) - orderOf(b.key));
}

// ─── Labels ───────────────────────────────────────────────────────────────────

const WEEKDAY = new Intl.DateTimeFormat("pt-BR", { weekday: "short", timeZone: "UTC" });

/** "hoje 14:00", "amanhã", "ontem", "há 3 dias", "sex 09:30", "12/01". */
export function relativeDueLabel(dueDate: string, today: string): string {
  const { day, time } = dueParts(dueDate);
  const t = time ? ` ${time}` : "";
  if (day === today) return `hoje${t}`;
  if (day === addDaysIso(today, 1)) return `amanhã${t}`;
  if (day === addDaysIso(today, -1)) return "ontem";
  const diff = daysBetween(today, day);
  if (diff < 0) return `há ${-diff} dias`;
  if (diff < 7) return `${WEEKDAY.format(new Date(`${day}T00:00:00Z`)).replace(".", "")}${t}`;
  const [y, m, dd] = day.split("-");
  return `${dd}/${m}${y === today.slice(0, 4) ? "" : `/${y.slice(2)}`}`;
}

/** "hoje", "há 1 d", "há 21 d". */
export function idleLabel(days: number | null): string {
  if (days === null) return "—";
  if (days === 0) return "hoje";
  return `há ${days} d`;
}

/** dd/mm/aa for a date-only ISO value. */
export function shortDate(isoDay: string): string {
  const [y, m, d] = isoDay.split("-");
  return `${d}/${m}/${y.slice(2)}`;
}
