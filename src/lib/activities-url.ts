import { addDaysIso, weekRangeIso, TIME_PERIODS } from "@/lib/activity-time-windows";

/** Every query param the activities page understands (the URL is the single source of truth). */
export const FILTER_KEYS = [
  "type", "completed", "outcome", "sortBy", "owner", "dateFrom", "dateTo", "showArchived",
  "leadSearch", "segment", "city", "state", "timeFrom", "timeTo",
] as const;

export type ActivitiesSearchParams = { [K in (typeof FILTER_KEYS)[number]]?: string };
export type ParamChanges = Record<string, string | null | undefined>;

export type StatusKey = "pending" | "completed" | "failed" | "skipped" | "all";

export const STATUS_TABS: { key: StatusKey; label: string; changes: ParamChanges }[] = [
  { key: "pending", label: "Pendentes", changes: { completed: "false", outcome: null } },
  { key: "completed", label: "Concluídas", changes: { completed: "true", outcome: null } },
  { key: "failed", label: "Falhadas", changes: { completed: null, outcome: "failed" } },
  { key: "skipped", label: "Puladas", changes: { completed: null, outcome: "skipped" } },
  { key: "all", label: "Todas", changes: { completed: "all", outcome: null } },
];

/** No status param at all means "pending" (same default the page always had). */
export function getStatus(p: ActivitiesSearchParams): StatusKey {
  if (p.outcome === "failed") return "failed";
  if (p.outcome === "skipped") return "skipped";
  if (p.completed === "all") return "all";
  if (p.completed === "true") return "completed";
  return "pending";
}

/** Builds "/activities?…" from the current params plus changes (null/"" removes a key). */
export function buildHref(current: ActivitiesSearchParams | URLSearchParams, changes: ParamChanges = {}): string {
  const qs = new URLSearchParams();
  const get = (k: string) => (current instanceof URLSearchParams ? current.get(k) : (current as Record<string, string | undefined>)[k]);
  for (const k of FILTER_KEYS) {
    const v = get(k);
    if (v) qs.set(k, v);
  }
  for (const [k, v] of Object.entries(changes)) {
    if (v) qs.set(k, v);
    else qs.delete(k);
  }
  const s = qs.toString();
  return s ? `/activities?${s}` : "/activities";
}

/** Everything cleared except the status tab, which is navigation rather than a filter. */
export function clearFiltersHref(p: ActivitiesSearchParams): string {
  return buildHref({ completed: p.completed, outcome: p.outcome });
}

export type DatePreset = "today" | "overdue" | "week";

export function presetChanges(preset: DatePreset, today: string): ParamChanges {
  if (preset === "today") return { dateFrom: today, dateTo: today };
  if (preset === "overdue") return { dateFrom: null, dateTo: addDaysIso(today, -1), completed: "false", outcome: null };
  const w = weekRangeIso(today);
  return { dateFrom: w.from, dateTo: w.to };
}

export function activePreset(p: ActivitiesSearchParams, today: string): DatePreset | null {
  if (p.dateFrom === today && p.dateTo === today) return "today";
  if (!p.dateFrom && p.dateTo === addDaysIso(today, -1)) return "overdue";
  const w = weekRangeIso(today);
  if (p.dateFrom === w.from && p.dateTo === w.to) return "week";
  return null;
}

const SORT_LABEL: Record<string, string> = {
  "dueDate-asc": "Data (mais antiga)",
  "dueDate-desc": "Data (mais recente)",
  "created-desc": "Criação (mais recente)",
  "created-asc": "Criação (mais antiga)",
  subject: "Assunto (A-Z)",
};

const PRESET_LABEL: Record<DatePreset, string> = { today: "Hoje", overdue: "Atrasadas", week: "Esta semana" };

const br = (iso: string) => iso.split("-").reverse().slice(0, 2).join("/");

export interface FilterChip {
  key: string;
  label: string;
  /** Changes that remove this filter. */
  remove: ParamChanges;
}

/** One removable chip per applied filter (status and type are shown by their own controls). */
export function activeFilterChips(
  p: ActivitiesSearchParams,
  ctx: { today: string; ownerLabel?: (owner: string) => string },
): FilterChip[] {
  const chips: FilterChip[] = [];
  if (p.leadSearch) chips.push({ key: "leadSearch", label: `Lead: ${p.leadSearch}`, remove: { leadSearch: null } });
  if (p.segment) chips.push({ key: "segment", label: p.segment === "__none__" ? "Sem segmento" : `Segmento: ${p.segment}`, remove: { segment: null } });
  if (p.city) chips.push({ key: "city", label: `Cidade: ${p.city}`, remove: { city: null } });
  if (p.state) chips.push({ key: "state", label: `UF: ${p.state}`, remove: { state: null } });
  if (p.dateFrom || p.dateTo) {
    const preset = activePreset(p, ctx.today);
    const label = preset
      ? PRESET_LABEL[preset]
      : p.dateFrom && p.dateTo && p.dateFrom !== p.dateTo
        ? `${br(p.dateFrom)} a ${br(p.dateTo)}`
        : p.dateFrom && p.dateTo
          ? br(p.dateFrom)
          : p.dateFrom
            ? `A partir de ${br(p.dateFrom)}`
            : `Até ${br(p.dateTo!)}`;
    chips.push({ key: "date", label, remove: { dateFrom: null, dateTo: null } });
  }
  if (p.timeFrom || p.timeTo) {
    const period = TIME_PERIODS.find((x) => x.from === p.timeFrom && x.to === p.timeTo);
    chips.push({ key: "time", label: period ? period.label : `${p.timeFrom ?? ""}–${p.timeTo ?? ""}`, remove: { timeFrom: null, timeTo: null } });
  }
  if (p.showArchived === "true") chips.push({ key: "showArchived", label: "Inclui arquivados", remove: { showArchived: null } });
  if (p.owner) chips.push({ key: "owner", label: ctx.ownerLabel?.(p.owner) ?? "Responsável", remove: { owner: null } });
  if (p.sortBy && SORT_LABEL[p.sortBy]) chips.push({ key: "sortBy", label: `Ordem: ${SORT_LABEL[p.sortBy]}`, remove: { sortBy: null } });
  return chips;
}

// ─── Grouping by day ──────────────────────────────────────────────────────────

export interface ActivityGroup<T> {
  key: string;
  label: string;
  tone: "overdue" | "today" | "normal";
  items: T[];
}

interface GroupableActivity {
  dueDate: string | null;
  completed: boolean;
  failedAt?: string | null;
  skippedAt?: string | null;
}

/**
 * Calendar day + optional wall-clock time of a due date. Date-only values are stored as
 * UTC midnight (shown with the UTC date, like formatDate); anything else is a real moment
 * and is read in São Paulo time.
 */
export function dueParts(dueDate: string): { day: string; time: string | null } {
  const d = new Date(dueDate);
  if (d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0) {
    return { day: d.toISOString().slice(0, 10), time: null };
  }
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(d);
  const g = (t: string) => parts.find((x) => x.type === t)!.value;
  return { day: `${g("year")}-${g("month")}-${g("day")}`, time: `${g("hour")}:${g("minute")}` };
}

export function isPending(a: GroupableActivity): boolean {
  return !a.completed && !a.failedAt && !a.skippedAt;
}

export function isOverdue(a: GroupableActivity, today: string): boolean {
  return !!a.dueDate && isPending(a) && dueParts(a.dueDate).day < today;
}

/** Sort modes where day headers make sense (anything date-driven or the default). */
export function canGroupByDay(sortBy?: string): boolean {
  return !sortBy || sortBy === "dueDate-asc" || sortBy === "dueDate-desc";
}

const WEEKDAY = new Intl.DateTimeFormat("pt-BR", { weekday: "long", timeZone: "UTC" });

export function dayLabel(day: string, today: string): string {
  if (day === today) return "Hoje";
  if (day === addDaysIso(today, 1)) return "Amanhã";
  if (day === addDaysIso(today, -1)) return "Ontem";
  const w = WEEKDAY.format(new Date(`${day}T00:00:00Z`));
  const [y, m, d] = day.split("-");
  return `${w.charAt(0).toUpperCase()}${w.slice(1)}, ${d}/${m}${y === today.slice(0, 4) ? "" : `/${y}`}`;
}

/** Buckets activities by due day, keeping the incoming order; overdue pending items form one group. */
export function groupByDay<T extends GroupableActivity>(items: T[], today: string): ActivityGroup<T>[] {
  const map = new Map<string, ActivityGroup<T>>();
  for (const a of items) {
    let key: string, label: string, tone: ActivityGroup<T>["tone"] = "normal";
    if (!a.dueDate) { key = "none"; label = "Sem data"; }
    else if (isOverdue(a, today)) { key = "overdue"; label = "Atrasadas"; tone = "overdue"; }
    else {
      key = dueParts(a.dueDate).day;
      label = dayLabel(key, today);
      if (key === today) tone = "today";
    }
    const g = map.get(key) ?? { key, label, tone, items: [] };
    g.items.push(a);
    map.set(key, g);
  }
  return Array.from(map.values());
}
