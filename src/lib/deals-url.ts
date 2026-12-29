/**
 * URL contract of the /deals page. The query string is the single source of truth for
 * every filter; this module is pure so it can be unit-tested and shared by server and
 * client components.
 */

export const FILTER_KEYS = [
  "view", "status", "closedMonth", "search", "valueRange", "sortBy", "displayMode",
  "groupBy", "owner", "pipelineId", "stageId", "focus",
] as const;

export type DealsSearchParams = { [K in (typeof FILTER_KEYS)[number]]?: string };
export type ParamChanges = Record<string, string | null | undefined>;

// ─── Status tabs ──────────────────────────────────────────────────────────────

export type DealStatusKey = "open" | "won" | "lost" | "all";

/** Tab order follows the work: open deals first, "Todos" (the legacy default) last. */
export const STATUS_TABS: { key: DealStatusKey; label: string; changes: ParamChanges }[] = [
  { key: "open", label: "Abertos", changes: { status: "open" } },
  // Quick filters and the stage bar only exist for open deals, so both are dropped on won/lost.
  { key: "won", label: "Ganhos", changes: { status: "won", focus: null, stageId: null } },
  { key: "lost", label: "Perdidos", changes: { status: "lost", focus: null, stageId: null } },
  { key: "all", label: "Todos", changes: { status: null } },
];

/** No status param means "Todos" (open + won/lost closed in the selected month), as before. */
export function getStatus(p: DealsSearchParams): DealStatusKey {
  return p.status === "open" || p.status === "won" || p.status === "lost" ? p.status : "all";
}

export function getView(p: DealsSearchParams): "list" | "kanban" {
  return p.view === "kanban" ? "kanban" : "list";
}

/** Builds "/deals?…" from the current params plus changes (null/"" removes a key). */
export function buildHref(current: DealsSearchParams | URLSearchParams, changes: ParamChanges = {}): string {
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
  return s ? `/deals?${s}` : "/deals";
}

/** Clears every filter but keeps navigation and display state (tab, view, month, pipeline, cards). */
export function clearFiltersHref(p: DealsSearchParams): string {
  return buildHref({
    status: p.status,
    view: p.view,
    closedMonth: p.closedMonth,
    pipelineId: p.pipelineId,
    displayMode: p.displayMode,
  });
}

// ─── Sorting ──────────────────────────────────────────────────────────────────

export const SORT_OPTIONS: { value: string; label: string }[] = [
  { value: "next", label: "Próxima atividade" },
  { value: "createdAt", label: "Mais recentes" },
  { value: "value-desc", label: "Maior valor" },
  { value: "value-asc", label: "Menor valor" },
  { value: "title", label: "Nome (A–Z)" },
  { value: "expectedCloseDate", label: "Previsão de fechamento" },
  { value: "updated", label: "Mais tempo parado" },
];

const BACKEND_SORT: Record<string, { sortBy: string; sortOrder: "asc" | "desc" }> = {
  createdAt: { sortBy: "createdAt", sortOrder: "desc" },
  "value-desc": { sortBy: "value", sortOrder: "desc" },
  "value-asc": { sortBy: "value", sortOrder: "asc" },
  title: { sortBy: "title", sortOrder: "asc" },
  expectedCloseDate: { sortBy: "expectedCloseDate", sortOrder: "asc" },
  updated: { sortBy: "updatedAt", sortOrder: "asc" },
};

/** UI sort key → backend sortBy/sortOrder. null = sorted on the client (default or "next"). */
export function toBackendSort(sortBy?: string): { sortBy: string; sortOrder: "asc" | "desc" } | null {
  return (sortBy && BACKEND_SORT[sortBy]) || null;
}

// ─── Value ranges ─────────────────────────────────────────────────────────────

/** Buckets sized for the real ticket (R$ 180–3.000). The backend parses "min-max" as gte/lt. */
export const VALUE_BUCKETS: { value: string; label: string; min: number; max: number }[] = [
  { value: "0-500", label: "Até R$ 500", min: 0, max: 500 },
  { value: "500-1500", label: "R$ 500 – 1.500", min: 500, max: 1500 },
  { value: "1500-3000", label: "R$ 1.500 – 3.000", min: 1500, max: 3000 },
  { value: "3000-100000000", label: "Acima de R$ 3.000", min: 3000, max: 100000000 },
];

const LEGACY_VALUE_LABEL: Record<string, string> = {
  "0-10000": "Até R$ 10.000",
  "10000-50000": "R$ 10.000 – 50.000",
  "50000-100000": "R$ 50.000 – 100.000",
  "100000+": "Acima de R$ 100.000",
};

const brl = (n: number) => new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 }).format(n);

/** Readable label for any valueRange the backend accepts, including old bookmarks. */
export function valueRangeLabel(range: string): string {
  const known = VALUE_BUCKETS.find((b) => b.value === range)?.label ?? LEGACY_VALUE_LABEL[range];
  if (known) return known;
  const [min, max] = range.split("-").map(Number);
  if (Number.isFinite(min) && Number.isFinite(max)) return `R$ ${brl(min)} – ${brl(max)}`;
  return range;
}

/** Bucket for `groupBy=value` (same buckets as the filter). */
export function valueBucketOf(value: number): (typeof VALUE_BUCKETS)[number] {
  return VALUE_BUCKETS.find((b) => value >= b.min && value < b.max) ?? VALUE_BUCKETS[VALUE_BUCKETS.length - 1];
}

// ─── Quick filters (client-side, open deals only) ─────────────────────────────

export type FocusKey = "no-activity" | "overdue-close" | "closing-month" | "stalled";

export const FOCUS_OPTIONS: { key: FocusKey; label: string }[] = [
  { key: "no-activity", label: "Sem próxima atividade" },
  { key: "overdue-close", label: "Previsão vencida" },
  { key: "closing-month", label: "Fecham este mês" },
  { key: "stalled", label: "Parados +14 dias" },
];

export function getFocus(p: DealsSearchParams): FocusKey | null {
  return FOCUS_OPTIONS.some((o) => o.key === p.focus) ? (p.focus as FocusKey) : null;
}

/** Quick filters apply on the open-deal views only (Abertos, Todos and kanban). */
export function focusApplies(p: DealsSearchParams): boolean {
  const s = getStatus(p);
  return getView(p) === "kanban" || s === "open" || s === "all";
}

// ─── Months ───────────────────────────────────────────────────────────────────

/** "YYYY-MM" of an ISO day. */
export const monthOf = (isoDay: string) => isoDay.slice(0, 7);

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function monthLabel(month: string): string {
  const [y, m] = month.split("-").map(Number);
  const s = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 1)));
  return (s.charAt(0).toUpperCase() + s.slice(1)).replace(" de ", " ");
}

/** Month name only, lower-case ("dezembro"), for section titles like "Ganhos em dezembro". */
export function monthName(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Intl.DateTimeFormat("pt-BR", { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 1)));
}

/** "all" or a real "YYYY-MM"; anything else (a hand-edited URL) would make the backend fail. */
export const isValidClosedMonth = (v?: string) => v === "all" || (!!v && /^\d{4}-(0[1-9]|1[0-2])$/.test(v));

/** The selected closed-month on the Todos tab: "YYYY-MM", or "all". Defaults to the current month. */
export function selectedMonth(p: DealsSearchParams, today: string): string {
  if (p.closedMonth === "all") return "all";
  return p.closedMonth && isValidClosedMonth(p.closedMonth) ? p.closedMonth : monthOf(today);
}

/** The period the won/lost figures cover, as the summary strip names it. */
export function periodLabel(p: DealsSearchParams, today: string): string {
  const s = getStatus(p);
  if (s === "open") return "Agora";
  if (s === "won" || s === "lost") return "Todo o período";
  const m = selectedMonth(p, today);
  return m === "all" ? "Todos os meses" : monthLabel(m);
}

// ─── Backend query ────────────────────────────────────────────────────────────

/**
 * Query string for GET /deals. Kanban always asks for open deals of every stage.
 * `stageId` and `focus` are applied on the page, so the stage bar keeps every stage clickable.
 */
export function toBackendQuery(p: DealsSearchParams): URLSearchParams {
  const qs = new URLSearchParams();
  const kanban = getView(p) === "kanban";
  if (p.search) qs.set("search", p.search);
  if (kanban) qs.set("status", "open");
  else if (getStatus(p) !== "all") qs.set("status", getStatus(p));
  if (p.valueRange && p.valueRange !== "all") qs.set("valueRange", p.valueRange);
  if (p.owner && p.owner !== "all") qs.set("owner", p.owner);
  if (!kanban && p.closedMonth && isValidClosedMonth(p.closedMonth)) qs.set("closedMonth", p.closedMonth);
  const sort = toBackendSort(p.sortBy);
  if (sort) {
    qs.set("sortBy", sort.sortBy);
    qs.set("sortOrder", sort.sortOrder);
  }
  return qs;
}

// ─── Applied-filter chips ─────────────────────────────────────────────────────

export interface FilterChip {
  key: string;
  label: string;
  /** Changes that remove this filter. */
  remove: ParamChanges;
}

const GROUP_LABEL: Record<string, string> = { stage: "Estágio", status: "Status", value: "Valor" };

/** One removable chip per applied filter. The status tab, sort and view have their own controls. */
export function activeFilterChips(
  p: DealsSearchParams,
  ctx: { ownerLabel?: (owner: string) => string; stageLabel?: (stageId: string) => string | undefined } = {},
): FilterChip[] {
  const chips: FilterChip[] = [];
  if (p.search) chips.push({ key: "search", label: `Busca: ${p.search}`, remove: { search: null } });
  const focus = getFocus(p);
  if (focus && focusApplies(p)) chips.push({ key: "focus", label: FOCUS_OPTIONS.find((o) => o.key === focus)!.label, remove: { focus: null } });
  if (p.stageId && getView(p) === "list") chips.push({ key: "stageId", label: `Estágio: ${ctx.stageLabel?.(p.stageId) ?? "selecionado"}`, remove: { stageId: null } });
  if (p.valueRange && p.valueRange !== "all") chips.push({ key: "valueRange", label: `Valor: ${valueRangeLabel(p.valueRange)}`, remove: { valueRange: null } });
  if (p.owner && p.owner !== "all") chips.push({ key: "owner", label: ctx.ownerLabel?.(p.owner) ?? "Responsável", remove: { owner: null } });
  if (p.groupBy && GROUP_LABEL[p.groupBy] && getView(p) === "list") chips.push({ key: "groupBy", label: `Agrupado por ${GROUP_LABEL[p.groupBy].toLowerCase()}`, remove: { groupBy: null } });
  return chips;
}
